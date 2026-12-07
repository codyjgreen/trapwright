import { EFFECT_AREA_MODES } from "../config.mjs";
import { isEffectShape, pointInShape } from "../core/geometry.mjs";

/**
 * Find the tokens an area trap affects. The triggering token always counts: it is paused on the
 * boundary when the trap fires, so it is not inside the Region (or a shape drawn over it) yet.
 * A null token means the trap was fired remotely (a chain, a puzzle plate): only the creatures
 * actually in the area are affected.
 * @returns {TokenDocument[]|undefined}  undefined when the trap has no usable area.
 */
/**
 * Whether a token is off the ground above this trap. A Region's elevation is unbounded by default,
 * so a token flying at 30 ft walked into a pit (QA). Traps with "ignore flying" switched on skip it.
 */
export function isFlyingOver(behavior, token) {
  const elevation = Number(token?.elevation ?? 0);
  if ( !token?.actor || !Number.isFinite(elevation) || elevation <= 0 ) return false;
  const top = behavior?.region?.elevation?.top;
  return Number.isFinite(top) ? elevation > top : true;
}

export function findAreaTargets(behavior, token, trap = behavior.system) {
  const region = behavior.region;
  const scene = region?.parent ?? token?.parent;
  if ( !scene ) return;
  const ignoreFlying = trap.trigger?.ignoreFlying === true;
  const candidates = scene.tokens.contents.filter(candidate => candidate.actor
    && (!region?.includedInLevel || region.includedInLevel(candidate.level))
    && !(ignoreFlying && isFlyingOver(behavior, candidate)));
  const { mode, shape } = trap.effectArea;
  if ( mode === EFFECT_AREA_MODES.TRIGGER ) {
    const inside = candidates.filter(candidate => candidate !== token && candidate.testInsideRegion(region));
    return token?.actor ? [token, ...inside] : inside;
  }
  if ( mode === EFFECT_AREA_MODES.SHAPE ) {
    if ( !isEffectShape(shape) ) return;
    // Whoever set the trap off is always caught (the statue breathes at the creature on its plate),
    // plus every other creature inside the shape.
    const inside = candidates.filter(candidate => candidate !== token && pointInShape(shape, candidate.getCenterPoint()));
    return token?.actor ? [token, ...inside] : inside;
  }
}

/**
 * Whether a token really is in this trap's Region. Used to stop a chain or a puzzle plate from
 * aiming a distant trap at the creature that set off the first one.
 */
export function tokenInsideTrap(behavior, token) {
  const region = behavior?.region;
  if ( !region || !token?.actor ) return false;
  try {
    return token.testInsideRegion(region) === true;
  } catch {
    return false;
  }
}
