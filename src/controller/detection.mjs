import { TRAP_STATES, TRAP_TYPE } from "../config.mjs";

/** Measure from the token center to the closest boundary in scene units. */
export function distanceToTrap(token, region, range, position = {}) {
  const level = position.level ?? token.level;
  const elevation = position.elevation ?? token.elevation;
  if ( !region.includedInLevel(level) ) return Infinity;
  const { bottom, top, topInclusive } = region.elevation;
  const head = elevation + token.depth * token.parent.grid.distance;
  if ( head < bottom || (head === bottom && token.depth > 0)
    || elevation > top || (!topInclusive && elevation === top && top !== bottom) ) return Infinity;

  const { x, y } = token.getCenterPoint(position);
  const pixels = token.parent.dimensions.distancePixels;
  const bounds = region.bounds;
  const dx = Math.max(bounds.left - x, 0, x - bounds.right);
  const dy = Math.max(bounds.top - y, 0, y - bounds.bottom);
  if ( Math.hypot(dx, dy) > range * pixels ) return Infinity;
  if ( token.testInsideRegion(region, position) ) return 0;

  let closest = Infinity;
  for ( const { points } of region.polygons ) {
    for ( let i = 0, j = points.length - 2; i < points.length; j = i, i += 2 ) {
      const ax = points[j];
      const ay = points[j + 1];
      const vx = points[i] - ax;
      const vy = points[i + 1] - ay;
      const lengthSquared = vx * vx + vy * vy;
      if ( !lengthSquared ) continue;
      const t = Math.min(1, Math.max(0, ((x - ax) * vx + (y - ay) * vy) / lengthSquared));
      const distance = Math.hypot(x - ax - t * vx, y - ay - t * vy);
      closest = Math.min(closest, distance);
    }
  }
  return closest / pixels;
}

/** Check only on the active GM and group reveals so shared owners get one update. */
export function createPassiveDetection({ isActiveGM, adapter, getOwners, controller, canSee }) {
  return async function check(token, position, { byGM = false } = {}) {
    // A token the GM is staging into place is not a player walking up to a trap.
    if ( !isActiveGM() || byGM || token.hidden || !token.actor || !token.parent ) return;
    const owners = getOwners(token.actor);
    if ( !owners.length ) return;
    const skillTotals = new Map();
    for ( const region of token.parent.regions ) {
      if ( region.hidden ) continue;
      for ( const behavior of region.behaviors ) {
        const trap = behavior.system;
        if ( behavior.disabled || behavior.type !== TRAP_TYPE || !trap.detect.passive || trap.revealedAll
          || (trap.state !== TRAP_STATES.HIDDEN && trap.state !== TRAP_STATES.REVEALED) ) continue;
        const userIds = owners.filter(user => !trap.revealedTo.includes(user.id)).map(user => user.id);
        if ( !userIds.length ) continue;
        const { skill, dc, range } = trap.detect;
        if ( !skillTotals.has(skill) ) skillTotals.set(skill, adapter.getPassive(token.actor, skill));
        const total = skillTotals.get(skill);
        if ( !Number.isFinite(total) || total < dc ) continue;
        const distance = distanceToTrap(token, region, range, position);
        // Walls block spotting: the token has to be able to see some part of the trap.
        if ( distance <= range && canSee?.(token.getCenterPoint(position), region) !== false ) {
          await controller.notice({ behavior, token, userIds, event: { type: "passiveCheck", total, distance } });
        }
      }
    }
  };
}
