import { startTrapDrawing } from "./draw-placement.mjs";
import { TRAP_ICON } from "../config.mjs";
import { isTrapLevel } from "../core/scaling.mjs";
import { presetSeverity, snapToGridVertex, trapRegionData } from "../region/placement.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const PREFIX = "TRAPWRIGHT.Palette";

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
    root.addEventListener("input", () => this.#filter(root));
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
      const currentSeverity = presetSeverity(preset, isTrapLevel(level) ? level : 1);
      card.hidden = Boolean((severity && severity !== currentSeverity) || (pack && preset.pack !== pack)
        || (search && !preset.name.toLocaleLowerCase().includes(search)));
      card.querySelector("[data-severity]").textContent = game.i18n.localize(`TRAPWRIGHT.Choices.severity.${currentSeverity}`);
      for ( const button of card.querySelectorAll("button") ) button.disabled = !isTrapLevel(level);
      matches += Number(!card.hidden);
    }
    root.querySelector("[data-empty]").hidden = matches > 0;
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
