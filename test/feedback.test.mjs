import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";

// Minimal browser and canvas stand-ins for the built-in feedback.
const sounds = [];
const added = [];
let reduce = false;
const hooks = new Map();
let nextHook = 1;
globalThis.Hooks = {
  on(name, fn) { const id = nextHook++; hooks.set(id, { name, fn }); return id; },
  off(name, id) { hooks.delete(id); },
  emit(name, ...args) { for ( const { name: n, fn } of [...hooks.values()] ) if ( n === name ) fn(...args); }
};
globalThis.matchMedia = () => ({ matches: reduce });
foundry.audio = { AudioHelper: { play: data => sounds.push(data.src) } };
class Graphics { beginFill() {} drawPolygon() {} endFill() {} destroy() { this.destroyed = true; } }
globalThis.PIXI = { Graphics };
const scene = {};
globalThis.canvas = { ready: true, scene, interface: { addChild: g => { added.push(g); return g; } }, app: { ticker: { add() {}, remove() {} } } };
const { playTrapFeedback, REVEAL_WAIT_MS } = await import("../src/fx/feedback.mjs");
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const trap = visible => {
  const region = { parent: scene, polygons: [{ points: [0, 0, 1, 0, 1, 1] }], object: { isVisible: visible } };
  return { region };
};

test("a visible trap plays its sound and flashes at once", () => {
  sounds.length = added.length = 0;
  playTrapFeedback(trap(true), { sound: "sounds/drums.wav" });
  assert.deepEqual(sounds, ["sounds/drums.wav"]);
  assert.equal(added.length, 1);
});

test("a trap hidden from this player flashes when it is revealed, and only once", async () => {
  sounds.length = added.length = 0;
  const behavior = trap(false);
  playTrapFeedback(behavior);
  assert.equal(added.length, 0);
  assert.deepEqual(sounds, ["sounds/lock.wav"], "the sound still plays");
  behavior.region.object.isVisible = true;
  Hooks.emit("updateRegion", {});            // another Region: ignored
  Hooks.emit("updateRegion", behavior.region);
  await wait(80);
  assert.equal(added.length, 1);
  Hooks.emit("updateRegion", behavior.region);
  await wait(80);
  assert.equal(added.length, 1);
  assert.equal(hooks.size, 0, "the reveal listener is removed");
});

test("a trap that stays hidden never flashes, and the listener is cleaned up", async () => {
  added.length = 0;
  const behavior = trap(false);
  playTrapFeedback(behavior);
  Hooks.emit("updateRegion", behavior.region); // updated but still hidden
  await wait(80);
  assert.equal(added.length, 0);
  playTrapFeedback(trap(false));
  assert.equal(hooks.size, 1);
  await wait(REVEAL_WAIT_MS + 50);
  assert.equal(hooks.size, 0);
});

test("reduced motion and the flash option skip the flash but keep the sound", () => {
  sounds.length = added.length = 0;
  reduce = true;
  playTrapFeedback(trap(true));
  reduce = false;
  playTrapFeedback(trap(true), { flash: false });
  assert.equal(added.length, 0);
  assert.equal(hooks.size, 0);
  assert.equal(sounds.length, 2);
});
