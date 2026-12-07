import assert from "node:assert/strict";
import { test } from "node:test";
import { canSetOffTrap, TRIGGER_WHO_MODES } from "../src/core/trigger-who.mjs";
import { createRegionEventHandler } from "../src/controller/foundry-events.mjs";
import { createTrapActions } from "../src/controller/trap-actions.mjs";
import { createDoorTriggers } from "../src/controller/door-triggers.mjs";

const pc = { uuid: "Scene.a.Token.pc", actor: { type: "character", hasPlayerOwner: true } };
const ownedNpc = { uuid: "Scene.a.Token.npc", actor: { type: "npc", hasPlayerOwner: true } };
const monster = { uuid: "Scene.a.Token.m", actor: { type: "npc", hasPlayerOwner: false } };

test("player characters only, unless the world says every creature", () => {
  assert.equal(canSetOffTrap(pc, TRIGGER_WHO_MODES.PLAYERS), true);
  assert.equal(canSetOffTrap(ownedNpc, TRIGGER_WHO_MODES.PLAYERS), true, "a player owns it");
  assert.equal(canSetOffTrap(monster, TRIGGER_WHO_MODES.PLAYERS), false);
  assert.equal(canSetOffTrap(monster, TRIGGER_WHO_MODES.ALL), true);
  assert.equal(canSetOffTrap(pc, TRIGGER_WHO_MODES.ALL), true);
  // A dnd5e character type counts even when nobody owns it yet (a prep world).
  assert.equal(canSetOffTrap({ actor: { type: "character", hasPlayerOwner: false } }, TRIGGER_WHO_MODES.PLAYERS), true);
  assert.equal(canSetOffTrap({ actor: null }, TRIGGER_WHO_MODES.PLAYERS), false);
  assert.equal(canSetOffTrap(null, TRIGGER_WHO_MODES.ALL), false, "a token with no actor never counts");
  assert.equal(canSetOffTrap(monster), false, "player characters only is the default");
});

function regionHandler(canTriggerToken) {
  const calls = [];
  const handler = createRegionEventHandler({
    // The real relay pairs the GM's observation with the mover's request and resolves it.
    relay: {
      observe: (_key, _mover, resolve) => { calls.push("observe"); resolve(action => calls.push(["reply", action])); },
      request: async () => "resume"
    },
    controller: { async trigger({ onAccepted }) { calls.push("trigger"); onAccepted("resume"); }, addTarget: () => false },
    activeGM: () => ({ id: "gm" }), isActiveGM: () => true,
    combatFor: () => undefined, stopsMovement: () => false, onMissed: () => {},
    canTriggerToken
  });
  return { handler, calls };
}
const event = (name, token) => ({ name, user: { id: "gm", isSelf: true },
  data: { token: { ...token, pauseMovement: () => () => {} }, movement: { id: "m" } } });

test("a monster walking in does not set a trap off when the world says player characters only", async () => {
  const behavior = { uuid: "Scene.a.Region.r.RegionBehavior.b",
    system: { state: "hidden", fires: 0, trigger: { kind: "enter" }, reset: {}, effectArea: { mode: "triggerer" } } };
  const { handler, calls } = regionHandler(token => canSetOffTrap(token, TRIGGER_WHO_MODES.PLAYERS));
  await handler(behavior, event("tokenEnter", monster));
  assert.deepEqual(calls, [], "the monster is not a triggerer");
  await handler(behavior, event("tokenEnter", pc));
  assert.ok(calls.includes("trigger"), "the player character is");
  await handler(behavior, event("tokenTurnStart", monster));
  assert.equal(calls.filter(call => call === "trigger").length, 1, "turn start is filtered too");
  await handler(behavior, event("tokenTurnStart", pc));
  assert.equal(calls.filter(call => call === "trigger").length, 2);
});

test("with every creature allowed, the monster sets the trap off", async () => {
  const behavior = { uuid: "Scene.a.Region.r.RegionBehavior.b",
    system: { state: "hidden", fires: 0, trigger: { kind: "enter" }, reset: {}, effectArea: { mode: "triggerer" } } };
  const { handler, calls } = regionHandler(token => canSetOffTrap(token, TRIGGER_WHO_MODES.ALL));
  await handler(behavior, event("tokenEnter", monster));
  assert.ok(calls.includes("trigger"));
});

test("an Interact request from a monster's owner does not set the trap off", async () => {
  const region = { elevation: { bottom: -Infinity, top: Infinity }, includedInLevel: () => true,
    bounds: { left: 100, right: 200, top: 100, bottom: 200 }, behaviors: [] };
  const behavior = { uuid: "b", type: "trapwright.trap", region,
    system: { state: "hidden", trigger: { kind: "interact" }, detect: { range: 5 }, revealedTo: [], revealedAll: false } };
  region.behaviors = [behavior];
  // A monster nobody plays: the GM can still hand the HUD to a player, so the filter matters here.
  const token = { uuid: "Scene.a.Token.m", actor: { type: "npc", hasPlayerOwner: false, testUserPermission: () => true },
    elevation: 0, depth: 0, getCenterPoint: () => ({ x: 150, y: 150 }), testInsideRegion: () => true,
    parent: { regions: [region], dimensions: { distancePixels: 10 }, grid: { distance: 5 } } };
  const triggered = [];
  const execute = createTrapActions({
    isActiveGM: () => true, adapter: { rollCheck: async () => 10 },
    controller: { async trigger() { triggered.push("trigger"); return { accepted: true, results: [] }; } },
    onOutcome: () => {}, onResult: () => {},
    canTriggerToken: candidate => canSetOffTrap(candidate, TRIGGER_WHO_MODES.PLAYERS)
  });
  await execute({ token, user: { id: "owner", active: true }, action: "interact" });
  assert.deepEqual(triggered, []);
});

test("a door opened by a monster's owner does not set an interact trap off", async () => {
  const behavior = { uuid: "b", type: "trapwright.trap", disabled: false, system: { trigger: { kind: "interact" } } };
  const region = { behaviors: [behavior], polygonTree: { testPoint: () => true } };
  const scene = { grid: { size: 100 }, regions: [region] };
  const wall = { door: 1, c: [0, 0, 100, 0], parent: scene };
  const triggered = [];
  const onWallUpdate = createDoorTriggers({
    isActiveGM: () => true,
    controller: { async trigger() { triggered.push("trigger"); return { accepted: true, results: [] }; } },
    getUser: () => ({ id: "owner", isGM: false }),
    openState: 1,
    findToken: () => monster,
    canTriggerToken: token => canSetOffTrap(token, TRIGGER_WHO_MODES.PLAYERS)
  });
  await onWallUpdate(wall, { ds: 1 }, "owner");
  assert.deepEqual(triggered, []);
  const every = createDoorTriggers({
    isActiveGM: () => true,
    controller: { async trigger() { triggered.push("trigger"); return { accepted: true, results: [] }; } },
    getUser: () => ({ id: "owner", isGM: false }),
    openState: 1,
    findToken: () => monster,
    canTriggerToken: token => canSetOffTrap(token, TRIGGER_WHO_MODES.ALL)
  });
  await every(wall, { ds: 1 }, "owner");
  assert.deepEqual(triggered, ["trigger"]);
});
