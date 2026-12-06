import { EFFECT_AREA_MODES } from "../config.mjs";
import { isEffectShape, pointInShape } from "../core/geometry.mjs";

/**
 * Where the triggering token meets the trap. A mover is paused on the boundary before its document
 * moves, so clamp its center to the trap's bounds; a token already inside keeps its own center.
 */
export function entryPoint(token, region) {
  const center = token.getCenterPoint();
  const bounds = region?.bounds;
  if ( !bounds ) return center;
  return {
    x: Math.min(Math.max(center.x, bounds.x), bounds.x + bounds.width),
    y: Math.min(Math.max(center.y, bounds.y), bounds.y + bounds.height)
  };
}

/**
 * Find the tokens an area trap affects. The triggering token always counts for a trigger-area
 * trap: it is paused on the boundary when the trap fires, so it is not inside the Region yet.
 * @returns {TokenDocument[]|undefined}  undefined when the trap has no usable area.
 */
export function findAreaTargets(behavior, token, trap = behavior.system) {
  const region = behavior.region;
  const scene = region?.parent ?? token.parent;
  if ( !scene ) return;
  const candidates = scene.tokens.contents.filter(candidate => candidate.actor
    && (!region?.includedInLevel || region.includedInLevel(candidate.level)));
  const { mode, shape } = trap.effectArea;
  if ( mode === EFFECT_AREA_MODES.TRIGGER ) {
    const inside = candidates.filter(candidate => candidate !== token && candidate.testInsideRegion(region));
    return token.actor ? [token, ...inside] : inside;
  }
  if ( mode === EFFECT_AREA_MODES.SHAPE ) {
    if ( !isEffectShape(shape) ) return;
    return candidates.filter(candidate => pointInShape(shape,
      candidate === token ? entryPoint(token, region) : candidate.getCenterPoint()));
  }
}
