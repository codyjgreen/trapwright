import { canSeeAny, samplePoints } from "../core/line-of-sight.mjs";

/**
 * Foundry's wall test. `testCollision(origin, destination, config)` is a static method on the
 * sight polygon class; "sight" walls make closed doors block and open ones not.
 * Looked up on every call, so the checker can be built before the canvas is ready.
 */
const foundryBackend = {
  testCollision(from, to) {
    const sight = globalThis.CONFIG?.Canvas?.polygonBackends?.sight;
    if ( typeof sight?.testCollision !== "function" ) throw new Error("No wall backend");
    return sight.testCollision(from, to, { type: "sight", mode: "any" });
  }
};

/**
 * A cheap "can this token see that trap" test: one wall test per sample point on the trap.
 * It runs whenever a token moves, so it stays small.
 * @param {object} [options]
 * @param {{testCollision: (from: object, to: object) => unknown}|null} [options.backend]  Injected in tests.
 */
export function createSightChecker({ backend = foundryBackend } = {}) {
  return function canSeeTrap(origin, region) {
    const targets = samplePoints(region?.bounds);
    // No bounds or no wall data: never hide a trap because of a missing API.
    if ( !targets.length || !backend || !origin ) return true;
    let broken = false;
    const seen = canSeeAny(origin, targets, (from, to) => {
      try {
        // Foundry answers true, or a collision object; either means "blocked".
        return Boolean(backend.testCollision(from, to));
      } catch {
        broken = true;
        return false;
      }
    });
    return seen || broken;
  };
}
