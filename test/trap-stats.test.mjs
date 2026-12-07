import assert from "node:assert/strict";
import { test } from "node:test";
import {
  affectsKind, presetSummary, resetKind, sizeInSquares, trapChips, trapStatParts, visibilityKind
} from "../src/ui/trap-stats.mjs";

const labels = {
  skill: key => ({ prc: "Perception", inv: "Investigation", ste: "Stealth" })[key] ?? key,
  tool: key => ({ thief: "Thieves' tools" })[key] ?? key,
  ability: key => ({ dex: "Dexterity", con: "Constitution" })[key] ?? key,
  condition: id => ({ prone: "Prone", poisoned: "Poisoned" })[id] ?? id,
  damageType: key => ({ bludgeoning: "bludgeoning", piercing: "piercing" })[key] ?? key
};

const trap = {
  level: 5,
  severity: "deadly",
  state: "hidden",
  revealedTo: [],
  revealedAll: false,
  trigger: { kind: "enter", who: "first" },
  effectArea: { mode: "triggerer" },
  detect: { action: "study", skill: "inv", dc: 15, passive: false, range: 10 },
  disarm: { kind: "check", skill: "ste", tool: "", dc: 15, failBy: 5, failTriggers: true },
  save: { ability: "dex", dc: 14, onSuccess: "half" },
  attack: { enabled: false, bonus: 0 },
  damage: [{ formula: "1d6", type: "bludgeoning" }, { formula: "2d8", type: "piercing" }],
  conditions: [{ statusId: "prone", onFail: true }],
  reset: { kind: "never", maxFires: 0 }
};

test("the stats line lists spot, disarm, save, damage and conditions", () => {
  const parts = trapStatParts(trap, labels);
  assert.deepEqual(parts.map(part => part.kind), ["spot", "disarm", "save", "damage", "conditions"]);
  assert.deepEqual(parts.map(part => part.text), [
    "DC 15 · Investigation · 10 ft",
    "DC 15 · Stealth",
    "Dexterity DC 14",
    "1d6 bludgeoning, 2d8 piercing",
    "Prone"
  ]);
  for ( const part of parts ) assert.match(part.icon, /^fa-solid fa-/);
});

test("an attack trap shows its bonus instead of a save, and a tool disarm names the tool", () => {
  const parts = trapStatParts({
    ...trap,
    save: { ability: "", dc: 10, onSuccess: "half" },
    attack: { enabled: true, bonus: 5 },
    disarm: { kind: "check", skill: "", tool: "thief", dc: 15, failBy: 5 }
  }, labels);
  assert.deepEqual(parts.map(part => part.kind), ["spot", "disarm", "attack", "damage", "conditions"]);
  assert.equal(parts[1].text, "DC 15 · Thieves' tools");
  assert.equal(parts[2].text, "+5 to hit");
});

test("disarm kinds that need no check say so, and a trap with no conditions lists none", () => {
  const parts = trapStatParts({
    ...trap, conditions: [],
    disarm: { kind: "auto" }, detect: undefined, damage: []
  }, labels);
  assert.deepEqual(parts.map(part => part.kind), ["disarm", "save"]);
  assert.equal(parts[0].text, "no check");
  const item = trapStatParts({ ...trap, conditions: [], damage: [], detect: undefined, disarm: { kind: "item" } }, labels);
  assert.equal(item[0].text, "needs an item");
});

test("the visibility chip counts who can see the trap", () => {
  assert.deepEqual(visibilityKind({ revealedAll: false, revealedTo: [] }), { kind: "none", count: 0 });
  assert.deepEqual(visibilityKind({ revealedAll: false, revealedTo: ["a", "b"] }), { kind: "some", count: 2 });
  assert.deepEqual(visibilityKind({ revealedAll: true, revealedTo: ["a"] }), { kind: "all", count: 1 });
  assert.deepEqual(visibilityKind({}), { kind: "none", count: 0 });
});

test("the chips carry severity, state, visibility and level", () => {
  const chips = trapChips(trap, { ...labels, state: key => key, severity: key => key });
  assert.deepEqual(chips.map(chip => [chip.kind, chip.text]), [
    ["severity", "deadly"], ["visibility", "none"], ["level", "5"]
  ]);
  const spent = trapChips({ ...trap, state: "spent" }, { ...labels, state: key => key, severity: key => key });
  assert.deepEqual(spent.map(chip => chip.kind), ["severity", "state", "visibility", "level"],
    "a trap that is not armed says so");
});

test("who a trap affects, how big it is and whether it resets", () => {
  assert.equal(affectsKind({ trigger: { who: "first" }, effectArea: { mode: "triggerer" } }), "first");
  assert.equal(affectsKind({ trigger: { who: "each" }, effectArea: { mode: "triggerer" } }), "triggerer");
  assert.equal(affectsKind({ effectArea: { mode: "trigger" } }), "area");
  assert.equal(affectsKind({ effectArea: { mode: "shape" } }), "shape");
  assert.equal(sizeInSquares({ w: 2, h: 3 }), "2 × 3");
  assert.equal(sizeInSquares(undefined), "");
  assert.equal(resetKind({ kind: "never" }), "never");
  assert.equal(resetKind({ kind: "nextTurn" }), "nextTurn");
  assert.equal(resetKind({ kind: "manual" }), "manual");
  assert.equal(resetKind(undefined), "never");
});

test("a preset card's numbers are the scaled ones for the chosen level", () => {
  const preset = {
    id: "srd.spiked-pit", name: "Spiked Pit", severity: { deadly: [1, 20] },
    trigger: { kind: "enter", who: "first" }, effectArea: { mode: "triggerer" },
    damage: [{ formula: "1d6", type: "bludgeoning" }],
    detect: { action: "study", skill: "inv", dc: 15, range: 10 },
    disarm: { kind: "item" }, save: { ability: "dex", dc: 12 }, reset: { kind: "never" },
    defaultSize: { w: 2, h: 2 },
    scaling: [{ levels: [5, 10], damage: [{ formula: "3d6", type: "bludgeoning" }], save: { dc: 16 } }]
  };
  const low = presetSummary(preset, 1, labels);
  const high = presetSummary(preset, 7, labels);
  assert.equal(low.stats.find(part => part.kind === "damage").text, "1d6 bludgeoning");
  assert.equal(high.stats.find(part => part.kind === "damage").text, "3d6 bludgeoning", "the level 5-10 band");
  assert.equal(high.stats.find(part => part.kind === "save").text, "Dexterity DC 16");
  assert.equal(low.size, "2 × 2");
  assert.equal(low.affects, "first");
  assert.equal(low.resets, "never");
  assert.equal(low.severity, "deadly");
});
