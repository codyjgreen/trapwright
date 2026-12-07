import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";
import { validatePreset } from "../src/core/preset-schema.mjs";
import { trapRegionData } from "../src/region/placement.mjs";
import { EDITOR_SECTIONS } from "../src/ui/editor-sections.mjs";

const starter = JSON.parse(readFileSync(new URL("../presets/original/slick-floor.json", import.meta.url)));
const { TrapRegionBehaviorType } = await import("../src/region/trap-behavior.mjs");
const schema = TrapRegionBehaviorType.defineSchema();

const options = { gridSize: 100, gridDistance: 5, visibility: 1 };

// Foundry's constants, as the rest of the placement tests stub them.
globalThis.CONST = { REGION_VISIBILITY: { GAMEMASTER: 1, OBSERVER: 2, ALWAYS: 3 } };

test("the trap has a visibleAtStart field, off by default", () => {
  assert.equal(schema.visibleAtStart.options.initial, false);
});

test("a preset may ask to start visible, and only with a boolean", () => {
  assert.deepEqual(validatePreset({ ...structuredClone(starter), visibleAtStart: true }), []);
  assert.deepEqual(validatePreset({ ...structuredClone(starter), visibleAtStart: false }), []);
  assert.deepEqual(validatePreset(structuredClone(starter)), [], "the field is optional");
  assert.deepEqual(validatePreset({ ...structuredClone(starter), visibleAtStart: "yes" }), ["visibleAtStart"]);
});

test("a trap placed visible starts revealed to everyone", () => {
  const data = trapRegionData(starter, { ...options, visible: true });
  const { system } = data.behaviors[0];
  assert.equal(system.visibleAtStart, true);
  assert.equal(system.state, "revealed");
  assert.equal(system.revealedAll, true);
  assert.equal(data.visibility, 3, "the Region is visible to everyone, not just the GM");
});

test("a trap placed without the option starts hidden, as before", () => {
  const data = trapRegionData(starter, options);
  const { system } = data.behaviors[0];
  assert.equal(system.visibleAtStart, false);
  assert.equal(system.state, undefined, "the schema default (hidden) applies");
  assert.equal(system.revealedAll, undefined);
  assert.equal(data.visibility, 1);
});

test("a preset that says visibleAtStart places visible without being asked", () => {
  const preset = { ...structuredClone(starter), id: "original.slick-floor", visibleAtStart: true };
  assert.equal(trapRegionData(preset, options).behaviors[0].system.revealedAll, true);
  // An explicit option still wins, so the palette can place such a preset hidden.
  const hidden = trapRegionData(preset, { ...options, visible: false }).behaviors[0].system;
  assert.equal(hidden.visibleAtStart, false);
  assert.equal(hidden.revealedAll, undefined);
});

test("the option is on the editor's Basics tab", () => {
  assert.ok(EDITOR_SECTIONS.basics.includes("visibleAtStart"));
});
test("api.placeTrap's visible option reaches the placed trap", async () => {
  const { placeTrap } = await import("../src/region/placement.mjs");
  const writes = [];
  const scene = { grid: { size: 100, distance: 5 }, async createEmbeddedDocuments(...data) { writes.push(data); return [{ id: "region" }]; } };
  await placeTrap(scene, starter, { x: 0, y: 0, w: 2, level: 1, visible: true });
  const [data] = writes[0][1];
  assert.equal(data.behaviors[0].system.revealedAll, true);
  assert.equal(data.visibility, 3);
  // Without the option the same call places a hidden trap.
  await placeTrap(scene, starter, { x: 0, y: 0, w: 2, level: 1 });
  assert.equal(writes[1][1][0].behaviors[0].system.visibleAtStart, false);
});

