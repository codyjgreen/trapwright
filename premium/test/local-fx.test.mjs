import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";
import { CURATED } from "../src/fx-curated.mjs";
import { createCuratedProvider, createLocalPlayer, FX_MESSAGE } from "../src/local-fx.mjs";

function fakeSequence(log) {
  const chain = name => new Proxy({}, { get: (_t, method) => (...args) => { log.push([name, method, ...args]); return chain(name); } });
  return {
    scene: id => { log.push(["scene", id]); return fakeSequence(log); },
    effect: () => { log.push(["effect"]); return chain("effect"); },
    play: async options => log.push(["play", options])
  };
}

const behavior = {
  uuid: "Scene.a.Region.r.RegionBehavior.b",
  system: { presetId: "srd.spiked-pit", effectArea: { mode: "triggerer" } },
  region: { parent: { id: "scene-trap" }, bounds: { center: { x: 50, y: 50 }, width: 200, height: 100 } }
};
const token = { uuid: "Scene.a.Token.t", object: "T1" };
const documents = { [behavior.uuid]: behavior, [token.uuid]: token };

test("each client plays the animation with its own database", async () => {
  // QA: with both JB2A modules enabled the GM picked Patreon-only keys and Free-database clients
  // got "Invalid Asset" and no animation.
  const free = new Set(["jb2a.impact.ground_crack.orange.01"]);
  const log = [];
  const play = createLocalPlayer({
    exists: key => free.has(key),
    sequence: () => fakeSequence(log),
    resolve: async uuid => documents[uuid] ?? null
  });
  assert.equal(await play({ behavior: behavior.uuid, targets: [token.uuid], presetId: "srd.spiked-pit" }), true);
  assert.ok(log.some(entry => entry[1] === "file" && entry[2] === "jb2a.impact.ground_crack.orange.01"), "a key this client has");
  assert.ok(!log.some(entry => entry[2] === "jb2a.spike_trap.05x05ft.top.base.normal.01"), "not a Patreon-only key");
  assert.deepEqual(log.at(-1), ["play", { local: true }], "played on this client only");
  assert.deepEqual(log[0], ["scene", "scene-trap"]);
});

test("a client with nothing resolvable plays nothing and does not throw", async () => {
  const log = [];
  const play = createLocalPlayer({ exists: () => false, sequence: () => fakeSequence(log), resolve: async uuid => documents[uuid] ?? null });
  assert.equal(await play({ behavior: behavior.uuid, targets: [token.uuid], presetId: "srd.spiked-pit" }), false);
  assert.equal(await play({ behavior: "missing", targets: [], presetId: "srd.spiked-pit" }), false);
  assert.equal(await play({ behavior: behavior.uuid, targets: [], presetId: "unknown.preset" }), false);
  assert.equal(log.some(entry => entry[0] === "play"), false, "nothing is played");
});

test("the GM broadcasts the firing instead of playing one shared sequence", async () => {
  const sent = [];
  const provider = createCuratedProvider({
    isActive: () => true,
    exists: () => true,
    sequence: () => assert.fail("no shared sequence is built"),
    broadcast: message => sent.push(message)
  });
  assert.equal(await provider.play({ behavior, trap: behavior.system, targets: [token] }), true);
  assert.deepEqual(sent, [{ type: FX_MESSAGE, behavior: behavior.uuid, targets: [token.uuid], presetId: "srd.spiked-pit" }]);
  // A trap with no curated animation is left to the core's provider.
  assert.equal(await provider.play({ behavior, trap: { presetId: "unknown.preset" }, targets: [] }), false);
  assert.equal(sent.length, 1);
  assert.ok(CURATED["srd.spiked-pit"], "the curated steps still drive the local playback");
});
