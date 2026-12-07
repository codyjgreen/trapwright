import assert from "node:assert/strict";
import { test } from "node:test";
import { createFxDispatcher } from "../src/fx/dispatcher.mjs";
import { createSequencerProvider } from "../src/fx/sequencer.mjs";

test("the dispatcher tries providers by priority and survives failures", async () => {
  const errors = [];
  const calls = [];
  const fx = createFxDispatcher({ onError: error => errors.push(error.message) });
  fx.register({ id: "free", play: async () => { calls.push("free"); return true; } });
  fx.register({ id: "broken", priority: 10, play: async () => { calls.push("broken"); throw new Error("boom"); } });
  fx.register({ id: "premium", priority: 5, available: () => false, play: async () => { calls.push("premium"); return true; } });
  assert.deepEqual(fx.ids, ["broken", "premium", "free"]);
  assert.equal(await fx.play({}), "free");
  assert.deepEqual(calls, ["broken", "free"]);
  assert.deepEqual(errors, ["boom"]);
  assert.throws(() => fx.register({ id: "free", play() {} }), /Duplicate/);
  assert.throws(() => fx.register({ id: "x" }), TypeError);
  const empty = createFxDispatcher();
  assert.equal(await empty.play({}), null);
});

function fakeSequence(log) {
  return () => {
    const seq = {
      scene(id) { log.push(["scene", id]); return seq; },
      effect() {
        const effect = {};
        for ( const method of ["file", "atLocation", "stretchTo"] ) {
          effect[method] = value => { log.push([method, value]); return effect; };
        }
        return effect;
      },
      async play() { log.push(["play"]); }
    };
    return seq;
  };
}

test("the Sequencer provider plays the first resolvable JB2A key and declines otherwise", async () => {
  const log = [];
  const available = new Set(["jb2a.fire_jet.orange"]);
  const provider = createSequencerProvider({ isActive: () => true, exists: key => available.has(key), sequence: fakeSequence(log) });
  const trap = { presetId: "srd.fire-casting-statue",
    effectArea: { mode: "shape", shape: { type: "cone", x: 100, y: 200, radius: 300, angle: 53.13, rotation: 0 } } };
  assert.equal(await provider.play({ behavior: {}, trap, targets: [] }), true);
  assert.deepEqual(log, [["file", "jb2a.fire_jet.orange"], ["atLocation", { x: 100, y: 200 }],
    ["stretchTo", { x: 400, y: 200 }], ["play"]]);

  available.clear();
  assert.equal(await provider.play({ behavior: {}, trap, targets: [] }), false, "no asset → built-in feedback only");
  assert.equal(await provider.play({ behavior: {}, trap: { presetId: "srd.hidden-pit" }, targets: [] }), false);

  const darts = [];
  const dartProvider = createSequencerProvider({ isActive: () => true, exists: () => true, sequence: fakeSequence(darts) });
  const behavior = { region: { bounds: { center: { x: 5, y: 5 } } } };
  const target = { object: { id: "token" } };
  assert.equal(await dartProvider.play({ behavior, trap: { presetId: "srd.poisoned-darts" }, targets: [target, {}] }), true);
  assert.equal(darts.filter(([method]) => method === "stretchTo").length, 1);
});

test("the animation is played on the trap's scene, not the one the GM happens to be viewing", async () => {
  // QA: with the GM on another scene the trap resolved but players on the trap's scene saw no animation.
  const log = [];
  const provider = createSequencerProvider({ isActive: () => true, exists: () => true, sequence: fakeSequence(log) });
  const behavior = { region: { id: "r1", parent: { id: "scene-trap" }, bounds: { x: 0, y: 0, center: { x: 5, y: 5 } } } };
  const trap = { presetId: "srd.poisoned-darts" };
  assert.equal(await provider.play({ behavior, trap, targets: [{ object: { id: "token" } }] }), true);
  assert.deepEqual(log[0], ["scene", "scene-trap"]);

  // A Sequence without .scene() (an older Sequencer) still plays rather than throwing.
  const plain = [];
  const plainProvider = createSequencerProvider({ isActive: () => true, exists: () => true,
    sequence: () => ({ effect: () => ({ file: () => ({ atLocation: () => ({ stretchTo: () => ({}) }) }) }), play: async () => { plain.push("play"); } }) });
  assert.equal(await plainProvider.play({ behavior, trap, targets: [{ object: { id: "token" } }] }), true);
  assert.deepEqual(plain, ["play"]);
});
