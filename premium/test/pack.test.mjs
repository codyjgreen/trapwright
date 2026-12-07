import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";
import { validatePreset } from "../../src/core/preset-schema.mjs";
import { scalePreset } from "../../src/core/scaling.mjs";
import { createPresetRegistry } from "../../src/core/presets.mjs";
import { buildSequence, CURATED } from "../src/fx-curated.mjs";
import { CONSTELLATIONS, constellationLayout, plateRegions } from "../src/constellation.mjs";
import { generateTraps, seededRandom } from "../src/generator.mjs";

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const files = read("../packs/sun-king/index.json");
const pack = files.map(file => read(`../packs/sun-king/${file}`));
const lang = read("../lang/en.json");
// Database keys in JB2A Free 0.9.4, dumped from Sequencer on the test server.
const freeKeys = new Set(readFileSync(new URL("./fixtures/jb2a-free-keys.txt", import.meta.url), "utf8")
  .split("\n").map(key => key.trim()).filter(Boolean).map(key => `jb2a.${key}`));

test("Tomb of the Sun King has 8 valid, uniquely named traps that register beside the starter set", () => {
  assert.equal(pack.length, 8);
  for ( const preset of pack ) {
    assert.deepEqual(validatePreset(preset), [], preset.id);
    assert.match(preset.id, /^sun-king\.[a-z-]+$/);
    assert.equal(preset.source, "Tomb of the Sun King");
    assert.ok(preset.text.length > 40 && preset.icon.startsWith("fa-"), preset.id);
    assert.ok(!/wizards|dungeon master's guide/i.test(JSON.stringify(preset)), "no third-party product names");
  }
  assert.deepEqual(files.map(file => `sun-king.${file.replace(".json", "")}`), pack.map(preset => preset.id));
  const registry = createPresetRegistry();
  registry.registerPresets("Trapwright", [read("../../presets/srd/hidden-pit.json")]);
  registry.registerPresets("Tomb of the Sun King", pack);
  assert.equal(registry.list().filter(preset => preset.pack === "Tomb of the Sun King").length, 8);
});

test("pack traps scale with party level like the SRD tables", () => {
  const sand = pack.find(preset => preset.id === "sun-king.sand-flood");
  const at = level => scalePreset(sand, level);
  assert.deepEqual([1, 7, 13, 19].map(level => at(level).damage[0].formula), ["2d10", "4d10", "10d10", "18d10"]);
  assert.deepEqual([1, 7, 13, 19].map(level => at(level).save.dc), [13, 15, 17, 19]);
  const stairs = pack.find(preset => preset.id === "sun-king.collapsing-stairs");
  assert.deepEqual([1, 7, 13, 19].map(level => scalePreset(stairs, level).save.dc), [10, 12, 14, 16]);
  // Circle areas sit on the middle of a one-square trap.
  for ( const id of ["sun-king.scarab-urn", "sun-king.mummy-dust"] ) {
    const { shape } = pack.find(preset => preset.id === id).effectArea;
    assert.deepEqual([shape.type, shape.x, shape.y], ["circle", 2.5, 2.5]);
  }
});

test("every pack trap has a curated effect that resolves with JB2A Free", () => {
  for ( const preset of pack ) {
    const steps = CURATED[preset.id];
    assert.ok(steps?.length, preset.id);
    // The last key of each visual step is the JB2A Free fallback.
    for ( const step of steps.filter(step => step.keys) ) assert.ok(freeKeys.has(step.keys.at(-1)), `${preset.id}: ${step.keys.at(-1)}`);
  }
  const log = [];
  const seq = { effect() { const e = new Proxy({}, { get: (_, name) => (...args) => { log.push([name, ...args]); return e; } }); return e; },
    canvasPan() { return { shake: () => log.push(["shake"]) }; } };
  const behavior = { region: { bounds: { center: { x: 50, y: 50 }, width: 100, height: 100 } } };
  const trap = { presetId: "sun-king.mummy-dust", effectArea: { shape: { type: "circle", x: 150, y: 150, radius: 300 } } };
  assert.equal(buildSequence(seq, CURATED[trap.presetId], { behavior, trap, targets: [{ object: "T" }], exists: () => true }), 2);
  assert.ok(log.some(entry => entry[0] === "atLocation" && entry[1].x === 150));
  assert.ok(log.some(entry => entry[0] === "size" && entry[1].width === 600));
});

test("the generator can fill a room from the Sun King pack only", () => {
  const presets = pack.map(preset => ({ ...preset, pack: "Tomb of the Sun King" }));
  const layout = generateTraps(presets, { level: 5, packs: ["Tomb of the Sun King"], count: 3, area: { x: 0, y: 0, w: 12, h: 12 }, random: seededRandom(4) });
  assert.equal(layout.length, 3);
  assert.ok(layout.every(entry => entry.preset.id.startsWith("sun-king.")));
});

test("constellation tiles lay out in order without overlapping and link the trap once", () => {
  for ( const count of Object.keys(CONSTELLATIONS).map(Number) ) {
    const plates = constellationLayout(count, { x: 2, y: 3, w: 6, h: 5 });
    assert.equal(plates.length, count);
    assert.deepEqual(plates.map(plate => plate.order), Array.from({ length: count }, (_, i) => i + 1));
    assert.equal(new Set(plates.map(p => `${p.x},${p.y}`)).size, count);
    assert.ok(plates.every(p => p.x >= 2 && p.x < 8 && p.y >= 3 && p.y < 8));
  }
  assert.deepEqual(constellationLayout(5, { x: 0, y: 0, w: 2, h: 6 }), []);
  assert.deepEqual(constellationLayout(9, { x: 0, y: 0, w: 9, h: 9 }), []);
  const regions = plateRegions(constellationLayout(3, { x: 0, y: 0, w: 3, h: 3 }), { gridSize: 100, group: "g", trapUuid: "Trap", levelId: "L" });
  assert.deepEqual(regions.map(r => r.behaviors[0].system.trapUuid), ["Trap", "", ""]);
  assert.deepEqual(regions[0].levels, ["L"]);
  assert.equal(regions[0].shapes[0].x, 50);
  for ( const key of ["Title", "SelectArea", "NoTraps", "Trap", "Stars", "DeleteArea", "Hint", "TooSmall", "Star", "Placed"] ) {
    assert.ok(lang[`TRAPWRIGHT_PREMIUM.Constellation.${key}`], key);
  }
});

test("every curated key resolves in JB2A Patreon and every curated sound in PSFX", async () => {
  const { CURATED_SOUNDS } = await import("../src/fx-curated.mjs");
  // The fixtures are checked in with Windows line endings, so every line is trimmed.
  const lines = file => readFileSync(new URL(`./fixtures/${file}`, import.meta.url), "utf8").split("\n").map(line => line.trim()).filter(Boolean);
  // Sequencer accepts a folder path (it picks a variant), so a key resolves if it or a child is listed.
  const resolves = list => key => list.some(entry => entry === key || entry.startsWith(`${key}.`));
  const patreon = resolves(lines("jb2a-patreon-keys.txt"));
  const psfx = resolves(lines("psfx-keys.txt"));
  for ( const [id, steps] of Object.entries(CURATED) ) {
    for ( const step of steps.filter(step => step.keys) ) {
      assert.ok(patreon(step.keys[0]), `${id}: first choice ${step.keys[0]} exists in JB2A Patreon`);
    }
  }
  for ( const [id, keys] of Object.entries(CURATED_SOUNDS) ) {
    for ( const key of keys ) assert.ok(psfx(key), `${id}: ${key}`);
  }
  assert.ok(Object.keys(CURATED_SOUNDS).length >= 15);
});
