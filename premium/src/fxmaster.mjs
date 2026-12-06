/**
 * Optional FX Master particles inside a trap's area for a few seconds after it goes off
 * (dust for collapses, embers for the fire statue, green fog for mummy dust, bugs for the scarab urn).
 * They add to the JB2A animations; nothing plays when FX Master is not active.
 * @module trapwright-premium/fxmaster
 */
const MODULE_ID = "trapwright-premium";

export const FXMASTER_TYPE = "fxmaster.particleEffectsRegion";

/** Particle type, optional tint and FX Master parameters per preset. */
export const FXMASTER_EFFECTS = Object.freeze({
  "srd.fire-casting-statue": { type: "embers", options: { density: 1.2 } },
  "srd.collapsing-roof": { type: "fog", tint: "#9c8f7a", options: { density: 0.15 } },
  "srd.spiked-pit": { type: "fog", tint: "#8a7d68", options: { density: 0.1 } },
  "srd.hidden-pit": { type: "fog", tint: "#8a7d68", options: { density: 0.1 } },
  "sun-king.sand-flood": { type: "fog", tint: "#d9b77a", options: { density: 0.15 } },
  "sun-king.collapsing-stairs": { type: "fog", tint: "#c2a36b", options: { density: 0.15 } },
  "sun-king.mummy-dust": { type: "fog", tint: "#6fae4a", options: { density: 0.15 } },
  "sun-king.scarab-urn": { type: "spiders", options: { density: 0.3 } }
});

/** The RegionBehavior data FX Master needs to show one particle type in a Region. */
export function particleBehaviorData(presetId, effects = FXMASTER_EFFECTS) {
  const effect = effects[presetId];
  if ( !effect ) return null;
  const { type, tint, options = {} } = effect;
  const system = { events: [], [`${type}_enabled`]: true };
  if ( tint ) Object.assign(system, { [`${type}_tint_apply`]: true, [`${type}_tint`]: tint });
  for ( const [key, value] of Object.entries(options) ) system[`${type}_${key}`] = value;
  return {
    type: FXMASTER_TYPE,
    name: "Trapwright effect",
    system,
    flags: { [MODULE_ID]: { temporary: true } }
  };
}

/**
 * @param {object} deps
 * @param {() => boolean} deps.isActive   FX Master is active, the type is registered and the setting is on.
 * @param {number} [deps.durationMs]       How long the particles stay.
 * @param {Function} [deps.onError]
 */
export function createFxMasterPlayer({ isActive, durationMs = 8000, onError = console.error, wait = ms => new Promise(r => setTimeout(r, ms)) }) {
  return async function play(behavior) {
    if ( !isActive() ) return false;
    const region = behavior?.region;
    const data = region && particleBehaviorData(behavior.system?.presetId);
    if ( !data ) return false;
    let created;
    try {
      [created] = await region.createEmbeddedDocuments("RegionBehavior", [data]);
      await wait(durationMs);
    } catch ( error ) {
      onError(error);
    } finally {
      try { if ( created && region.behaviors.has(created.id) ) await created.delete(); } catch ( error ) { onError(error); }
    }
    return Boolean(created);
  };
}

/** Remove particle behaviors left behind when the GM reloaded during an effect. */
export async function removeLeftoverParticles(scenes) {
  for ( const scene of scenes ) {
    for ( const region of scene.regions ) {
      const ids = region.behaviors.filter(b => b.type === FXMASTER_TYPE && b.getFlag(MODULE_ID, "temporary")).map(b => b.id);
      if ( ids.length ) await region.deleteEmbeddedDocuments("RegionBehavior", ids);
    }
  }
}
