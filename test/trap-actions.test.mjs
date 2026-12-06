import assert from "node:assert/strict";
import { test } from "node:test";
import { createTrapActions, nearbyDisarmTargets } from "../src/controller/trap-actions.mjs";

const owner = { id: "owner", active: true };
const other = { id: "other", active: true };
function fixture() {
  const region = {
    elevation: { bottom: -Infinity, top: Infinity },
    includedInLevel: () => true,
    bounds: { left: 100, right: 200, top: 100, bottom: 200 },
    behaviors: []
  };
  const token = {
    uuid: "Scene.a.Token.b",
    actor: { testUserPermission: user => user.id === owner.id },
    elevation: 0, depth: 0,
    getCenterPoint: () => ({ x: 150, y: 150 }),
    testInsideRegion: () => true,
    parent: { regions: [region], dimensions: { distancePixels: 10 }, grid: { distance: 5 } }
  };
  function add(id, overrides = {}) {
    const behavior = {
      uuid: id,
      type: "trapwright.trap",
      region,
      system: {
        state: "hidden",
        detect: { action: "search", skill: "prc", range: 5 },
        disarm: { kind: "check", tool: "thief", dc: 15 },
        revealedTo: [],
        ...overrides
      }
    };
    region.behaviors.push(behavior);
    return behavior;
  }
  return { add, token };
}

test("Search and Study roll the matching skill and combine checks for nearby traps", async () => {
  const { add, token } = fixture();
  const first = add("first");
  const second = add("second");
  const study = add("study", { detect: { action: "study", skill: "inv", range: 5 } });
  const rolls = [];
  const notices = [];
  const outcomes = [];
  const execute = createTrapActions({
    isActiveGM: () => true,
    adapter: { rollCheck: async (_actor, check, _dc, options) => { rolls.push([check, options]); return 16; } },
    controller: { notice: async request => { notices.push(request); return [owner.id]; } },
    onOutcome: outcome => outcomes.push(outcome)
  });
  await execute({ token, user: owner, action: "search" });
  assert.deepEqual(rolls, [[{ skill: "prc" }, { createMessage: false }]]);
  assert.deepEqual(notices.map(n => n.behavior), [first, second]);
  assert.deepEqual(notices[0].userIds, [owner.id]);

  await execute({ token, user: owner, action: "study" });
  assert.deepEqual(rolls.at(-1), [{ skill: "inv" }, { createMessage: false }]);
  assert.equal(notices.at(-1).behavior, study);
  await execute({ token, user: other, action: "study" });
  assert.equal(rolls.length, 2);
  assert.deepEqual(outcomes.map(o => o.status), ["found", "found"]);
});

test("Disarm validates discovery and routes the tool check to the trap lifecycle", async () => {
  const { add, token } = fixture();
  const hidden = add("hidden");
  const known = add("known", { state: "revealed", revealedTo: [owner.id] });
  assert.deepEqual(nearbyDisarmTargets(token, other), []);
  assert.deepEqual(nearbyDisarmTargets(token, owner), [known]);

  const attempts = [];
  const outcomes = [];
  const execute = createTrapActions({
    isActiveGM: () => true,
    adapter: { async rollCheck(actor, check, dc) {
      assert.equal(actor, token.actor);
      assert.deepEqual(check, { tool: "thief" });
      assert.equal(dc, 15);
      return 9;
    } },
    controller: { async trigger(request) { attempts.push(request); return { accepted: true, results: [] }; } },
    onOutcome: outcome => outcomes.push(outcome)
  });
  await execute({ token, user: owner, action: "disarm", behaviorUuid: hidden.uuid });
  await execute({ token, user: owner, action: "disarm", behaviorUuid: known.uuid });
  assert.deepEqual(attempts, [{ behavior: known, token, event: { type: "disarm", total: 9 } }]);
  assert.equal(outcomes[0].status, "triggered");
});

test("item disarm requires GM confirmation and revalidates proximity after the dialog", async () => {
  const { add, token } = fixture();
  const known = add("known", { state: "revealed", revealedTo: [owner.id], disarm: { kind: "item" } });
  const execute = createTrapActions({
    isActiveGM: () => true,
    async confirmItem() {
      token.getCenterPoint = () => ({x: 0, y: 0});
      return true;
    },
    controller: { trigger: () => assert.fail("Actor moved out of range") },
    onOutcome: () => assert.fail("Out-of-range disarm sent a result")
  });
  await execute({ token, user: owner, action: "disarm", behaviorUuid: known.uuid });
});
