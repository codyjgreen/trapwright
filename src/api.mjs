import { MODULE_ID, TRAP_TYPE } from "./config.mjs";
import { createPresetRegistry } from "./core/presets.mjs";
import { placeTrap } from "./region/placement.mjs";
import { sceneTrapBehaviors } from "./ui/scene-traps.mjs";

/**
 * @param {object} deps
 * @param {object} [deps.fx]        The effects dispatcher.
 * @param {object} [deps.services]  Filled in by main once the controller exists: { trigger, manage }.
 */
export async function initializePresetAPI({ fx, services = {} } = {}) {
  const registry = createPresetRegistry();
  const base = "modules/trapwright/presets";
  const load = async file => {
    const response = await fetch(foundry.utils.getRoute(`${base}/${file}`));
    if ( !response.ok ) throw new Error(`Unable to load Trapwright preset ${file} (${response.status}).`);
    return response.json();
  };
  const files = await load("index.json");
  registry.registerPresets("Trapwright", await Promise.all(files.map(load)));

  game.modules.get(MODULE_ID).api = Object.freeze({
    registerPresets: registry.registerPresets,
    /** Copies of every registered preset, with the pack that registered it. */
    listPresets: () => registry.list(),
    async placeTrap(scene, presetId, options) {
      if ( !game.user.isGM ) throw new Error("Only a GM can place a trap.");
      const preset = registry.get(presetId);
      if ( !preset ) throw new Error(`Unknown trap preset: ${presetId}`);
      return placeTrap(scene, preset, options);
    },
    /** Every trap behavior on a scene (the current one by default). */
    listTraps(scene = canvas.scene) {
      return sceneTrapBehaviors(scene);
    },
    /**
     * Fire a trap as the GM. Accepts a behavior or its UUID. `token` (or `tokenId`) names the
     * creature that set it off; without one, or with one that is not in the trap, the trap goes off
     * against whoever is in its area. Resolves to { accepted, results }.
     */
    async trigger(behaviorOrUuid, { token, tokenId } = {}) {
      if ( !game.users.activeGM?.isSelf ) throw new Error("Only the active GM can trigger a trap.");
      const behavior = typeof behaviorOrUuid === "string" ? await fromUuid(behaviorOrUuid) : behaviorOrUuid;
      if ( behavior?.type !== TRAP_TYPE ) throw new Error("Not a Trapwright trap.");
      const scene = behavior.parent?.parent;
      const target = token ?? (tokenId ? scene?.tokens.get(tokenId) : undefined);
      return services.trigger({ behavior, token: target });
    },
    /** Apply a GM state action: "arm", "disarm", "reveal", "hide" or "reset". Resolves to true if it changed. */
    async setState(behaviorOrUuid, action) {
      if ( !game.users.activeGM?.isSelf ) throw new Error("Only the active GM can change a trap.");
      const behavior = typeof behaviorOrUuid === "string" ? await fromUuid(behaviorOrUuid) : behaviorOrUuid;
      if ( behavior?.type !== TRAP_TYPE ) throw new Error("Not a Trapwright trap.");
      return services.manage(behavior, action);
    },
    registerFxProvider(provider) {
      if ( !fx ) throw new Error("Effects are not available.");
      fx.register(provider);
    }
  });
  return registry;
}
