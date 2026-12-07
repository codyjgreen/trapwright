/**
 * Curated Premium effects. Each step lists Sequencer database keys in preference order: JB2A Patreon
 * variants first, then JB2A Free. A step plays the first key that resolves; a trap with no resolvable
 * step declines, so the free core's built-in feedback stands alone.
 */
export const CURATED = Object.freeze({
  "srd.fire-casting-statue": [
    { at: "apex", to: "coneEnd", keys: ["jb2a.breath_weapons.fire.cone.orange.02", "jb2a.breath_weapons.fire.cone.orange.01",
      "jb2a.burning_hands.01.orange"] },
    { at: "targets", delay: 600, keys: ["jb2a.impact.005.orange", "jb2a.impact.007.orange"], scaleToToken: 1.4 },
    { shake: { duration: 400, strength: 6 } }
  ],
  "srd.poisoned-darts": [
    { at: "origin", to: "targets", keys: ["jb2a.dart.01.throw.physical.white", "jb2a.arrow.poison.green.01"] }
  ],
  "srd.collapsing-roof": [
    { at: "region", keys: ["jb2a.falling_rocks.top.2x1.grey", "jb2a.falling_rocks.top.1x1.grey"], scaleToRegion: true },
    { at: "region", delay: 500, keys: ["jb2a.impact.ground_crack.orange.01", "jb2a.ground_cracks.orange.01"], scaleToRegion: true },
    { shake: { duration: 800, strength: 12 } }
  ],
  "srd.hidden-pit": [
    { at: "targets", keys: ["jb2a.impact.ground_crack.orange.01", "jb2a.ground_cracks.orange.01"], scaleToToken: 1.6 },
    { shake: { duration: 300, strength: 4 } }
  ],
  "srd.spiked-pit": [
    { at: "targets", keys: ["jb2a.spike_trap.05x05ft.top.base.normal.01", "jb2a.impact.ground_crack.orange.02", "jb2a.impact.ground_crack.orange.01"], scaleToToken: 1.4 },
    { at: "targets", delay: 300, keys: ["jb2a.ice_spikes.radial.burst.white"], scaleToToken: 1.2 },
    { shake: { duration: 300, strength: 5 } }
  ],
  "srd.falling-net": [
    { at: "targets", keys: ["jb2a.entangle.brown", "jb2a.entangle.green"], scaleToToken: 1.5, duration: 3000 }
  ],
  "srd.poisoned-needle": [
    { at: "targets", keys: ["jb2a.impact.007.yellow", "jb2a.impact.006.yellow"], scaleToToken: 1 }
  ],
  "original.slick-floor": [
    { at: "region", keys: ["jb2a.grease.dark_brown.loop"], scaleToRegion: true, duration: 3000 }
  ],
  "original.alarm-tripwire": [
    { at: "region", keys: ["jb2a.icon.music_note.blue"], scaleToRegion: false, duration: 2500 }
  ],

  // Pack 1: Tomb of the Sun King.
  "sun-king.sand-flood": [
    { at: "region", keys: ["jb2a.ambient_fog.001.complete.large.white"], scaleToRegion: true, duration: 4000 },
    { at: "region", delay: 300, keys: ["jb2a.falling_rocks.top.2x1.sandstone", "jb2a.falling_rocks.top.2x1.grey", "jb2a.falling_rocks.top.1x1.grey"], scaleToRegion: true },
    { shake: { duration: 1200, strength: 8 } }
  ],
  "sun-king.scarab-urn": [
    { at: "area", keys: ["jb2a.cloud_of_daggers.daggers.orange"], duration: 3000 },
    { at: "targets", delay: 400, keys: ["jb2a.impact.005.orange"], scaleToToken: 1 }
  ],
  "sun-king.sarcophagus-lid": [
    { at: "targets", keys: ["jb2a.impact.ground_crack.orange.01", "jb2a.ground_cracks.orange.01"], scaleToToken: 1.4 },
    { shake: { duration: 300, strength: 6 } }
  ],
  "sun-king.collapsing-stairs": [
    { at: "region", keys: ["jb2a.falling_rocks.top.2x1.sandstone", "jb2a.falling_rocks.top.2x1.grey", "jb2a.falling_rocks.top.1x1.grey"], scaleToRegion: true },
    { shake: { duration: 600, strength: 8 } }
  ],
  "sun-king.mummy-dust": [
    { at: "area", keys: ["jb2a.fog_cloud.02.green", "jb2a.fog_cloud.01.white", "jb2a.ambient_fog.001.complete.large.white"], duration: 4000 },
    { at: "targets", delay: 500, keys: ["jb2a.toll_the_dead.green.skull_smoke"], scaleToToken: 1.2 }
  ],
  "sun-king.cursed-gold": [
    { at: "targets", keys: ["jb2a.condition.curse.01.001.purple", "jb2a.icon.fear.dark_purple", "jb2a.markers.fear.dark_purple.01"], scaleToToken: 1, duration: 2500 }
  ],
  "sun-king.blade-pendulum": [
    { at: "targets", keys: ["jb2a.melee_generic.slash.01.orange"], scaleToToken: 1.6 }
  ],
  "sun-king.false-door": [
    { at: "targets", keys: ["jb2a.spear.melee.01.white"], scaleToToken: 1.4 },
    { shake: { duration: 250, strength: 4 } }
  ]
});

function coneEnd(shape) {
  const radians = (shape.rotation ?? 0) * Math.PI / 180;
  return { x: shape.x + shape.radius * Math.cos(radians), y: shape.y + shape.radius * Math.sin(radians) };
}

/** A point two grid squares west of the trap, level with the target, for thrown and fired effects. */
export function launchPoint(region, token) {
  const grid = region.parent?.grid?.size ?? globalThis.canvas?.grid?.size ?? 100;
  const target = token.object?.center ?? token.getCenterPoint?.() ?? region.bounds.center;
  return { x: region.bounds.x - 2 * grid, y: target.y };
}

/**
 * Turn a curated entry into concrete Sequencer calls. Pure apart from the injected sequence.
 * @returns {number}  How many visual effects were queued.
 */
export function buildSequence(seq, steps, { behavior, trap, targets, exists, reducedMotion }) {
  let queued = 0;
  const region = behavior.region;
  const center = region.bounds.center;
  const tokens = targets.filter(token => token?.object);
  for ( const step of steps ) {
    // Screen shake is played by each client for itself (see playLocalShake), so it follows
    // that player's reduced-motion preference rather than the GM's.
    if ( step.shake ) continue;
    const key = step.keys.find(candidate => exists(candidate));
    if ( !key ) continue;
    const shape = trap.effectArea?.shape;
    const make = () => {
      const effect = seq.effect().file(key);
      if ( step.delay ) effect.delay(step.delay);
      if ( step.duration ) effect.duration(step.duration);
      return effect;
    };
    if ( step.at === "apex" ) {
      if ( !shape || shape.type !== "cone" ) continue;
      make().atLocation({ x: shape.x, y: shape.y }).stretchTo(coneEnd(shape));
      queued++;
    } else if ( step.at === "area" ) {
      // The centre of a circular effect area, sized to it; otherwise the whole Region.
      if ( shape?.type === "circle" ) make().atLocation({ x: shape.x, y: shape.y }).size({ width: shape.radius * 2, height: shape.radius * 2 });
      else make().atLocation(center).size({ width: region.bounds.width, height: region.bounds.height });
      queued++;
    } else if ( step.at === "region" ) {
      const effect = make().atLocation(center);
      if ( step.scaleToRegion ) effect.size({ width: region.bounds.width, height: region.bounds.height });
      queued++;
    } else if ( step.at === "origin" ) {
      // Darts are fired from the wall beside the trap, so the flight is visible even when the target
      // stands in the middle of the trap.
      for ( const token of tokens ) { make().atLocation(launchPoint(region, token)).stretchTo(token.object); queued++; }
    } else if ( step.at === "targets" ) {
      for ( const token of tokens ) {
        const effect = make().atLocation(token.object);
        if ( step.scaleToToken ) effect.scaleToObject(step.scaleToToken);
        queued++;
      }
    }
  }
  return queued;
}

/**
 * Shake this client's screen for a trap that just went off, if its curated effect shakes, at least one
 * of its animations is available, and this player has not asked for reduced motion.
 * @returns {boolean}  Whether a shake was played.
 */
export function playLocalShake(presetId, { exists, sequence, reducedMotion, curated = CURATED }) {
  const steps = curated[presetId];
  const shake = steps?.find(step => step.shake)?.shake;
  if ( !shake || reducedMotion ) return false;
  if ( !steps.some(step => step.keys?.some(key => exists(key))) ) return false;
  void sequence().canvasPan().shake({ ...shake, rotation: false }).play({ local: true });
  return true;
}

/**
 * Sound effects from PSFX (Peri's Sound Effects) through Sequencer, in preference order. Played by
 * each client for itself in place of the free core's built-in sound. Filled from the PSFX database.
 */
export const CURATED_SOUNDS = Object.freeze({
  "srd.fire-casting-statue": ["psfx.creature.dragons.attacks.breath.small.fire"],
  "srd.poisoned-darts": ["psfx.ranged-weapons.longbow"],
  "srd.collapsing-roof": ["psfx.creature.movement.burrow.breach", "psfx.impacts.bludgeoning"],
  "srd.hidden-pit": ["psfx.impacts.bludgeoning"],
  "srd.spiked-pit": ["psfx.impacts.slashing.v1", "psfx.impacts.bludgeoning"],
  "srd.falling-net": ["psfx.1st-level-spells.entangle.vines.v1.001.intro"],
  "srd.poisoned-needle": ["psfx.cantrips.poison-spray.v1"],
  "original.alarm-tripwire": ["psfx.cantrips.toll-the-dead.ominous-bell"],
  "sun-king.sand-flood": ["psfx.creature.movement.burrow.breach"],
  "sun-king.scarab-urn": ["psfx.impacts.slashing.v1"],
  "sun-king.sarcophagus-lid": ["psfx.impacts.bludgeoning"],
  "sun-king.collapsing-stairs": ["psfx.creature.movement.burrow.breach", "psfx.impacts.bludgeoning"],
  "sun-king.mummy-dust": ["psfx.impacts.magicaleffects.necrotic"],
  "sun-king.cursed-gold": ["psfx.cantrips.toll-the-dead.ominous-bell"],
  "sun-king.blade-pendulum": ["psfx.weapon-swooshes.heavy.v1.group01"],
  "sun-king.false-door": ["psfx.doors.hall.open.wooden", "psfx.impacts.slashing.v1"]
});

/**
 * Play this trap's curated sound on this client only.
 * @returns {boolean}  Whether a sound was played (the caller then skips the built-in sound).
 */
export function playLocalSound(presetId, { exists, sequence, volume = 0.6, sounds = CURATED_SOUNDS }) {
  const key = sounds[presetId]?.find(candidate => exists(candidate));
  if ( !key ) return false;
  void sequence().sound().file(key).volume(volume).play({ local: true });
  return true;
}

export function createCuratedProvider({ isActive, exists, sequence, reducedMotion = () => false, curated = CURATED, extra = () => ({}) }) {
  return {
    id: "trapwright-premium.curated",
    priority: 10,
    available: isActive,
    async play({ behavior, trap, targets = [] }) {
      const steps = extra()[trap.presetId] ?? curated[trap.presetId];
      if ( !steps ) return false;
      // Play on the trap's own scene: the active GM may be looking at a different one.
      const sceneId = behavior?.region?.parent?.id;
      const made = sequence();
      const seq = sceneId && typeof made.scene === "function" ? made.scene(sceneId) : made;
      const queued = buildSequence(seq, steps, { behavior, trap, targets, exists, reducedMotion: reducedMotion() });
      if ( !queued ) return false;
      await seq.play();
      return true;
    }
  };
}
