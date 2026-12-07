import assert from "node:assert/strict";
import { test } from "node:test";
import { createTrapActions, nearbyDisarmTargets, nearbyInteractTraps } from "../src/controller/trap-actions.mjs";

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
  assert.deepEqual(outcomes[0].totals, [{ skill: "tool", total: 9 }], "the player sees their own roll");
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

test("a botched disarm that fires the trap goes through the normal result path", async () => {
  const { add, token } = fixture();
  const known = add("known", { state: "revealed", revealedTo: [owner.id] });
  const fired = [];
  const execute = createTrapActions({
    isActiveGM: () => true,
    adapter: { rollCheck: async () => 2 },
    controller: { trigger: async () => ({ accepted: true, results: ["r"] }) },
    onOutcome: () => {},
    onResult: (behavior, results) => fired.push([behavior, results])
  });
  await execute({ token, user: owner, action: "disarm", behaviorUuid: known.uuid });
  assert.deepEqual(fired, [[known, ["r"]]]);
});

test("Search always rolls and reports the player's total, even with nothing to find", async () => {
  const { token } = fixture();
  const outcomes = [];
  const rolls = [];
  const execute = createTrapActions({
    isActiveGM: () => true,
    adapter: { rollCheck: async (_a, check) => { rolls.push(check); return 12; } },
    controller: { notice: () => assert.fail("nothing to notice") },
    onOutcome: outcome => outcomes.push(outcome)
  });
  await execute({ token, user: owner, action: "search" });
  await execute({ token, user: owner, action: "study" });
  assert.deepEqual(rolls, [{ skill: "prc" }, { skill: "inv" }]);
  assert.deepEqual(outcomes.map(o => [o.status, o.totals]), [["nothing", [{ skill: "prc", total: 12 }]], ["nothing", [{ skill: "inv", total: 12 }]]]);
});

test("Interact sets off the closest armed interact trap in reach, otherwise nothing happens", async () => {
  const { add, token } = fixture();
  const walk = add("walk", { trigger: { kind: "enter" } });
  const lid = add("lid", { trigger: { kind: "interact" } });
  const spent = add("spent", { state: "spent", trigger: { kind: "interact" } });
  assert.deepEqual(nearbyInteractTraps(token), [lid]);
  const triggers = [];
  const fired = [];
  const outcomes = [];
  const execute = createTrapActions({
    isActiveGM: () => true,
    controller: { trigger: async request => { triggers.push(request); return { accepted: true, results: [] }; } },
    onOutcome: outcome => outcomes.push(outcome),
    onResult: behavior => fired.push(behavior)
  });
  await execute({ token, user: owner, action: "interact" });
  assert.deepEqual(triggers.map(t => [t.behavior, t.event]), [[lid, { type: "trigger", kind: "interact" }]]);
  assert.deepEqual(fired, [lid]);
  assert.deepEqual(outcomes, []);
  lid.system.state = "spent";
  await execute({ token, user: owner, action: "interact" });
  assert.deepEqual(outcomes.map(o => o.status), ["nothingHappens"]);
  assert.ok(walk && spent);
  // Other players' tokens cannot be used.
  await execute({ token, user: other, action: "interact" });
  assert.equal(outcomes.length, 1);
});
test("Search and Study cannot find a trap behind a wall", async () => {
  const { add, token } = fixture();
  add("behind-wall");
  const notices = [];
  const outcomes = [];
  const asked = [];
  const execute = createTrapActions({
    isActiveGM: () => true,
    adapter: { rollCheck: async () => 20 },
    controller: { notice: async request => { notices.push(request); return [owner.id]; } },
    onOutcome: outcome => outcomes.push(outcome),
    canSee: (origin, region) => { asked.push([origin, region]); return false; }
  });
  await execute({ token, user: owner, action: "search" });
  assert.deepEqual(notices, [], "nothing is revealed through a wall");
  assert.equal(asked.length, 1, "the wall test runs for the trap in range");
  // The player still gets an ordinary "nothing found" reply, so the roll gives nothing away.
  assert.deepEqual(outcomes.map(outcome => outcome.status), ["nothing"]);

  const seen = [];
  const open = createTrapActions({
    isActiveGM: () => true,
    adapter: { rollCheck: async () => 20 },
    controller: { notice: async request => { seen.push(request); return [owner.id]; } },
    onOutcome: () => {},
    canSee: () => true
  });
  await open({ token, user: owner, action: "search" });
  assert.equal(seen.length, 1, "the same trap is found through an open door");
});


test("With 'Ask me first', a Search answers the same way whether or not anything was spotted", async () => {
  for ( const spotted of [true, false] ) {
    const { add, token } = fixture();
    add("trap");
    const outcomes = [];
    const execute = createTrapActions({
      isActiveGM: () => true,
      noticeMode: () => "ask",
      adapter: { rollCheck: async () => 16 },
      controller: { notice: async () => (spotted ? [owner.id] : undefined) },
      onOutcome: outcome => outcomes.push(outcome)
    });
    await execute({ token, user: owner, action: "search" });
    assert.deepEqual(outcomes.map(o => o.status), ["searched"], `spotted: ${spotted}`);
  }
});
