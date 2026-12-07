import assert from "node:assert/strict";
import { test } from "node:test";
import { findAreaTargets, isFlyingOver } from "../src/controller/area-targets.mjs";
import { createRegionEventHandler } from "../src/controller/foundry-events.mjs";

const token = (name, elevation = 0) => ({
  uuid: `Scene.a.Token.${name}`, name, elevation, actor: { name }, level: 1,
  getCenterPoint: () => ({ x: 0, y: 0 }),
  testInsideRegion: () => true
});

function behavior({ elevation = {}, ignoreFlying = true } = {}) {
  const region = { id: "pit", parent: { tokens: { contents: [] } }, elevation, includedInLevel: () => true };
  return { uuid: "Scene.a.Region.pit.RegionBehavior.b", region,
    system: { state: "hidden", fires: 0, trigger: { kind: "enter", ignoreFlying }, reset: {}, effectArea: { mode: "trigger" } } };
}

test("a token off the ground counts as flying over a floor trap", () => {
  // QA: Pocket at 30 ft elevation took 10 from a pit, and the region had no elevation limit.
  const unbounded = behavior();
  assert.equal(isFlyingOver(unbounded, token("pocket", 30)), true);
  assert.equal(isFlyingOver(unbounded, token("ild", 0)), false);
  const bounded = behavior({ elevation: { bottom: 0, top: 10 } });
  assert.equal(isFlyingOver(bounded, token("pocket", 30)), true);
  assert.equal(isFlyingOver(bounded, token("ledge", 10)), false, "on the ledge is not flying");
  assert.equal(isFlyingOver(bounded, token("low", 5)), false);
  assert.equal(isFlyingOver(unbounded, null), false);
});

test("an ignore-flying trap leaves flying creatures out of its area", () => {
  const trap = behavior();
  const ground = token("ground");
  const flyer = token("flyer", 30);
  trap.region.parent.tokens.contents = [ground, flyer];
  assert.deepEqual(findAreaTargets(trap, null, trap.system).map(t => t.name), ["ground"]);
  // The option is off by default, so existing traps keep catching flyers.
  const legacy = behavior({ ignoreFlying: false });
  legacy.region.parent.tokens.contents = [ground, flyer];
  assert.deepEqual(findAreaTargets(legacy, null, legacy.system).map(t => t.name), ["ground", "flyer"]);
});

test("a flying token does not set an ignore-flying trap off at all", async () => {
  const calls = [];
  const handler = createRegionEventHandler({
    relay: { observe: () => calls.push("observe"), request: async () => "resume" },
    controller: { trigger: async () => calls.push("trigger"), addTarget: () => false },
    activeGM: () => ({ id: "gm" }), isActiveGM: () => true,
    combatFor: () => undefined, stopsMovement: () => false, onMissed: () => calls.push("missed")
  });
  const trap = behavior();
  await handler(trap, { name: "tokenEnter", user: { id: "gm", isSelf: true }, data: { token: token("pocket", 30), movement: { id: "m" } } });
  assert.deepEqual(calls, [], "nothing happens for a flyer");
  await handler(trap, { name: "tokenEnter", user: { id: "gm", isSelf: true },
    data: { token: { ...token("ild"), pauseMovement: () => () => {} }, movement: { id: "m2" } } });
  assert.ok(calls.includes("observe"));
});
