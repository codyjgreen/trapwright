import { TrapEditor } from "./trap-editor.mjs";
import { EFFECT_AREA_MODES, MODULE_ID, TRAP_STATES, TRAP_TYPE } from "../config.mjs";
import { rearmForTurn } from "../core/state-machine.mjs";
import { actionTooltips } from "./action-tooltips.mjs";
import { trapChips, trapStatParts } from "./trap-stats.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const PREFIX = "TRAPWRIGHT.SceneTraps";

/** The play-style switches at the top of the panel, each bound to a world setting. */
const MODES = Object.freeze([
  { setting: "noticeMode", label: "Notice", choices: ["ask", "finder", "everyone"] },
  { setting: "rollMode", label: "Saves", choices: ["ask", "auto"] },
  { setting: "damageMode", label: "Damage", choices: ["gm", "auto"] }
]);

const ACTION_ICONS = Object.freeze({
  pan: "fa-solid fa-location-crosshairs",
  reveal: "fa-solid fa-eye",
  hide: "fa-solid fa-eye-slash",
  arm: "fa-solid fa-bolt",
  disarm: "fa-solid fa-shield",
  trigger: "fa-solid fa-burst",
  reset: "fa-solid fa-rotate-left",
  edit: "fa-solid fa-pen-to-square"
});

/** dnd5e's own names for the numbers on a trap row. */
function trapLabels() {
  const dnd5e = CONFIG.DND5E ?? {};
  return {
    skill: key => dnd5e.skills?.[key]?.label ?? key,
    tool: key => dnd5e.tools?.[key]?.label ?? globalThis.dnd5e?.documents?.Trait?.keyLabel?.(key, { trait: "tool" }) ?? key,
    ability: key => dnd5e.abilities?.[key]?.label ?? key,
    condition: id => CONFIG.statusEffects?.find(effect => effect.id === id)?.name ?? id,
    damageType: key => dnd5e.damageTypes?.[key]?.label ?? key,
    state: key => game.i18n.localize(`TRAPWRIGHT.Choices.state.${key}`),
    severity: key => game.i18n.localize(`TRAPWRIGHT.Choices.severity.${key}`)
  };
}

export function sceneTrapBehaviors(scene) {
  return scene ? scene.regions.contents.flatMap(region =>
    region.behaviors.contents.filter(behavior => behavior.type === TRAP_TYPE)) : [];
}

export class SceneTraps extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "trapwright-scene-traps",
    tag: "section",
    classes: ["trapwright"],
    window: { title: `${PREFIX}.Title`, resizable: true },
    position: { width: 560, height: "auto" },
    actions: {
      pan: SceneTraps.#onPan,
      edit: SceneTraps.#onEdit,
      manage: SceneTraps.#onManage,
      manageAll: SceneTraps.#onManageAll,
      setMode: SceneTraps.#onSetMode
    }
  };

  static PARTS = {
    list: { template: "modules/trapwright/templates/scene-traps.hbs" }
  };

  constructor(controller, postResult, getRegistry) {
    super();
    this.controller = controller;
    this.postResult = postResult;
    this.getRegistry = getRegistry;
    this.editors = new WeakMap();
    this.search = "";
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const combat = game.combat;
    const turnKey = combat?.started && combat.scene?.id === canvas.scene?.id
      ? JSON.stringify([combat.id, combat.round, combat.turn]) : null;
    const labels = trapLabels();
    const tokenName = canvas.tokens?.controlled?.[0]?.name ?? null;
    context.modes = MODES.map(mode => ({
      setting: mode.setting,
      label: game.i18n.localize(`${PREFIX}.Mode.${mode.label}.Label`),
      choices: mode.choices.map(value => ({
        value,
        label: game.i18n.localize(`${PREFIX}.Mode.${mode.label}.${value}`),
        active: game.settings.get(MODULE_ID, mode.setting) === value
      }))
    }));
    context.traps = sceneTrapBehaviors(canvas.scene).map(behavior => {
      const trap = rearmForTurn(behavior.system, turnKey);
      const tips = actionTooltips(trap, { name: behavior.name, tokenName, labels });
      const armed = trap.state === TRAP_STATES.HIDDEN || trap.state === TRAP_STATES.REVEALED;
      // Only the button that applies to this trap right now is shown, so the row is not eight buttons.
      const actions = [
        { action: "pan", icon: ACTION_ICONS.pan, tooltip: tips.pan },
        trap.revealedAll
          ? { action: "manage", operation: "hide", icon: ACTION_ICONS.hide, tooltip: tips.hide }
          : { action: "manage", operation: "reveal", icon: ACTION_ICONS.reveal, tooltip: tips.reveal },
        armed
          ? { action: "manage", operation: "disarm", icon: ACTION_ICONS.disarm, tooltip: tips.disarm }
          : { action: "manage", operation: "arm", icon: ACTION_ICONS.arm, tooltip: tips.arm },
        { action: "manage", operation: "trigger", icon: ACTION_ICONS.trigger, tooltip: tips.trigger },
        { action: "manage", operation: "reset", icon: ACTION_ICONS.reset, tooltip: tips.reset },
        { action: "edit", icon: ACTION_ICONS.edit, tooltip: tips.edit }
      ];
      return {
        uuid: behavior.uuid, name: behavior.name, level: trap.level, fires: trap.fires,
        inFlight: behavior.system.state === TRAP_STATES.TRIGGERED,
        chips: trapChips(trap, labels).map(chip => ({
          ...chip,
          text: chip.kind === "visibility"
            ? game.i18n.format(`${PREFIX}.Visibility.${chip.value}`, { count: chip.count })
            : chip.kind === "level" ? game.i18n.format(`${PREFIX}.Level`, { level: chip.value }) : chip.text
        })),
        stats: trapStatParts(trap, labels),
        actions
      };
    });
    context.search = this.search;
    context.showSearch = context.traps.length > 3;
    return context;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const input = this.element.querySelector("[name=search]");
    if ( !input ) return;
    input.addEventListener("input", () => {
      this.search = input.value;
      this.#filter();
    });
    this.#filter();
  }

  /** Hide the rows whose name doesn't contain the search text. */
  #filter() {
    const search = this.search.trim().toLocaleLowerCase();
    let shown = 0;
    for ( const row of this.element.querySelectorAll(".trapwright-trap-list > li") ) {
      const match = !search || row.dataset.name.toLocaleLowerCase().includes(search);
      row.hidden = !match;
      if ( match ) shown++;
    }
    const none = this.element.querySelector(".trapwright-no-match");
    if ( none ) none.hidden = shown > 0;
  }

  static async #onSetMode(_event, button) {
    const { setting, value } = button.dataset;
    if ( !game.user.isGM || !MODES.some(mode => mode.setting === setting) ) return;
    await game.settings.set(MODULE_ID, setting, value);
    await this.render();
  }

  static async #onPan(_event, button) {
    if ( !game.user.isGM ) return;
    const behavior = await this.#find(button);
    if ( behavior ) await canvas.animatePan(behavior.region.bounds.center);
  }

  static async #onEdit(_event, button) {
    const behavior = await this.#find(button);
    const registry = this.getRegistry();
    if ( !behavior || !registry || !this.#checkActiveGM() ) return;
    let editor = this.editors.get(behavior);
    if ( !editor?.rendered ) {
      editor = new TrapEditor(behavior, registry);
      this.editors.set(behavior, editor);
    }
    await editor.render({ force: true });
  }

  static async #onManage(_event, button) {
    const behavior = await this.#find(button);
    if ( !behavior || !this.#checkActiveGM() ) return;
    if ( button.dataset.operation === "trigger" ) {
      const token = canvas.tokens.controlled[0]?.document;
      if ( !token?.actor ) return ui.notifications.warn(game.i18n.localize(`${PREFIX}.SelectToken`));
      const mode = behavior.system.effectArea.mode;
      const areaTargets = mode === EFFECT_AREA_MODES.TRIGGER
        ? canvas.scene.tokens.contents.filter(candidate => candidate.actor && candidate.testInsideRegion(behavior.region))
        : undefined;
      const outcome = await this.controller.trigger({ behavior, token, areaTargets, event: { type: "gm.trigger" } });
      if ( outcome.accepted ) await this.postResult(behavior, outcome.results);
      else ui.notifications.warn(game.i18n.localize(`${PREFIX}.Unavailable`));
    } else if ( !await this.controller.manage(behavior, button.dataset.operation) ) {
      ui.notifications.warn(game.i18n.localize(`${PREFIX}.Unavailable`));
    }
    await this.render();
  }

  static async #onManageAll(_event, button) {
    if ( !this.#checkActiveGM() ) return;
    for ( const behavior of sceneTrapBehaviors(canvas.scene) ) {
      await this.controller.manage(behavior, button.dataset.operation);
    }
    await this.render();
  }

  async #find(button) {
    if ( !game.user.isGM || !canvas.scene ) return;
    return sceneTrapBehaviors(canvas.scene).find(behavior => behavior.uuid === button.closest("[data-trap]")?.dataset.trap);
  }

  #checkActiveGM() {
    if ( game.users.activeGM?.isSelf ) return true;
    ui.notifications.warn(game.i18n.localize(`${PREFIX}.ActiveGM`));
    return false;
  }
}
