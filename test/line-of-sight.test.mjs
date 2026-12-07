import assert from "node:assert/strict";
import { test } from "node:test";
import { canSeeAny, samplePoints } from "../src/core/line-of-sight.mjs";
import { createSightChecker } from "../src/controller/sight.mjs";

const bounds = { x: 100, y: 200, width: 200, height: 100, left: 100, right: 300, top: 200, bottom: 300 };

test("the sample points are the trap's centre and its corners, just inside its edge", () => {
  assert.deepEqual(samplePoints(bounds), [
    { x: 200, y: 250 },
    { x: 112.5, y: 212.5 }, { x: 287.5, y: 212.5 }, { x: 287.5, y: 287.5 }, { x: 112.5, y: 287.5 }
  ]);
  assert.deepEqual(samplePoints(undefined), []);
  assert.deepEqual(samplePoints({ x: 0, y: 0, width: 0, height: 0 }), [{ x: 0, y: 0 }]);
});

test("a trap is seen when any sample point is not blocked", () => {
  const origin = { x: 0, y: 250 };
  const targets = samplePoints(bounds);
  assert.equal(canSeeAny(origin, targets, () => true), false, "every point is behind a wall");
  assert.equal(canSeeAny(origin, targets, () => false), true);
  assert.equal(canSeeAny(origin, targets, (from, to) => to.x === 100 && to.y === 200), true, "one clear corner is enough");
  assert.equal(canSeeAny(origin, [], () => false), false, "nothing to look at");
  // Standing on the trap is always a sighting, whatever the walls say.
  assert.equal(canSeeAny({ x: 200, y: 250 }, [{ x: 200, y: 250 }], () => true), true);
});

test("the checker asks the wall backend once per sample point, from the token", () => {
  const asked = [];
  const backend = { testCollision: (from, to) => { asked.push([from, to]); return !(to.x === 112.5 && to.y === 287.5); } };
  const canSee = createSightChecker({ backend });
  assert.equal(canSee({ x: 0, y: 250 }, { bounds }), true, "only the last corner is clear, and it is enough");
  assert.equal(asked.length, 5, "one test per sample point");
  assert.ok(asked.every(([from]) => from.x === 0 && from.y === 250), "every test starts at the token");
});

test("Foundry's sight test is called statically, with sight walls", async () => {
  const calls = [];
  globalThis.CONFIG = { Canvas: { polygonBackends: { sight: { testCollision: (...args) => { calls.push(args); return true; } } } } };
  try {
    assert.equal(createSightChecker()({ x: 0, y: 250 }, { bounds }), false);
    assert.equal(calls.length, 5);
    assert.deepEqual(calls[0][2], { type: "sight", mode: "any" });
  } finally {
    delete globalThis.CONFIG;
  }
});

test("with no wall backend, or one that throws, spotting is never blocked", () => {
  assert.equal(createSightChecker({ backend: null })({ x: 0, y: 0 }, { bounds }), true);
  assert.equal(createSightChecker()({ x: 0, y: 0 }, { bounds }), true, "no CONFIG at all");
  const flaky = { testCollision: () => { throw new Error("bad point"); } };
  assert.equal(createSightChecker({ backend: flaky })({ x: 0, y: 0 }, { bounds }), true);
  assert.equal(createSightChecker({ backend: { testCollision: () => true } })({ x: 0, y: 0 }, {}), true,
    "a trap with no bounds cannot be tested");
});

test("a backend that answers with a collision object still counts as blocked", () => {
  const object = { x: 1, y: 2 };
  const canSee = createSightChecker({ backend: { testCollision: () => object } });
  assert.equal(canSee({ x: 0, y: 250 }, { bounds }), false);
});
