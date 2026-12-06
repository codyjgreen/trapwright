import assert from "node:assert/strict";
import { test } from "node:test";
import { dnd5eAdapter } from "../src/systems/dnd5e.mjs";

test("dnd5e rolls use native APIs and propagate a cancelled roll", async () => {
  const calls = [];
  const actor = {
    system: { skills: { prc: { passive: 16 } } },
    async rollSavingThrow(...args) {
      calls.push(args);
      return [{ total: 12 }];
    },
    async rollToolCheck(...args) {
      calls.push(args);
      return undefined;
    }
  };

  assert.equal(dnd5eAdapter.getPassive(actor, "prc"), 16);
  assert.equal(await dnd5eAdapter.rollSave(actor, "dex", 15), 12);
  assert.equal(await dnd5eAdapter.rollCheck(actor, { tool: "thief" }, 14, { configure: true }), undefined);
  assert.deepEqual(calls, [
    [{ ability: "dex", target: 15 }, { configure: false }],
    [{ tool: "thief", target: 14 }, { configure: true }, { create: true }]
  ]);
});

test("dnd5e receives damage types and the multiplier, and handles condition updates", async t => {
  const calls = [];
  const handlers = new Map();
  let cancel = false;
  const previous = globalThis.Hooks;
  t.after(() => { globalThis.Hooks = previous; });
  globalThis.Hooks = {
    on(name, callback) { handlers.set(name, callback); return name; },
    off(_name, id) { handlers.delete(id); }
  };
  const actor = {
    async applyDamage(...args) {
      if ( cancel ) return this;
      calls.push(args);
      handlers.get("dnd5e.applyDamage")(this, 4, args[1]);
      return this;
    },
    async toggleStatusEffect(...args) { calls.push(args); }
  };

  const parts = [{ value: 9, type: "piercing" }];
  assert.equal(await dnd5eAdapter.applyDamage(actor, parts, { multiplier: 0.5 }), true);
  await dnd5eAdapter.applyDamage(actor, parts, { multiplier: 0 });
  cancel = true;
  assert.equal(await dnd5eAdapter.applyDamage(actor, parts), false);
  assert.equal(handlers.size, 0);
  await dnd5eAdapter.applyCondition(actor, "prone");
  assert.deepEqual(calls, [[parts, { multiplier: 0.5 }], ["prone", { active: true }]]);
});

test("a condition the actor already has gets the trap's duration again", async () => {
  const updates = [];
  const existing = { statuses: new Set(["poisoned"]), update: async data => updates.push(data) };
  const actor = { toggleStatusEffect: async () => true, effects: [existing] };
  await dnd5eAdapter.applyCondition(actor, "poisoned", true, "1 hour");
  assert.deepEqual(updates, [{ duration: { value: 1, units: "hours" } }]);
  await dnd5eAdapter.applyCondition(actor, "poisoned", true, "");
  assert.equal(updates.length, 1, "no duration, no change");
});

test("dnd5e trap attacks compare against AC; natural 20 crits and natural 1 misses", async t => {
  const previous = globalThis.Roll;
  t.after(() => { globalThis.Roll = previous; });
  let natural = 10;
  globalThis.Roll = class {
    constructor(formula, data) { this.formula = formula; this.data = data; }
    async evaluate() {
      this.dice = [{ total: natural }];
      this.total = natural + this.data.bonus;
      return this;
    }
  };
  const actor = { system: { attributes: { ac: { value: 15 } } } };
  natural = 10;
  assert.deepEqual(await dnd5eAdapter.rollAttack(actor, 5), { total: 15, natural: 10, ac: 15, hit: true, critical: false });
  natural = 9;
  assert.equal((await dnd5eAdapter.rollAttack(actor, 5)).hit, false);
  natural = 20;
  assert.deepEqual(await dnd5eAdapter.rollAttack(actor, -10), { total: 10, natural: 20, ac: 15, hit: true, critical: true });
  natural = 1;
  assert.equal((await dnd5eAdapter.rollAttack(actor, 30)).hit, false);
  assert.equal((await dnd5eAdapter.rollAttack(actor, "4")).total, 5, "string bonuses are numbers");
});

test("dnd5e critical damage doubles dice only", async t => {
  const previous = globalThis.Roll;
  t.after(() => { globalThis.Roll = previous; });
  const altered = [];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    alter(...args) { altered.push(args); this.formula = `crit(${this.formula})`; return this; }
    async evaluate() { this.total = this.formula.length; return this; }
  };
  const actor = { getRollData: () => ({}) };
  await dnd5eAdapter.rollFormula("2d6+3", actor);
  assert.equal(altered.length, 0);
  await dnd5eAdapter.rollFormula("2d6+3", actor, { critical: true });
  assert.deepEqual(altered, [[2, 0, { multiplyNumeric: false }]]);
});
