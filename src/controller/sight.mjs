import { canSeeAny, samplePoints } from "../core/line-of-sight.mjs";

/**
 * Foundry's wall backend, or nothing when the canvas has no collision data. The backend is asked
 * for "sight" so that closed doors block and open ones do not.
 */
function foundryBackend() {
  const backends = globalThis.CONFIG?.Canvas?.polygonBackends;
  const factory = backends?.collision ?? backends?.sight;
  if ( typeof factory?.create !== "function" ) return null;
  return { create: options => factory.create({ ...options, type: "sight" }) };
}

/**
 * A cheap "can this token see that trap" test: one wall backend for the token's position, then one
 * collision test per sample point on the trap. It runs whenever a token moves, so it stays small.
 * @param {object} [options]
 * @param {object|null} [options.backend]  Injected in tests; defaults to Foundry's.
 */
export function createSightChecker({ backend = foundryBackend() } = {}) {
  return function canSeeTrap(origin, region) {
    const targets = samplePoints(region?.bounds);
    // No bounds or no wall data: never hide a trap because of a missing API.
    if ( !targets.length || !backend || !origin ) return true;
    let walls;
    try {
      walls = backend.create({ x: origin.x, y: origin.y });
    } catch {
      return true;
    }
    return canSeeAny(origin, targets, (_from, to) => {
      try {
        // A backend answers with a boolean or a collision result object; either means "blocked".
        return Boolean(walls.testCollision(to, { type: "sight", mode: "any" }));
      } catch {
        return false;
      }
    });
  };
}
