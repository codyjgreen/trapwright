/**
 * Curated animations are played by every client for itself, from its own Sequencer database.
 * A shared sequence built on the active GM picks keys from the GM's database, so with both JB2A
 * modules enabled the GM chose Patreon-only keys and Free-database clients got "Invalid Asset".
 */
import { buildSequence, CURATED } from "./fx-curated.mjs";

export const FX_MESSAGE = "trapwright-premium.fx";

/**
 * Play this trap's curated animation on this client only.
 * @param {object} options
 * @param {(key: string) => boolean} options.exists  This client's Sequencer database.
 * @param {() => object} options.sequence
 * @param {(uuid: string) => Promise<object|null>} [options.resolve]
 */
export function createLocalPlayer({
  exists, sequence, reducedMotion = () => false, resolve = uuid => globalThis.fromUuid(uuid),
  curated = CURATED, extra = () => ({})
}) {
  return async function playLocally({ behavior: behaviorUuid, targets: targetUuids = [], presetId }) {
    const steps = extra()[presetId] ?? curated[presetId];
    if ( !steps ) return false;
    const behavior = await resolve(behaviorUuid);
    if ( !behavior?.region ) return false;
    const targets = (await Promise.all(targetUuids.map(resolve))).filter(Boolean);
    const sceneId = behavior.region.parent?.id;
    const made = sequence();
    const seq = sceneId && typeof made.scene === "function" ? made.scene(sceneId) : made;
    const queued = buildSequence(seq, steps, { behavior, trap: behavior.system, targets, exists, reducedMotion: reducedMotion() });
    if ( !queued ) return false;
    await seq.play({ local: true });
    return true;
  };
}

/**
 * The effects provider the core calls on the active GM. It no longer builds a shared sequence:
 * it tells every client to play its own copy, and reports that the effect was handled so the
 * core's own starter provider does not also broadcast one.
 */
export function createCuratedProvider({ isActive, broadcast, curated = CURATED, extra = () => ({}) }) {
  return {
    id: "trapwright-premium.curated",
    priority: 10,
    available: isActive,
    async play({ behavior, trap, targets = [] }) {
      const steps = extra()[trap.presetId] ?? curated[trap.presetId];
      if ( !steps ) return false;
      broadcast({
        type: FX_MESSAGE,
        behavior: behavior.uuid,
        targets: targets.map(target => target?.uuid).filter(Boolean),
        presetId: trap.presetId
      });
      return true;
    }
  };
}
