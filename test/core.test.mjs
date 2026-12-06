import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { validatePreset } from "../src/core/preset-schema.mjs";
import { resolveTrapEffect } from "../src/core/resolve.mjs";
import { scalePreset } from "../src/core/scaling.mjs";
import { transitionTrap } from "../src/core/state-machine.mjs";

const starter = {
  id: "test.example",
  name: "Test trap",
  source: "Trapwright test",
  severity: { nuisance: [1, 20] },
  trigger: { kind: "enter", who: "first", firstPerTurn: true },
  effectArea: { mode: "triggerer" },
  defaultSize: { w: 2, h: 2 },
  detect: { action: "study", skill: "inv", dc: 15, passive: true, range: 10 },
  disarm: { kind: "check", dc: 15, failBy: 5, failTriggers: true },
  reset: { kind: "nextTurn", maxFires: 2 },
  save: { ability: "dex", dc: 12, onSuccess: "half" },
  damage: [{ formula: "1d6", type: "piercing", perUnit: "1d3" }],
  conditions: [{ statusId: "restrained", onFail: true }],
  scaling: [{ levels: [5, 10], save: { dc: 15 }, damage: [{ formula: "2d6", type: "piercing" }] }]
};

function makeTrap() {
  return { ...structuredClone(starter), state: "hidden", revealedTo: [], revealedAll: false, fires: 0 };
}

test("passive detection and Study preserve per-user reveals", () => {
  const trap = makeTrap();
  const check = { type: "passiveCheck", distance: 10, total: 15, userId: "a" };
  assert.equal(transitionTrap(trap, { ...check, distance: 11 }), trap);
  const noticed = transitionTrap(trap, check);
  assert.equal(noticed.state, "revealed");
  assert.deepEqual(noticed.revealedTo, ["a"]);
  const search = { type: "search", action: "search", total: 20, userId: "b" };
  assert.equal(transitionTrap(noticed, search), noticed);
  const studied = transitionTrap(noticed, { ...search, action: "study" });
  assert.deepEqual(studied.revealedTo, ["a", "b"]);
  assert.deepEqual(trap.revealedTo, []);
});

test("failed disarm fires only at the threshold and counts the shot", () => {
  const trap = { ...makeTrap(), state: "revealed" };
  const disarm = { type: "disarm" };
  assert.equal(transitionTrap(trap, { ...disarm, total: 11 }), trap);
  const fired = transitionTrap(trap, { ...disarm, total: 10 });
  assert.equal(fired.state, "triggered");
  assert.equal(fired.fires, 1);
  assert.equal(transitionTrap(trap, { ...disarm, total: 15 }).state, "disarmed");

  const wedge = { ...trap, disarm: { kind: "item" } };
  assert.equal(transitionTrap(wedge, disarm), wedge);
  assert.equal(transitionTrap(wedge, { ...disarm, confirmed: true }).state, "disarmed");
});

test("triggers respect event kind, first creature, once per turn, and charge limits", () => {
  const initial = { ...makeTrap(), state: "revealed", revealedTo: ["a"] };
  const trigger = { type: "trigger", kind: "enter", turnKey: "combat:1:0" };
  assert.equal(transitionTrap(initial, { ...trigger, kind: "turnStart" }), initial);
  assert.equal(transitionTrap(initial, { ...trigger, candidateIndex: 1 }), initial);
  assert.equal(transitionTrap(initial, { ...trigger, lastTurnKey: trigger.turnKey }), initial);
  const firing = transitionTrap(initial, trigger);
  assert.equal(transitionTrap(firing, trigger), firing);
  assert.equal(transitionTrap(firing, { type: "next-turn" }), firing);
  const spent = transitionTrap(firing, { type: "resolve-done" });
  assert.equal(transitionTrap(spent, trigger), spent);
  const rearmed = transitionTrap(spent, { type: "next-turn" });
  assert.equal(rearmed.state, "revealed");
  assert.deepEqual(rearmed.revealedTo, ["a"]);
  const lastShot = transitionTrap(rearmed, { type: "gm.trigger" });
  assert.equal(lastShot.fires, 2);
  const exhausted = transitionTrap(lastShot, { type: "resolve-done", revealToAll: true });
  assert.equal(exhausted.revealedAll, true);
  assert.equal(transitionTrap(exhausted, { type: "next-turn" }), exhausted);
  assert.equal(transitionTrap(exhausted, { type: "gm.arm" }), exhausted);
  assert.equal(transitionTrap(exhausted, { type: "gm.reset" }).fires, 0);
});

test("manual and one-shot traps wait for GM intervention; unlimited next-turn traps rearm", () => {
  for ( const kind of ["manual", "never", "nextTurn"] ) {
    const trap = { ...makeTrap(), reset: { kind }, state: "triggered", fires: 12 };
    const spent = transitionTrap(trap, { type: "resolve-done" });
    const nextTurn = transitionTrap(spent, { type: "next-turn" });
    assert.equal(nextTurn.state, kind === "nextTurn" ? "hidden" : "spent");
    assert.equal(transitionTrap(spent, { type: "gm.reset" }).state, "hidden");
  }
});

test("successful saves halve damage and suppress failure-only conditions", async () => {
  const rolled = [];
  const totals = [3, 1, 4, 6];
  const effect = await resolveTrapEffect(starter, {
    saveTotal: 12,
    roll: async formula => {
      rolled.push(formula);
      return totals.shift();
    }
  });
  assert.deepEqual(rolled, ["1d3", "1d6", "1d6", "1d6"]);
  assert.deepEqual(effect, { parts: [{ value: 11, type: "piercing" }], multiplier: 0.5, conditions: [] });
  const failed = await resolveTrapEffect(starter, { saveTotal: 11, roll: async () => 1 });
  assert.equal(failed.multiplier, 1);
  assert.deepEqual(failed.conditions, starter.conditions);
});

test("avoided effects skip rolling and unresolved outcomes fail explicitly", async () => {
  const roll = async () => assert.fail("Damage was rolled");
  const trap = { ...makeTrap(), save: { ...starter.save, onSuccess: "negate" } };
  assert.deepEqual(await resolveTrapEffect(trap, { saveTotal: 12, roll }), {
    parts: [], multiplier: 0, conditions: []
  });
  assert.deepEqual(await resolveTrapEffect({ ...trap, attack: { enabled: true } }, { attackHit: false, roll }), {
    parts: [], multiplier: 0, conditions: []
  });
  await assert.rejects(resolveTrapEffect(trap, { roll }), /saving throw total/);
  await assert.rejects(resolveTrapEffect(trap, { saveTotal: 10, roll: async () => 101 }), /Damage count/);
});

test("scaling uses inclusive ranges and leaves the preset untouched", () => {
  for ( const level of [5, 10] ) {
    const scaled = scalePreset(starter, level);
    assert.deepEqual(scaled.save, { ability: "dex", dc: 15, onSuccess: "half" });
    assert.deepEqual(scaled.damage, [{ formula: "2d6", type: "piercing" }]);
  }
  for ( const level of [1, 4, 11, 20] ) assert.deepEqual(scalePreset(starter, level).damage, starter.damage);
  assert.throws(() => scalePreset(starter, 2.5), RangeError);
  scalePreset(starter, 1).damage[0].formula = "2d20";
  assert.equal(starter.damage[0].formula, "1d6");
});

test("preset validation accepts shared metadata and reports invalid fields and bands", () => {
  assert.deepEqual(validatePreset({ ...starter, fx: { provider: "example" } }), []);
  assert.deepEqual(validatePreset(null), ["preset"]);
  const invalid = {
    ...starter,
    effectArea: { mode: "shape" },
    reset: { kind: "nextTurn", maxFires: -1 },
    damage: [{ formula: "" }],
    scaling: [...starter.scaling, { levels: [10, 15], save: { dc: -2 } }]
  };
  assert.deepEqual(validatePreset(invalid), [
    "effectArea.shape", "reset.maxFires", "damage[0].formula", "scaling[1].levels", "scaling[1].save.dc"
  ]);
});

test("every bundled preset validates and has a unique ID", () => {
  const directory = fileURLToPath(new URL("../presets/", import.meta.url));
  if ( !existsSync(directory) ) return; // Content is introduced in M6.
  const ids = new Set();
  for ( const file of readdirSync(directory, { recursive: true }) ) {
    if ( !file.endsWith(".json") || file === "index.json" ) continue;
    const preset = JSON.parse(readFileSync(join(directory, file), "utf8"));
    assert.deepEqual(validatePreset(preset), [], file);
    assert.ok(!ids.has(preset.id), `Duplicate preset ID in ${file}`);
    ids.add(preset.id);
  }
});

test("shared rolls reuse plain damage but roll per-unit damage for each target", async () => {
  const { resolveTrapEffect } = await import("../src/core/resolve.mjs");
  const trap = { save: { ability: "dex", dc: 10, onSuccess: "half" },
    damage: [{ formula: "2d10", type: "fire" }, { formula: "1d6", type: "poison", perUnit: "1d3" }] };
  const rolls = [];
  const roll = async formula => { rolls.push(formula); return formula === "1d3" ? 2 : 5; };
  const shared = new Map();
  const first = await resolveTrapEffect(trap, { saveTotal: 1, roll, sharedRolls: shared });
  const second = await resolveTrapEffect(trap, { saveTotal: 1, roll, sharedRolls: shared });
  assert.deepEqual(first.parts, [{ value: 5, type: "fire" }, { value: 10, type: "poison" }]);
  assert.deepEqual(second.parts, first.parts);
  assert.deepEqual(rolls, ["2d10", "1d3", "1d6", "1d6", "1d3", "1d6", "1d6"]);
});

test("attack hits pass the critical flag to damage rolls but not to the dart count", async () => {
  const trap = { ...makeTrap(), save: {}, attack: { enabled: true, bonus: 5 } };
  const calls = [];
  const roll = async (formula, options) => { calls.push([formula, options]); return formula === "1d3" ? 2 : 4; };
  const effect = await resolveTrapEffect(trap, { attackHit: true, critical: true, roll });
  assert.deepEqual(calls, [["1d3", undefined], ["1d6", { critical: true }], ["1d6", { critical: true }]]);
  assert.deepEqual(effect.parts, [{ value: 8, type: "piercing" }]);
  assert.equal(effect.multiplier, 1);
  // Without an attack, a "critical" flag is ignored.
  calls.length = 0;
  await resolveTrapEffect({ ...trap, attack: undefined }, { critical: true, roll });
  assert.ok(calls.filter(([formula]) => formula === "1d6").every(([, options]) => options.critical === false));
  await assert.rejects(resolveTrapEffect(trap, { roll }), /attack outcome/);
});
