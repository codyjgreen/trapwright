import { EFFECT_AREA_MODES, TRAP_STATES, TRAP_TYPE } from "../config.mjs";
import { sceneShapeFromPreset } from "../core/geometry.mjs";
import { scalePreset } from "../core/scaling.mjs";

export function presetSeverity(preset, level) {
  const bands = Object.entries(preset.severity);
  return bands.find(([, [min, max]]) => level >= min && level <= max)?.[0] ?? bands[0][0];
}

/**
 * Snap a trap's top-left corner to a grid vertex. Foundry's own preview snaps to cell centres as
 * well as corners, and holding Shift to place several traps switches its snapping off entirely,
 * so a trap could land straddling two squares or at a fractional coordinate.
 */
export function snapToGridVertex({ x, y }, gridSize) {
  if ( !Number.isFinite(gridSize) || gridSize <= 0 ) return { x, y };
  return { x: Math.round(x / gridSize) * gridSize, y: Math.round(y / gridSize) * gridSize };
}

/**
 * Build the behavior data from the parts applicable to a live trap.
 * @param {object} preset
 * @param {number} level
 * @param {object} [placement]  Where the trap sits, used to place a preset's effect shape.
 * @param {{x: number, y: number}} [placement.origin]  The trap's top-left corner in scene pixels.
 * @param {number} [placement.pixelsPerFoot]
 */
export function presetBehaviorData(preset, level, { origin = { x: 0, y: 0 }, pixelsPerFoot = 20, visible } = {}) {
  const scaled = scalePreset(preset, level);
  const system = { presetId: preset.id, level, severity: presetSeverity(preset, level) };
  for ( const key of ["trigger", "effectArea", "save", "attack", "damage", "conditions", "detect", "disarm", "reset"] ) {
    if ( Object.hasOwn(scaled, key) ) system[key] = structuredClone(scaled[key]);
  }
  if ( system.effectArea?.mode === EFFECT_AREA_MODES.SHAPE && system.effectArea.shape ) {
    system.effectArea.shape = sceneShapeFromPreset(system.effectArea.shape, origin, pixelsPerFoot);
  }
  system.revealOnTrigger = scaled.afterTrigger?.revealToAll === true;
  // A preset can ask to start visible, and the placement options can override it either way.
  const visibleAtStart = visible ?? preset.visibleAtStart === true;
  system.visibleAtStart = visibleAtStart;
  if ( visibleAtStart ) {
    system.state = TRAP_STATES.REVEALED;
    system.revealedAll = true;
  }
  return system;
}

/** Create the Region and its Trap behavior together in a single document write. */
export function trapRegionData(preset, {
  x = 0, y = 0, w = preset.defaultSize.w, h = preset.defaultSize.h, level = 1,
  gridSize, gridDistance = 5, levelId, visibility, visible
}) {
  if ( ![x, y, w, h, gridSize, gridDistance].every(Number.isFinite) || w <= 0 || h <= 0 || gridSize <= 0
    || gridDistance <= 0 ) {
    throw new RangeError("Trap positions and sizes must describe a valid rectangle.");
  }
  const system = presetBehaviorData(preset, level, { origin: { x, y }, pixelsPerFoot: gridSize / gridDistance, visible });
  // Everyone can see a trap that starts revealed, so its Region is not GM-only.
  const shown = system.visibleAtStart && visibility === CONST.REGION_VISIBILITY.GAMEMASTER
    ? CONST.REGION_VISIBILITY.ALWAYS : visibility;
  return {
    name: preset.name,
    visibility: shown,
    levels: levelId ? [levelId] : [],
    shapes: [{ type: "rectangle", x, y, width: w * gridSize, height: h * gridSize, anchorX: 0, anchorY: 0 }],
    behaviors: [{ type: TRAP_TYPE, name: preset.name, system }]
  };
}

export async function placeTrap(scene, preset, options = {}) {
  const data = trapRegionData(preset, {
    ...options,
    gridSize: scene.grid.size,
    gridDistance: scene.grid.distance,
    visibility: CONST.REGION_VISIBILITY.GAMEMASTER
  });
  const [region] = await scene.createEmbeddedDocuments("Region", [data]);
  return region;
}
