import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";
import { findAreaTargets } from "../src/controller/area-targets.mjs";
import { createDoorTriggers } from "../src/controller/door-triggers.mjs";
import { isEffectShape, pointInShape, sceneShapeFromPreset, shapeOutline } from "../src/core/geometry.mjs";
import { validatePreset } from "../src/core/preset-schema.mjs";
import { createPresetRegistry } from "../src/core/presets.mjs";
import { parseDuration, resolveTrapEffect } from "../src/core/resolve.mjs";
import { scalePreset } from "../src/core/scaling.mjs";
import { presetBehaviorData, trapRegionData } from "../src/region/placement.mjs";

const read = file => JSON.parse(readFileSync(new URL(`../presets/${file}`, import.meta.url)));
const files = read("index.json");
const presets = Object.fromEntries(files.map(file => { const p = read(file); return [p.id, p]; }));
const { TrapRegionBehaviorType } = await import("../src/region/trap-behavior.mjs");
const schema = TrapRegionBehaviorType.defineSchema();

test("the free core ships nine valid starter presets, seven from the SRD", () => {
  assert.equal(files.length, 9);
  for ( const [id, preset] of Object.entries(presets) ) assert.deepEqual(validatePreset(preset), [], id);
  assert.equal(Object.values(presets).filter(preset => preset.source === "SRD 5.2.1").length, 7);
  assert.ok(!presets["srd.rolling-stone"], "Rolling Stone is premium");
  const registry = createPresetRegistry();
  registry.registerPresets("Trapwright", Object.values(presets));
  assert.equal(registry.list().length, 9);
});

test("every preset scales to valid behavior data at every level", () => {
  const keys = new Set(Object.keys(schema));
  for ( const preset of Object.values(presets) ) {
    for ( let level = 1; level <= 20; level++ ) {
      const system = presetBehaviorData(preset, level, { origin: { x: 100, y: 100 }, pixelsPerFoot: 20 });
      for ( const key of Object.keys(system) ) assert.ok(keys.has(key), `${preset.id} writes unknown field ${key}`);
      for ( const part of system.damage ?? [] ) assert.match(part.formula, /^\d+d\d+$/, preset.id);
      if ( system.effectArea.mode === "shape" ) assert.ok(isEffectShape(system.effectArea.shape), preset.id);
    }
  }
});

test("SRD numbers follow the SRD 5.2.1 tables", () => {
  const at = (id, level) => scalePreset(presets[id], level);
  assert.deepEqual(at("srd.collapsing-roof", 12).damage, [{ formula: "10d10", type: "bludgeoning" }]);
  assert.equal(at("srd.collapsing-roof", 17).save.dc, 19);
  assert.equal(at("srd.falling-net", 7).save.dc, 12);
  assert.equal(at("srd.fire-casting-statue", 11).effectArea.shape.radius, 60);
  assert.equal(at("srd.fire-casting-statue", 11).effectArea.shape.angle, 53.13);
  assert.deepEqual(at("srd.hidden-pit", 20).damage, [{ formula: "12d6", type: "bludgeoning" }]);
  assert.deepEqual(at("srd.poisoned-darts", 5).damage, [{ formula: "2d6", type: "poison", perUnit: "1d3" }]);
  assert.equal(presets["srd.poisoned-darts"].reset.maxFires, 3);
  assert.equal(at("srd.poisoned-needle", 16).save.dc, 15);
  assert.deepEqual(at("srd.spiked-pit", 9).damage.map(part => part.formula), ["3d6", "3d8"]);
  assert.equal(presets["srd.hidden-pit"].detect.action, "study");
});

test("placement converts a preset cone from feet to scene pixels and marks reveal-on-trigger", () => {
  const data = trapRegionData(presets["srd.fire-casting-statue"], { x: 1000, y: 500, level: 5, gridSize: 100, gridDistance: 5 });
  const shape = data.behaviors[0].system.effectArea.shape;
  assert.deepEqual({ x: shape.x, y: shape.y, radius: shape.radius }, { x: 900, y: 600, radius: 600 });
  assert.equal(trapRegionData(presets["srd.hidden-pit"], { gridSize: 100 }).behaviors[0].system.revealOnTrigger, true);
  assert.equal(sceneShapeFromPreset({ type: "circle", x: 5, y: 0, radius: 10 }, { x: 0, y: 0 }, 2).radius, 20);
});

test("shapes contain the right points", () => {
  const cone = { type: "cone", x: 0, y: 0, radius: 100, angle: 60, rotation: 90 };
  assert.ok(pointInShape(cone, { x: 0, y: 90 }));
  assert.ok(pointInShape(cone, { x: 40, y: 80 }));
  assert.ok(!pointInShape(cone, { x: 90, y: 10 }));
  assert.ok(!pointInShape(cone, { x: 0, y: 101 }));
  assert.ok(pointInShape({ ...cone, rotation: 180 }, { x: -50, y: 1 }), "wraps around ±180°");
  assert.ok(pointInShape({ type: "circle", x: 0, y: 0, radius: 10 }, { x: 6, y: 8 }));
  const rect = { type: "rectangle", x: 0, y: 0, width: 100, height: 20, rotation: 90 };
  assert.ok(pointInShape(rect, { x: -10, y: 50 }));
  assert.ok(!pointInShape(rect, { x: 50, y: 10 }));
  assert.equal(shapeOutline({ type: "rectangle", x: 0, y: 0, width: 1, height: 1 }).length, 8);
  assert.ok(!isEffectShape({ type: "cone", x: 0, y: 0, radius: 5, angle: 0 }));
});

function sceneWith(tokens) {
  const scene = { tokens: { contents: tokens }, grid: { size: 100 } };
  for ( const token of tokens ) token.parent = scene;
  return scene;
}
const token = (name, x, y, inside = false) => ({
  name, actor: { name }, level: "ground",
  getCenterPoint: () => ({ x, y }), testInsideRegion: () => inside
});

test("area traps find everyone inside the trap or its effect shape", () => {
  const mover = token("mover", 0, 0);
  const inside = token("inside", 50, 50, true);
  const far = token("far", 900, 900);
  const scene = sceneWith([mover, inside, far, { ...token("no actor", 50, 50, true), actor: null }]);
  const region = { parent: scene, includedInLevel: level => level === "ground" };
  const trigger = { region, system: { effectArea: { mode: "trigger" } } };
  assert.deepEqual(findAreaTargets(trigger, mover).map(t => t.name), ["mover", "inside"]);
  const cone = { region, system: { effectArea: { mode: "shape",
    shape: { type: "cone", x: 0, y: 0, radius: 200, angle: 90, rotation: 45 } } } };
  assert.deepEqual(findAreaTargets(cone, mover).map(t => t.name), ["mover", "inside"]);
  const approaching = token("approaching", -150, 50);
  const plate = { ...cone, region: { ...region, bounds: { x: 0, y: 0, width: 100, height: 100 } } };
  sceneWith([approaching, inside]);
  plate.region.parent = approaching.parent;
  assert.deepEqual(findAreaTargets(plate, approaching).map(t => t.name), ["approaching", "inside"],
    "a mover paused at the edge is caught");
  // The statue's cone points away from where the mover stepped on: the mover is still caught.
  const behind = token("behind", -500, -500);
  sceneWith([behind, inside]);
  const statue = { region: { ...region, parent: behind.parent }, system: { effectArea: { mode: "shape",
    shape: { type: "cone", x: 0, y: 0, radius: 200, angle: 53, rotation: 0 } } } };
  assert.deepEqual(findAreaTargets(statue, behind).map(t => t.name), ["behind"], "the creature on the plate is always caught");
  far.level = "upper";
  cone.system.effectArea.shape.radius = 5000;
  assert.ok(!findAreaTargets(cone, mover).includes(far), "other levels are excluded");
  assert.equal(findAreaTargets({ region, system: { effectArea: { mode: "shape", shape: null } } }, mover), undefined);
});

test("opening a door inside an interact trap fires it for the player's token", async () => {
  const fired = [];
  const behavior = { type: "trapwright.trap", disabled: false, system: { trigger: { kind: "interact" } } };
  const hero = token("hero", 0, 0);
  const scene = sceneWith([hero]);
  scene.regions = [{ behaviors: [behavior], polygonTree: { testPoint: point => point.x === 50 } }];
  const results = [];
  const onWallUpdate = createDoorTriggers({
    isActiveGM: () => true, openState: 1,
    getUser: id => ({ player: { isGM: false }, gm: { isGM: true } })[id],
    controller: { trigger: async request => { fired.push(request); return { accepted: true, results: ["ok"] }; } },
    onResult: async (...args) => results.push(args),
    findToken: () => hero
  });
  const wall = { door: 1, parent: scene, c: [0, 0, 100, 0] };
  await onWallUpdate(wall, { ds: 0 }, "player");
  await onWallUpdate(wall, { ds: 1 }, "gm");
  assert.equal(fired.length, 0, "closing doors and GM door use are ignored");
  await onWallUpdate(wall, { ds: 1 }, "player");
  assert.equal(fired.length, 1);
  assert.equal(fired[0].token, hero);
  assert.deepEqual(fired[0].event, { type: "trigger", kind: "interact" });
  assert.deepEqual(results, [[behavior, ["ok"]]]);
  await onWallUpdate({ ...wall, c: [200, 0, 300, 0] }, { ds: 1 }, "player");
  assert.equal(fired.length, 1, "doors outside the trap are ignored");
});

test("condition durations parse into ActiveEffect durations", () => {
  assert.deepEqual(parseDuration("1 hour"), { value: 1, units: "hours" });
  assert.deepEqual(parseDuration("10 minutes"), { value: 10, units: "minutes" });
  assert.deepEqual(parseDuration("2 rounds"), { value: 2, units: "rounds" });
  assert.equal(parseDuration(""), null);
  assert.equal(parseDuration("until dawn"), null);
});

test("poisoned darts roll one damage formula per dart and a save negates them", async () => {
  const trap = scalePreset(presets["srd.poisoned-darts"], 1);
  const rolls = [];
  const roll = async formula => { rolls.push(formula); return formula === "1d3" ? 3 : 4; };
  const hit = await resolveTrapEffect(trap, { saveTotal: 5, roll });
  assert.deepEqual(hit.parts, [{ value: 12, type: "poison" }]);
  assert.deepEqual(rolls, ["1d3", "1d6", "1d6", "1d6"]);
  const saved = await resolveTrapEffect(trap, { saveTotal: 13, roll });
  assert.equal(saved.multiplier, 0);
});

test("index.json lists every preset file on disk", async () => {
  const { readdirSync } = await import("node:fs");
  const dir = new URL("../presets/", import.meta.url);
  const onDisk = readdirSync(dir, { recursive: true }).map(file => file.split("\\").join("/")).filter(file => file.endsWith(".json") && file !== "index.json");
  assert.deepEqual([...onDisk].sort(), [...files].sort());
});

test("a pit reveals itself to everyone after it fires, and area traps use the area finder", async () => {
  const { createTrapController } = await import("../src/controller/trap-controller.mjs");
  const trap = { ...presetBehaviorData(presets["srd.collapsing-roof"], 1), state: "hidden", fires: 0,
    revealedTo: [], revealedAll: false, lastFiredTurn: "" };
  const writes = [];
  const revealed = [];
  const behavior = {
    uuid: "b", region: {},
    system: { get state() { return trap.state; }, toObject: () => structuredClone(trap) },
    async update(changes) {
      writes.push(changes);
      for ( const [key, value] of Object.entries(changes) ) trap[key.slice(7)] = value;
    }
  };
  const a = { uuid: "a", actor: {} };
  const b = { uuid: "b", actor: {} };
  const damaged = [];
  const controller = createTrapController({
    isActiveGM: () => true,
    adapter: { rollFormula: async () => 10, applyDamage: async (actor, parts, o) => damaged.push([actor, o.multiplier]),
      applyCondition: async () => {} },
    requestSave: async actor => actor === a.actor ? 20 : 1,
    revealRegion: async (_behavior, next) => revealed.push(next.revealedAll),
    findAreaTargets: () => [a, b]
  });
  const outcome = await controller.trigger({ behavior, token: a, event: { type: "trigger", kind: "enter" } });
  assert.equal(outcome.accepted, true);
  assert.deepEqual(damaged, [[a.actor, 0.5], [b.actor, 1]]);
  assert.deepEqual(revealed, [true]);
  assert.deepEqual(writes.at(-1), { "system.state": "spent", "system.revealedAll": true });
});
