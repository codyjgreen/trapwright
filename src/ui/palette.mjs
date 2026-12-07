import { startTrapDrawing } from "./draw-placement.mjs";
import { TRAP_ICON } from "../config.mjs";
import { isTrapLevel } from "../core/scaling.mjs";
import { presetSeverity, snapToGridVertex, trapRegionData } from "../region/placement.mjs";
import { averagePartyLevel, rememberedLevel } from "./party-level.mjs";
import { presetSummary } from "./trap-stats.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const PREFIX = "TRAPWRIGHT.Palette";
const LEVEL_KEY = "trapwright.paletteLevel";

/** dnd5e's own names for the numbers on a card. */
function cardLabels() {
  const dnd5e = CONFIG.DND5E ?? {};
  return {
    skill: key => dnd5e.skills?.[key]?.label ?? key,
    tool: key => dnd5e.tools?.[key]?.label ?? globalThis.dnd5e?.documents?.Trait?.keyLabel?.(key, { trait: "tool" }) ?? key,
    ability: key => dnd5e.abilities?.[key]?.label ?? key,
    condition: id => CONFIG.statusEffects?.find(effect => effect.id === id)?.name ?? id,
    damageType: key => dnd5e.damageTypes?.[key]?.label ?? key
  };
}

export class TrapPalette extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "trapwright-palette",
    tag: "section",
    classes: ["trapwright"],
    window: { title: `${PREFIX}.Title`, resizable: true },
    position: { width: 450, height: "auto" },
    actions: { place: TrapPalette.#place, draw: TrapPalette.#draw, credits: TrapPalette.#credits }
  };

  static PARTS = { palette: { template: "modules/trapwright/templates/palette.hbs" } };

  constructor(registry) {
    super();
    this.registry = registry;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    // The GM's last choice wins; otherwise start at the party's average level.
    context.level = rememberedLevel(localStorage.getItem(LEVEL_KEY)) ?? averagePartyLevel(game.actors?.contents ?? []);
    context.presets = this.registry.list().sort((a, b) => a.name.localeCompare(b.name)).map(preset => ({
      ...preset,
      iconClass: !preset.icon ? TRAP_ICON : preset.icon.startsWith("fa-") ? preset.icon : null,
      iconImage: preset.icon && !preset.icon.startsWith("fa-") ? preset.icon : null
    }));
    context.packs = [...new Set(context.presets.map(preset => preset.pack))];
    context.icon = TRAP_ICON;
    return context;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element.querySelector(".trapwright-palette");
    root.addEventListener("input", event => {
      if ( event.target.name === "level" ) {
        const level = event.target.valueAsNumber;
        if ( isTrapLevel(level) ) localStorage.setItem(LEVEL_KEY, String(level));
      }
      this.#filter(root);
    });
    this.#filter(root);
  }

  #filter(root) {
    const search = root.querySelector("[name=search]").value.trim().toLocaleLowerCase();
    const pack = root.querySelector("[name=pack]").value;
    const severity = root.querySelector("[name=severity]").value;
    const input = root.querySelector("[name=level]");
    const level = input.valueAsNumber;
    let matches = 0;
    for ( const card of root.querySelectorAll("[data-preset]") ) {
      const preset = this.registry.get(card.dataset.preset);
      const summary = presetSummary(preset, isTrapLevel(level) ? level : 1, cardLabels());
      const currentSeverity = summary.severity;
      card.hidden = Boolean((severity && severity !== currentSeverity) || (pack && preset.pack !== pack)
        || (search && !preset.name.toLocaleLowerCase().includes(search)));
      const chip = card.querySelector("[data-severity]");
      chip.textContent = game.i18n.localize(`TRAPWRIGHT.Choices.severity.${currentSeverity}`);
      chip.className = `trapwright-chip trapwright-chip-severity trapwright-chip-severity-${currentSeverity}`;
      this.#fill(card.querySelector("[data-stats]"), summary);
      for ( const button of card.querySelectorAll("button") ) button.disabled = !isTrapLevel(level);
      matches += Number(!card.hidden);
    }
    root.querySelector("[data-empty]").hidden = matches > 0;
  }

  /** Draw a card's numbers, so a level change updates them without re-rendering the window. */
  #fill(list, summary) {
    list.replaceChildren();
    const add = (icon, text) => {
      const item = document.createElement("li");
      if ( icon ) {
        const glyph = document.createElement("i");
        glyph.className = icon;
        glyph.setAttribute("aria-hidden", "true");
        item.append(glyph, " ");
      }
      item.append(text);
      list.append(item);
    };
    for ( const part of summary.stats ) add(part.icon, part.text);
    if ( summary.size ) add("fa-solid fa-border-all", `${summary.size} squares`);
    add("fa-solid fa-users", game.i18n.localize(`${PREFIX}.Affects.${summary.affects}`));
    add("fa-solid fa-clock-rotate-left", game.i18n.localize(`${PREFIX}.Resets.${summary.resets}`));
  }

  static #credits() {
    return foundry.applications.api.DialogV2.prompt({
      window: { title: game.i18n.localize(`${PREFIX}.Credits`) },
      content: `<p>${game.i18n.localize("TRAPWRIGHT.Credits.Code")}</p>`
        + `<blockquote>${game.i18n.localize("TRAPWRIGHT.Credits.SRD")}</blockquote>`
        + `<p>${game.i18n.localize("TRAPWRIGHT.Credits.Media")}</p>`,
      rejectClose: false
    });
  }

  static #draw(_event, button) {
    if ( !game.user.isGM || !canvas.ready || this.placing ) return;
    const preset = this.registry.get(button.closest("[data-preset]")?.dataset.preset);
    const level = this.element.querySelector("[name=level]").valueAsNumber;
    if ( !preset || !isTrapLevel(level) ) return;
    this.cancelDrawing?.();
    this.cancelDrawing = startTrapDrawing(preset, level);
    ui.notifications.info(game.i18n.localize(`${PREFIX}.DrawHint`));
  }

  async _onClose(options) {
    this.cancelDrawing?.();
    await super._onClose(options);
  }

  static async #place(_event, button) {
    if ( !game.user.isGM || !canvas.ready ) return;
    const preset = this.registry.get(button.closest("[data-preset]")?.dataset.preset);
    const level = this.element.querySelector("[name=level]").valueAsNumber;
    if ( !preset || !isTrapLevel(level) ) return;
    if ( this.placing ) return;
    this.cancelDrawing?.();
    const scene = canvas.scene;
    const options = { level, gridSize: scene.grid.size, gridDistance: scene.grid.distance, levelId: canvas.level?.id,
      visibility: CONST.REGION_VISIBILITY.GAMEMASTER };
    const region = trapRegionData(preset, options);
    this.placing = true;
    try {
      ui.notifications.info(game.i18n.localize(`${PREFIX}.PlaceHint`));
      let repeat;
      do {
        repeat = false;
        // Place a preview only, then build the trap at the chosen spot so its effect area follows it.
        const placed = await canvas.regions.placeRegion(region, {
          create: false,
          allowRotation: false,
          preConfirm: ({ event }) => { repeat = event.shiftKey; }
        });
        if ( !placed || !canvas.ready || canvas.scene !== scene ) break;
        // Foundry's preview can leave the shape off-grid (Shift is its "no snap" modifier, which is
        // also what repeats the placement here), so the origin is snapped before the trap is built.
        const { x, y } = snapToGridVertex(placed.shapes[0], scene.grid.size);
        await scene.createEmbeddedDocuments("Region", [trapRegionData(preset, { ...options, x, y })]);
      } while ( repeat && canvas.ready && canvas.scene === scene );
    } finally {
      this.placing = false;
    }
  }
}
