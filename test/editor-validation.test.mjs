import assert from "node:assert/strict";
import { test } from "node:test";
import { looksLikeFormula, tabForProblem, validateTrapSystem } from "../src/core/trap-validity.mjs";

const lookups = {
  abilities: ["str", "dex", "con", "int", "wis", "cha"],
  skills: ["prc", "ath", "ste"],
  tools: ["thieves"],
  damageTypes: ["bludgeoning", "piercing", "slashing", "poison"],
  statusIds: ["prone", "poisoned", "frightened"]
};

function trap(overrides = {}) {
  return {
    level: 5, severity: "nuisance",
    trigger: { kind: "enter", who: "each" },
    effectArea: { mode: "triggerer", shape: null },
    save: { ability: "dex", dc: 12, onSuccess: "half" },
    attack: { enabled: false, bonus: 0 },
    damage: [{ formula: "2d6", type: "piercing", perUnit: "" }],
    conditions: [{ statusId: "prone", onFail: true, duration: "1 minute" }],
    detect: { action: "search", skill: "prc", dc: 15, passive: true, range: 10 },
    disarm: { kind: "check", skill: "ste", tool: "", dc: 15, failBy: 5, failTriggers: true, hint: "" },
    reset: { kind: "never", maxFires: 0 },
    ...overrides
  };
}

test("a well-formed trap has no problems", () => {
  assert.deepEqual(validateTrapSystem(trap(), lookups), []);
});

test("the values QA typed into the editor are rejected with the field that is wrong", () => {
  // QA: ability "dexterity", skill "Perception", damage "2dd6+" and type "sharp" were all accepted,
  // and the trap then failed when it fired.
  const problems = validateTrapSystem(trap({
    save: { ability: "dexterity", dc: 12, onSuccess: "half" },
    detect: { action: "search", skill: "Perception", dc: 15, passive: true, range: 10 },
    damage: [{ formula: "2dd6+", type: "sharp", perUnit: "" }]
  }), lookups);
  assert.deepEqual(problems.map(p => p.path), ["save.ability", "damage.0.formula", "damage.0.type", "detect.skill"]);
  for ( const problem of problems ) assert.equal(typeof problem.message, "string");
});

test("numbers outside their range and unknown conditions are reported", () => {
  const problems = validateTrapSystem(trap({
    level: 25,
    save: { ability: "dex", dc: -5, onSuccess: "half" },
    detect: { action: "search", skill: "prc", dc: -1, passive: true, range: -3 },
    disarm: { kind: "check", skill: "ste", tool: "lockpicks", dc: -2, failBy: 0, failTriggers: true, hint: "" },
    conditions: [{ statusId: "dizzy", onFail: true, duration: "1 minute" }]
  }), lookups);
  assert.deepEqual(problems.map(p => p.path), ["level", "save.dc", "conditions.0.statusId", "detect.dc",
    "detect.range", "disarm.tool", "disarm.dc", "disarm.failBy"]);
});

test("a custom effect area must be a real shape, and durations must be understood", () => {
  const problems = validateTrapSystem(trap({
    effectArea: { mode: "shape", shape: { type: "blob" } },
    conditions: [{ statusId: "prone", onFail: true, duration: "a while" }]
  }), lookups);
  assert.deepEqual(problems.map(p => p.path), ["conditions.0.duration", "effectArea.shape"]);
});

test("formulas are checked by Foundry when it is there and conservatively otherwise", () => {
  const previous = globalThis.Roll;
  try {
    globalThis.Roll = { validate: formula => formula === "2d6" };
    assert.deepEqual(validateTrapSystem(trap({ damage: [{ formula: "2d6", type: "", perUnit: "" }] }), lookups), []);
    assert.equal(validateTrapSystem(trap({ damage: [{ formula: "2dd6+", type: "", perUnit: "" }] }), lookups).length, 1);
  } finally {
    globalThis.Roll = previous;
  }
  assert.equal(looksLikeFormula("2d6"), true);
  assert.equal(looksLikeFormula("2d6 + 3"), true);
  assert.equal(looksLikeFormula("1d6+@mod"), true);
  assert.equal(looksLikeFormula("2dd6+"), false);
  assert.equal(looksLikeFormula("+2d6"), false);
  assert.equal(looksLikeFormula("fire"), false);
  assert.equal(looksLikeFormula(""), false);
});

test("each problem points at the editor tab that holds it", () => {
  assert.equal(tabForProblem("level"), "basics");
  assert.equal(tabForProblem("trigger.kind"), "trigger");
  assert.equal(tabForProblem("detect.skill"), "detection");
  assert.equal(tabForProblem("disarm.dc"), "detection");
  assert.equal(tabForProblem("save.ability"), "effect");
  assert.equal(tabForProblem("damage.0.formula"), "effect");
  assert.equal(tabForProblem("conditions.0.statusId"), "effect");
  assert.equal(tabForProblem("effectArea.shape"), "effect");
  assert.equal(tabForProblem("reset.maxFires"), "reset");
});
