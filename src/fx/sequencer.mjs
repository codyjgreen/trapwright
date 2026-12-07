import { EFFECT_AREA_MODES } from "../config.mjs";

/**
 * Starter animations for selected free presets, played with Sequencer when a compatible JB2A
 * library is active. Each entry lists database keys in preference order: a key only plays if it
 * resolves in the GM's Sequencer database, so a missing library or asset simply declines.
 */
export const STARTER_EFFECTS = Object.freeze({
  "srd.fire-casting-statue": {
    kind: "cone",
    keys: ["jb2a.burning_hands.01.orange", "jb2a.breath_weapons.fire.line.orange", "jb2a.fire_jet.orange"]
  },
  "srd.poisoned-darts": {
    kind: "projectile",
    keys: ["jb2a.arrow.poison.green.01", "jb2a.arrow.physical.white.01"]
  }
});

function endOfCone(shape) {
  const radians = (shape.rotation ?? 0) * Math.PI / 180;
  return { x: shape.x + shape.radius * Math.cos(radians), y: shape.y + shape.radius * Math.sin(radians) };
}

/**
 * @param {object} deps
 * @param {() => boolean} deps.isActive  Whether Sequencer is enabled.
 * @param {(key: string) => boolean} deps.exists  Whether a database key resolves.
 * @param {() => object} deps.sequence  Create a new Sequence.
 */
export function createSequencerProvider({ isActive, exists, sequence, effects = STARTER_EFFECTS }) {
  return {
    id: "trapwright.sequencer",
    priority: 0,
    available: isActive,
    async play({ behavior, trap, targets }) {
      const entry = effects[trap.presetId];
      if ( !entry ) return false;
      const key = entry.keys.find(candidate => exists(candidate));
      if ( !key ) return false;
      const seq = onTrapScene(sequence(), behavior);
      if ( entry.kind === "cone" ) {
        const shape = trap.effectArea?.mode === EFFECT_AREA_MODES.SHAPE ? trap.effectArea.shape : null;
        if ( !shape ) return false;
        seq.effect().file(key).atLocation({ x: shape.x, y: shape.y }).stretchTo(endOfCone(shape));
      } else {
        const region = behavior.region;
        const grid = region.parent?.grid?.size ?? 100;
        const hit = targets.filter(token => token?.object);
        if ( !hit.length ) return false;
        // Fired from two squares beside the trap, so the flight is visible when the target stands in its middle.
        for ( const token of hit ) {
          const origin = { x: region.bounds.x - 2 * grid, y: token.object.center?.y ?? region.bounds.center.y };
          seq.effect().file(key).atLocation(origin).stretchTo(token.object);
        }
      }
      await seq.play();
      return true;
    }
  };
}

/**
 * Point a Sequence at the trap's own scene. Without this the effect is created on the scene the
 * active GM happens to be viewing, so players standing at the trap see nothing.
 */
export function onTrapScene(seq, behavior) {
  const sceneId = behavior?.region?.parent?.id;
  if ( sceneId && typeof seq.scene === "function" ) seq.scene(sceneId);
  return seq;
}
