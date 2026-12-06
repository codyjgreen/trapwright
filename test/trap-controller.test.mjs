import assert from "node:assert/strict";
import { test } from "node:test";
import { createTrapController } from "../src/controller/trap-controller.mjs";

function scenario({ active = () => true, requestSave = async () => 10, roll = async () => 6 } = {}) {
  const trap = {
    state: "hidden",
    fires: 0,
    trigger: { kind: "enter", who: "each" },
    reset: { kind: "never", maxFires: 0 },
    effectArea: { mode: "triggerer" },
    save: { ability: "dex", dc: 12, onSuccess: "half" },
    damage: [{ formula: "1d6", type: "bludgeoning" }],
    conditions: [{ statusId: "prone", onFail: true }]
  };
  const writes = [];
  const applied = [];
  const errors = [];
  const actor = {};
  const behavior = {
    uuid: "Scene.a.Region.b.RegionBehavior.c",
    system: {
      get state() { return trap.state; },
      toObject: () => structuredClone(trap)
    },
    async update(changes) {
      writes.push(changes);
      for ( const [key, value] of Object.entries(changes) ) trap[key.slice("system.".length)] = value;
    }
  };
  const controller = createTrapController({
    isActiveGM: active,
    adapter: {
      rollFormula: roll,
      async applyDamage(...args) { applied.push(args); },
      async applyCondition(...args) { applied.push(args); }
    },
    requestSave,
    onError: error => errors.push(error)
  });
  return { actor, applied, controller, errors, trap, writes, request: {
    behavior, token: { uuid: "Scene.a.Token.t", actor }, event: { type: "trigger", kind: "enter" }
  } };
}

test("the GM reserves a trap and replies to the mover before awaiting the save", async () => {
  let resolveSave;
  const save = new Promise(resolve => { resolveSave = resolve; });
  const { actor, applied, controller, request, writes } = scenario({ requestSave: () => save });
  let acknowledge;
  const acknowledged = new Promise(resolve => { acknowledge = resolve; });
  const pending = controller.trigger({ ...request, stopMovement: true, onAccepted: acknowledge });
  assert.equal(await acknowledged, "stop");
  assert.deepEqual(writes, [{ "system.state": "triggered", "system.fires": 1, "system.lastFiredTurn": "" }]);
  assert.deepEqual(await controller.trigger(request), { accepted: false });
  resolveSave(12);

  const outcome = await pending;
  assert.equal(outcome.results[0].status, "resolved");
  assert.deepEqual(applied, [[actor, [{ value: 6, type: "bludgeoning" }], { multiplier: 0.5 }]]);
  assert.deepEqual(writes.at(-1), { "system.state": "spent" });
});

test("inactive GM clients never write and a cancelled save never applies damage", async () => {
  const player = scenario({ active: () => false });
  assert.deepEqual(await player.controller.trigger(player.request), { accepted: false });
  assert.deepEqual(player.writes, []);
  const cancelled = scenario({ requestSave: async () => undefined });
  const outcome = await cancelled.controller.trigger(cancelled.request);
  assert.equal(outcome.results[0].status, "cancelled");
  assert.deepEqual(cancelled.applied, []);
});

test("a failed target rolls no damage and the fired trap is spent", async () => {
  const error = new Error("Bad damage formula");
  const { applied, controller, errors, request, trap } = scenario({ roll: async () => { throw error; } });
  const outcome = await controller.trigger(request);
  assert.equal(outcome.results[0].status, "error");
  assert.deepEqual(applied, []);
  assert.deepEqual(errors, [error]);
  assert.equal(trap.state, "spent");
});

test("a next-turn trap can fire on entry and the following turn until its charges run out", async () => {
  const { controller, request, trap, writes } = scenario();
  trap.trigger.alsoOnTurnStart = true;
  trap.reset = { kind: "nextTurn", maxFires: 2 };

  const firstTurn = { ...request.event, turnKey: '["combat",1,0]' };
  assert.equal((await controller.trigger({ ...request, event: firstTurn })).accepted, true);
  assert.equal(trap.lastFiredTurn, firstTurn.turnKey);
  const turnStart = { ...firstTurn, kind: "turnStart" };
  const before = writes.length;
  assert.equal((await controller.trigger({ ...request, event: turnStart })).accepted, false);
  assert.equal(writes.length, before);

  assert.equal((await controller.trigger({
    ...request, event: { ...turnStart, turnKey: '["combat",1,1]' }
  })).accepted, true);
  assert.equal(trap.fires, 2);
  assert.equal((await controller.trigger({
    ...request, event: { ...turnStart, turnKey: '["combat",1,2]' }
  })).accepted, false);
});

test("disarm success persists without rolling damage and a bad failure resolves the trap", async () => {
  const { applied, controller, request, trap } = scenario();
  trap.state = "revealed";
  trap.disarm = { kind: "check", dc: 15, failBy: 5, failTriggers: true };
  const event = { type: "disarm", total: 15 };
  assert.deepEqual(await controller.trigger({ ...request, event }), { accepted: true, disarmed: true });
  assert.equal(trap.state, "disarmed");
  assert.deepEqual(applied, []);

  trap.state = "revealed";
  assert.equal((await controller.trigger({ ...request, event: { ...event, total: 10 } })).accepted, true);
  assert.equal(trap.state, "spent");
  assert.equal(trap.fires, 1);
  assert.equal(applied.length, 2);
});

test("active GM controls reveal, hide, disarm, and reset safely", async () => {
  const { request, trap } = scenario();
  const behavior = request.behavior;
  behavior.type = "trapwright.trap";
  behavior.region = { uuid: "Scene.a.Region.b" };
  trap.revealedTo = [];
  trap.revealedAll = false;
  trap.fires = 2;
  trap.lastFiredTurn = "turn";
  const synchronizations = [];
  let active = false;
  const controller = createTrapController({
    isActiveGM: () => active,
    revealRegion: async (_behavior, trap) => synchronizations.push({ ...trap })
  });
  assert.equal(await controller.manage(behavior, "reveal"), false);
  active = true;
  assert.equal(await controller.manage(behavior, "reveal"), true);
  assert.equal(synchronizations[0].revealedAll, true);
  assert.equal(trap.state, "revealed");
  assert.equal(await controller.manage(behavior, "hide"), true);
  assert.equal(synchronizations[1].revealedAll, false);
  assert.equal(trap.state, "hidden");
  assert.equal(await controller.manage(behavior, "disarm"), true);
  assert.equal(trap.state, "disarmed");
  assert.equal(await controller.manage(behavior, "reset"), true);
  assert.equal(trap.state, "hidden");
  assert.equal(trap.fires, 0);
  assert.equal(trap.lastFiredTurn, "");
  assert.equal(await controller.manage(behavior, "trigger"), false);
});

test("area traps ask every target for its save at once and share one damage roll", async () => {
  const asked = [];
  const answers = [];
  const rolls = [];
  const s = scenario({
    requestSave: actor => new Promise(resolve => { asked.push(actor); answers.push(resolve); }),
    roll: async formula => { rolls.push(formula); return 8; }
  });
  s.trap.effectArea = { mode: "trigger" };
  const a = { uuid: "Scene.a.Token.a", actor: { name: "A" } };
  const b = { uuid: "Scene.a.Token.b", actor: { name: "B" } };
  const run = s.controller.trigger({ ...s.request, token: a, areaTargets: [a, b, a] });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(asked, [a.actor, b.actor], "both saves are requested before either answers; duplicates are dropped");
  answers[1](20);   // B saves (half damage)
  answers[0](3);    // A fails
  const { results } = await run;
  assert.deepEqual(results.map(r => [r.token.uuid, r.saveTotal, r.effect.multiplier]), [[a.uuid, 3, 1], [b.uuid, 20, 0.5]]);
  assert.deepEqual(rolls, ["1d6"], "one damage roll for the whole firing");
  assert.deepEqual(results.map(r => r.effect.parts[0].value), [8, 8]);
});

test("a failed save request only cancels that target", async () => {
  const s = scenario({ requestSave: async actor => { if ( actor.name === "B" ) throw new Error("socket"); return 3; } });
  s.trap.effectArea = { mode: "trigger" };
  const a = { uuid: "Scene.a.Token.a", actor: { name: "A" } };
  const b = { uuid: "Scene.a.Token.b", actor: { name: "B" } };
  const { results } = await s.controller.trigger({ ...s.request, token: a, areaTargets: [a, b] });
  assert.deepEqual(results.map(r => r.status), ["resolved", "error"]);
  assert.equal(s.errors.length, 1);
});
