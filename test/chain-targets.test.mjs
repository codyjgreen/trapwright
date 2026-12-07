import assert from "node:assert/strict";
import { test } from "node:test";
import { createTrapController } from "../src/controller/trap-controller.mjs";
import { findAreaTargets, tokenInsideTrap } from "../src/controller/area-targets.mjs";

/** A scene with two traps: the tripwire at the west door and the darts far across the map. */
function world() {
  const inside = new Set();
  const token = (id, name) => ({
    uuid: `Scene.a.Token.${id}`, id, name, actor: { name }, level: 1,
    getCenterPoint: () => ({ x: 0, y: 0 }),
    testInsideRegion: region => inside.has(`${region.id}:${id}`)
  });
  const region = id => ({ id, parent: { tokens: { contents: [] } }, includedInLevel: () => true });
  const darts = region("darts");
  const tripwire = region("tripwire");
  const nyx = token("nyx", "Nyx");
  const orc = token("orc", "Orc");
  darts.parent.tokens.contents = [nyx, orc];
  inside.add("darts:orc");
  const behavior = { uuid: "Scene.a.Region.darts.RegionBehavior.b", region: darts };
  return { behavior, darts, tripwire, nyx, orc, inside };
}

test("a token standing in the trap is recognised, a token across the map is not", () => {
  const { behavior, nyx, orc } = world();
  assert.equal(tokenInsideTrap(behavior, orc), true);
  assert.equal(tokenInsideTrap(behavior, nyx), false);
  assert.equal(tokenInsideTrap(behavior, null), false);
  assert.equal(tokenInsideTrap({ region: undefined }, orc), false);
});

test("a chained trap targets the creatures in its own area, not the token that set off the tripwire", () => {
  // QA: Nyx at the tripwire (300,1950) had to save against Poisoned Darts at (2200,1700).
  const { behavior, nyx, orc } = world();
  const targets = findAreaTargets(behavior, null, { effectArea: { mode: "trigger" } });
  assert.deepEqual(targets.map(t => t.name), ["Orc"]);
  // The triggerer is still included when it really is in the area.
  assert.deepEqual(findAreaTargets(behavior, orc, { effectArea: { mode: "trigger" } }).map(t => t.name), ["Orc"]);
  assert.deepEqual(findAreaTargets(behavior, nyx, { effectArea: { mode: "trigger" } }).map(t => t.name), ["Nyx", "Orc"]);
});

test("a trap fired with nobody in its area still goes off and hits no one", async () => {
  const writes = [];
  const trap = {
    state: "hidden", fires: 0, trigger: { kind: "enter", who: "each" }, reset: { kind: "never", maxFires: 0 },
    effectArea: { mode: "triggerer" }, save: { ability: "dex", dc: 12, onSuccess: "half" },
    damage: [{ formula: "1d6", type: "piercing" }], conditions: []
  };
  const behavior = {
    uuid: "Scene.a.Region.darts.RegionBehavior.b",
    system: { get state() { return trap.state; }, toObject: () => structuredClone(trap) },
    async update(changes) { writes.push(changes); for ( const [k, v] of Object.entries(changes) ) trap[k.slice(7)] = v; }
  };
  const controller = createTrapController({
    isActiveGM: () => true,
    adapter: { rollFormula: async () => 4, applyDamage: async () => {}, applyCondition: async () => {} },
    requestSave: async () => 10,
    findAreaTargets: () => []
  });
  const outcome = await controller.trigger({ behavior, token: null, event: { type: "gm.trigger" } });
  assert.equal(outcome.accepted, true);
  assert.deepEqual(outcome.results, []);
  assert.equal(trap.state, "spent");
});

test("an area trap fired with no triggerer still asks findAreaTargets for its occupants", async () => {
  const trap = {
    state: "hidden", fires: 0, trigger: { kind: "enter", who: "each" }, reset: { kind: "never", maxFires: 0 },
    effectArea: { mode: "trigger" }, save: { ability: "dex", dc: 12, onSuccess: "half" }, damage: [], conditions: []
  };
  const behavior = {
    uuid: "Scene.a.Region.darts.RegionBehavior.b",
    system: { get state() { return trap.state; }, toObject: () => structuredClone(trap) },
    async update(changes) { for ( const [k, v] of Object.entries(changes) ) trap[k.slice(7)] = v; }
  };
  const orc = { uuid: "Scene.a.Token.orc", name: "Orc", actor: { name: "Orc" } };
  const asked = [];
  const controller = createTrapController({
    isActiveGM: () => true,
    adapter: { rollFormula: async () => 4, applyDamage: async () => {}, applyCondition: async () => {} },
    requestSave: async actor => { asked.push(actor.name); return 10; },
    findAreaTargets: (b, token) => { asked.push(`find:${token}`); return [orc]; }
  });
  const outcome = await controller.trigger({ behavior, token: null, event: { type: "gm.trigger" } });
  assert.equal(outcome.accepted, true);
  assert.deepEqual(asked, ["find:null", "Orc"]);
});
