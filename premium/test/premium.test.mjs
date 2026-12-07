import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";
import { dueSteps, MAX_CHAIN_DEPTH, normalizeLinks, planChain } from "../src/chains.mjs";
import { buildSequence, createCuratedProvider, CURATED, playLocalShake, playLocalSound } from "../src/fx-curated.mjs";
import { candidates, generateTraps, seededRandom } from "../src/generator.mjs";
import { areaFromBounds } from "../src/generator-ui.mjs";
import { stepPuzzle } from "../src/puzzle-logic.mjs";
import { createTouchDeckActions, installTouchDeckActions } from "../src/touch-deck.mjs";

const { createPlateHandler, PUZZLE_TYPE, PuzzlePlateBehaviorType, relockPuzzles } = await import("../src/puzzle.mjs");
const manifest = JSON.parse(readFileSync(new URL("../module.json", import.meta.url)));
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url)));
const corePresets = JSON.parse(readFileSync(new URL("../../presets/index.json", import.meta.url)))
  .map(file => ({ ...JSON.parse(readFileSync(new URL(`../../presets/${file}`, import.meta.url))), pack: "Trapwright" }));

test("the manifest requires the free core and declares the puzzle behavior", () => {
  assert.equal(manifest.id, "trapwright-premium");
  assert.deepEqual(manifest.relationships.requires.map(r => r.id), ["trapwright"]);
  assert.deepEqual(manifest.documentTypes.RegionBehavior, { puzzle: {} });
  assert.equal(PUZZLE_TYPE, "trapwright-premium.puzzle");
  assert.equal(lang[`TYPES.RegionBehavior.${PUZZLE_TYPE}`], "Puzzle plate");
  const fields = Object.keys(PuzzlePlateBehaviorType.defineSchema());
  for ( const field of fields ) {
    const key = lang["TRAPWRIGHT_PREMIUM.Puzzle"].FIELDS[field].label;
    assert.equal(typeof lang[key], "string", field);
  }
});

test("chains plan immediate and delayed steps and stop loops and runaway depth", () => {
  assert.deepEqual(normalizeLinks({ 0: { uuid: "B", delay: "2" }, 1: { uuid: "", delay: 0 }, 2: { uuid: "C", delay: "x" } }),
    [{ uuid: "B", delay: 2 }, { uuid: "C", delay: 0 }]);
  const links = [{ uuid: "B", delay: 0 }, { uuid: "C", delay: 2 }, { uuid: "A", delay: 0 }];
  const inCombat = planChain(links, { combat: { id: "c", round: 3 }, path: ["A"] });
  assert.deepEqual(inCombat.now.map(step => step.uuid), ["B"], "A is already in the chain");
  assert.deepEqual(inCombat.later, [{ uuid: "C", delay: 2, combatId: "c", round: 5, path: ["A"] }]);
  assert.deepEqual(planChain(links, { combat: null, path: ["A"] }).now.map(step => step.uuid), ["B", "C"],
    "outside combat delays fire immediately");
  const deep = Array.from({ length: MAX_CHAIN_DEPTH }, (_, i) => `T${i}`);
  assert.deepEqual(planChain(links, { combat: null, path: deep }), { now: [], later: [] });
  const pending = [{ uuid: "C", combatId: "c", round: 5 }, { uuid: "D", combatId: "c", round: 7 }, { uuid: "E", combatId: "old", round: 9 }];
  const { due, waiting } = dueSteps(pending, { combatId: "c", round: 5 });
  assert.deepEqual(due.map(step => step.uuid), ["C", "E"]);
  assert.deepEqual(waiting.map(step => step.uuid), ["D"]);
});

test("puzzle plates advance in order, solve, and reset on a wrong plate", () => {
  let state = {};
  for ( const [order, outcome] of [[1, "advanced"], [1, "ignored"], [3, "wrong"], [1, "advanced"], [2, "advanced"], [3, "solved"], [1, "ignored"]] ) {
    const next = stepPuzzle(state, { order, total: 3 });
    assert.equal(next.outcome, outcome, `plate ${order}`);
    state = next;
  }
  assert.equal(state.solved, true);
});

test("the plate handler disarms the linked trap when solved and fires it on a wrong plate", async () => {
  const flags = {};
  const calls = [];
  const scene = {
    regions: { contents: [] },
    getFlag: (_scope, key) => flags[key],
    setFlag: async (_scope, key, value) => { flags[key] = value; }
  };
  const plate = order => ({ type: PUZZLE_TYPE, disabled: false, parent: { parent: scene },
    system: { group: "stars", order, trapUuid: order === 1 ? "Trap.X" : "" } });
  const plates = [plate(1), plate(2)];
  scene.regions.contents = plates.map(p => ({ behaviors: { contents: [p] } }));
  const handle = createPlateHandler({ isActiveGM: () => true, notify: async outcome => calls.push(["notify", outcome]),
    api: { setState: async (uuid, action) => calls.push(["setState", uuid, action]),
      trigger: async (uuid, { token }) => calls.push(["trigger", uuid, token.name]) } });
  const token = { name: "Hero", actor: {} };
  assert.equal(await handle(plates[1], token), "wrong");
  assert.equal(await handle(plates[0], token), "advanced");
  assert.equal(await handle(plates[1], token), "solved");
  assert.deepEqual(calls, [["trigger", "Trap.X", "Hero"], ["notify", "wrong"], ["notify", "advanced"],
    ["setState", "Trap.X", "disarm"], ["notify", "solved"]]);
  assert.deepEqual(flags["puzzles.stars"], { progress: 2, solved: true });
  assert.equal(await createPlateHandler({ isActiveGM: () => false, api: {} })(plates[0], token), undefined);
});

test("plates stepped in the same instant are applied one after another", async () => {
  const flags = {};
  const scene = {
    uuid: "Scene.s",
    regions: { contents: [] },
    getFlag: (_scope, key) => flags[key],
    // Slow writes widen the window where two handlers could read the same old progress.
    setFlag: async (_scope, key, value) => { await new Promise(resolve => setTimeout(resolve, 5)); flags[key] = value; }
  };
  const plate = order => ({ type: PUZZLE_TYPE, disabled: false, parent: { parent: scene }, system: { group: "g", order, trapUuid: "" } });
  const plates = [plate(1), plate(2)];
  scene.regions.contents = plates.map(p => ({ behaviors: { contents: [p] } }));
  const handle = createPlateHandler({ isActiveGM: () => true, api: {} });
  const outcomes = await Promise.all([handle(plates[0], { actor: {} }), handle(plates[1], { actor: {} })]);
  assert.deepEqual(outcomes, ["advanced", "solved"]);
  assert.deepEqual(flags["puzzles.g"], { progress: 2, solved: true });
});

test("the generator picks level-appropriate, varied, non-overlapping traps reproducibly", () => {
  assert.ok(candidates(corePresets, { level: 3, severity: "deadly" }).every(({ preset }) =>
    preset.severity.deadly), "severity filter");
  const area = { x: 10, y: 10, w: 8, h: 6 };
  const a = generateTraps(corePresets, { level: 5, count: 3, area, random: seededRandom(42) });
  const b = generateTraps(corePresets, { level: 5, count: 3, area, random: seededRandom(42) });
  assert.deepEqual(a.map(t => [t.preset.id, t.x, t.y]), b.map(t => [t.preset.id, t.x, t.y]));
  assert.equal(new Set(a.map(t => t.preset.id)).size, a.length, "no repeats");
  for ( const t of a ) {
    assert.ok(t.x >= area.x && t.y >= area.y && t.x + t.w <= area.x + area.w && t.y + t.h <= area.y + area.h);
  }
  for ( let i = 0; i < a.length; i++ ) for ( let j = i + 1; j < a.length; j++ ) {
    const [p, q] = [a[i], a[j]];
    assert.ok(!(p.x < q.x + q.w + 1 && q.x < p.x + p.w + 1 && p.y < q.y + q.h + 1 && q.y < p.y + p.h + 1), "gap kept");
  }
  assert.deepEqual(generateTraps(corePresets, { level: 5, count: 3, area, packs: ["Missing"] }), []);
  assert.deepEqual(areaFromBounds({ x: 150, y: 200, width: 600, height: 420 }, 100), { x: 2, y: 2, w: 5, h: 4 });
});

function fakeSequence(log) {
  const chain = name => new Proxy({}, { get: (_t, method) => (...args) => { log.push([name, method, ...args]); return chain(name); } });
  return {
    scene: id => { log.push(["scene", id]); return fakeSequence(log); },
    effect: () => { log.push(["effect"]); return chain("effect"); },
    canvasPan: () => chain("pan"),
    play: async () => log.push(["play"])
  };
}

test("curated effects prefer Patreon keys, fall back to Free, and skip shake for reduced motion", async () => {
  for ( const [id, steps] of Object.entries(CURATED) ) {
    assert.ok(corePresets.some(preset => preset.id === id) || id.startsWith("sun-king."), `${id} is a known preset`);
    for ( const step of steps ) assert.ok(step.shake || step.keys.every(key => key.startsWith("jb2a.")), id);
  }
  const behavior = { region: { bounds: { center: { x: 50, y: 50 }, width: 200, height: 100 } } };
  const targets = [{ object: "T1" }, { object: "T2" }];
  const trap = { presetId: "srd.collapsing-roof" };
  const log = [];
  const free = new Set(["jb2a.falling_rocks.top.1x1.grey", "jb2a.ground_cracks.orange.01"]);
  assert.equal(buildSequence(fakeSequence(log), CURATED[trap.presetId], { behavior, trap, targets, exists: k => free.has(k), reducedMotion: false }), 2);
  assert.ok(log.some(entry => entry[1] === "file" && entry[2] === "jb2a.falling_rocks.top.1x1.grey"));
  assert.ok(!log.some(entry => entry[1] === "shake"), "shake is never broadcast with the shared sequence");
  const calm = [];
  buildSequence(fakeSequence(calm), CURATED[trap.presetId], { behavior, trap, targets, exists: () => true, reducedMotion: true });
  assert.ok(calm.some(entry => entry[2] === "jb2a.falling_rocks.top.2x1.grey"), "Patreon-first key when present");
  // Each client shakes locally unless it prefers reduced motion or nothing can play.
  const shakes = [];
  const localSeq = () => ({ canvasPan: () => ({ shake: options => ({ play: opts => shakes.push([options, opts]) }) }) });
  assert.equal(playLocalShake("srd.collapsing-roof", { exists: k => free.has(k), sequence: localSeq, reducedMotion: false }), true);
  assert.deepEqual(shakes[0], [{ duration: 800, strength: 12, rotation: false }, { local: true }]);
  assert.equal(playLocalShake("srd.collapsing-roof", { exists: () => true, sequence: localSeq, reducedMotion: true }), false);
  assert.equal(playLocalShake("srd.collapsing-roof", { exists: () => false, sequence: localSeq, reducedMotion: false }), false);
  assert.equal(playLocalShake("srd.falling-net", { exists: () => true, sequence: localSeq, reducedMotion: false }), false, "no shake step");
  assert.equal(shakes.length, 1);
  const provider = createCuratedProvider({ isActive: () => true, exists: () => false, sequence: () => fakeSequence([]) });
  assert.equal(provider.priority > 0, true, "runs before the core's starter provider");
  assert.equal(await provider.play({ behavior, trap, targets }), false, "nothing resolvable → decline");
});

test("a curated animation is played on the trap's scene, not the scene the GM is viewing", async () => {
  // QA: with the GM on another scene, players at the trap saw only the sound.
  const log = [];
  const behavior = { region: { parent: { id: "scene-trap" }, bounds: { center: { x: 50, y: 50 }, width: 200, height: 100 } } };
  const provider = createCuratedProvider({ isActive: () => true, exists: () => true, sequence: () => fakeSequence(log) });
  assert.equal(await provider.play({ behavior, trap: { presetId: "srd.collapsing-roof" }, targets: [{ object: "T1" }] }), true);
  assert.deepEqual(log[0], ["scene", "scene-trap"]);
});

test("Touch Deck actions list, change and trigger traps without overwriting Touch Deck's own actions", async () => {
  const calls = [];
  const behavior = { uuid: "B", name: "Pit", region: { name: "Hall" },
    system: { state: "hidden", level: 3, fires: 0, presetId: "srd.hidden-pit" } };
  const api = {
    listTraps: () => [behavior],
    setState: async (...args) => { calls.push(args); return true; },
    trigger: async (...args) => { calls.push(args); return { accepted: true }; }
  };
  const actions = createTouchDeckActions(api, { scene: () => ({}) });
  assert.deepEqual(await actions["trapwright.list"](), { traps: [{ uuid: "B", name: "Pit", region: "Hall",
    state: "hidden", level: 3, fires: 0, presetId: "srd.hidden-pit" }] });
  assert.deepEqual(await actions["trapwright.setState"]({ uuid: "B", state: "reveal" }), { changed: true });
  assert.deepEqual(await actions["trapwright.trigger"]({ uuid: "B", tokenId: "t" }), { accepted: true });
  await assert.rejects(actions["trapwright.setState"]({ uuid: "B" }), /Missing state/);
  const deck = { actions: { "trapwright.list": "theirs" } };
  assert.equal(installTouchDeckActions(deck, actions), true);
  assert.equal(deck.actions["trapwright.list"], "theirs");
  assert.equal(typeof deck.actions["trapwright.trigger"], "function");
  assert.equal(installTouchDeckActions({ actions: Object.freeze({}) }, actions), false);
});

test("curated sounds play locally from the first available key, otherwise the built-in sound stays", () => {
  const played = [];
  const seq = () => ({ sound: () => { const s = { file: k => { played.push(k); return s; }, volume: () => s, play: o => played.push(o) }; return s; } });
  const sounds = { "srd.hidden-pit": ["psfx.patreon-only", "psfx.free"] };
  assert.equal(playLocalSound("srd.hidden-pit", { exists: k => k === "psfx.free", sequence: seq, sounds }), true);
  assert.deepEqual(played, ["psfx.free", { local: true }]);
  assert.equal(playLocalSound("srd.hidden-pit", { exists: () => false, sequence: seq, sounds }), false);
  assert.equal(playLocalSound("srd.spiked-pit", { exists: () => true, sequence: seq, sounds }), false);
});

test("re-arming a trap relocks its solved puzzle but keeps progress when the trap is only spotted", async () => {
  const flags = { "puzzles.stars": { progress: 2, solved: true }, "puzzles.moon": { progress: 1, solved: false } };
  const scene = {
    getFlag: (_m, key) => flags[key],
    unsetFlag: async (_m, key) => { delete flags[key]; },
    regions: { contents: [] }
  };
  const trap = { uuid: "Trap", parent: { parent: scene } };
  const plate = (group, trapUuid) => ({ type: PUZZLE_TYPE, system: { group, trapUuid } });
  scene.regions.contents.push({ behaviors: { contents: [plate("stars", "Trap"), plate("moon", "Trap"), plate("sun", "Other")] } });
  assert.deepEqual(await relockPuzzles(trap, "spent"), []);
  assert.deepEqual(await relockPuzzles(trap, "revealed"), ["stars"]);
  assert.equal(flags["puzzles.stars"], undefined);
  assert.deepEqual(flags["puzzles.moon"], { progress: 1, solved: false }, "unsolved progress survives");
});
