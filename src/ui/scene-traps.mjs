import { TrapEditor } from "./trap-editor.mjs";
import { EFFECT_AREA_MODES, TRAP_STATES, TRAP_TYPE } from "../config.mjs";
import { rearmForTurn } from "../core/state-machine.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const PREFIX = "TRAPWRIGHT.SceneTraps";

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
    position: { width: 640, height: "auto" },
    actions: {
      pan: SceneTraps.#onPan,
      edit: SceneTraps.#onEdit,
      manage: SceneTraps.#onManage,
      manageAll: SceneTraps.#onManageAll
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
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const combat = game.combat;
    const turnKey = combat?.started && combat.scene?.id === canvas.scene?.id
      ? JSON.stringify([combat.id, combat.round, combat.turn]) : null;
    context.traps = sceneTrapBehaviors(canvas.scene).map(behavior => {
      const trap = rearmForTurn(behavior.system, turnKey);
      return {
        uuid: behavior.uuid, name: behavior.name, level: trap.level, fires: trap.fires,
        state: game.i18n.localize(`TRAPWRIGHT.Choices.state.${trap.state}`),
        inFlight: behavior.system.state === TRAP_STATES.TRIGGERED
      };
    });
    return context;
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
