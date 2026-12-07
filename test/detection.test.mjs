import assert from "node:assert/strict";
import { test } from "node:test";
import { createPassiveDetection, distanceToTrap } from "../src/controller/detection.mjs";
import { createTrapController } from "../src/controller/trap-controller.mjs";
import { revealTrapRegion } from "../src/controller/visibility.mjs";

function scene() {
  const region = {
    uuid: "Scene.a.Region.b",
    elevation: { bottom: -Infinity, top: Infinity },
    includedInLevel: level => level === "ground",
    bounds: { left: 100, right: 200, top: 100, bottom: 200 },
    polygons: [{ points: [100, 100, 200, 100, 200, 200, 100, 200] }],
    ownership: {},
    behaviors: []
  };
  const token = {
    actor: {},
    level: "ground",
    elevation: 0,
    depth: 0,
    getCenterPoint: ({x = 60, y = 150} = {}) => ({ x, y }),
    testInsideRegion: () => false,
    parent: { regions: [region], dimensions: { distancePixels: 10 }, grid: { distance: 5 } }
  };
  return { token, region };
}

test("nearby detection respects polygon edges, scene units, levels, and elevation", () => {
  const { token, region } = scene();
  assert.equal(distanceToTrap(token, region, 4), 4);
  assert.equal(distanceToTrap(token, region, 3), Infinity);
  assert.equal(distanceToTrap(token, region, 3, { x: 80 }), 2);
  assert.equal(distanceToTrap({ ...token, level: "other" }, region, 10), Infinity);
  region.elevation = { bottom: 20, top: 30 };
  assert.equal(distanceToTrap(token, region, 10), Infinity);
  assert.equal(distanceToTrap({ ...token, elevation: 30 }, region, 10), Infinity);
  region.elevation.topInclusive = true;
  assert.equal(distanceToTrap({ ...token, elevation: 30 }, region, 10), 4);
});

test("a passive check reads each skill once and reveals only to owners who haven't seen it", async () => {
  const { token, region } = scene();
  const trap = { state: "hidden", detect: { passive: true, skill: "prc", dc: 14, range: 5 },
    revealedTo: ["seen"], revealedAll: false };
  const behavior = { type: "trapwright.trap", system: trap };
  region.behaviors = [behavior, { ...behavior, system: { ...trap, detect: { ...trap.detect, dc: 16 } } }];
  const notices = [];
  let reads = 0;
  const check = createPassiveDetection({
    isActiveGM: () => true, getOwners: () => [{ id: "seen" }, { id: "owner" }],
    adapter: { getPassive() { reads++; return 15; } },
    controller: { async notice(request) { notices.push(request); } }
  });
  await check(token);
  assert.equal(reads, 1);
  assert.deepEqual(notices, [{ behavior, token, userIds: ["owner"], event: { type: "passiveCheck", total: 15, distance: 4 } }]);
});

test("the GM writes selective Region visibility and only whispers after saving the reveal", async t => {
  const prior = globalThis.CONST;
  t.after(() => { globalThis.CONST = prior; });
  globalThis.CONST = {
    REGION_VISIBILITY: { OBSERVER: 3, ALWAYS: 2 },
    DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, OBSERVER: 2 }
  };
  const { token, region } = scene();
  const calls = [];
  region.update = async changes => { calls.push(changes); };
  const trap = { state: "hidden", revealedAll: false, revealedTo: [], detect: { passive: true, range: 5, dc: 14 } };
  const behavior = { uuid: region.uuid + ".RegionBehavior.c", region, type: "trapwright.trap",
    system: { get state() { return trap.state; }, toObject: () => structuredClone(trap) },
    async update(changes) { calls.push(changes); }
  };
  region.behaviors = [behavior, { type: "trapwright.trap", system: { revealedTo: ["other"], revealedAll: false } }];
  const controller = createTrapController({ isActiveGM: () => true, revealRegion: revealTrapRegion,
    async onNotice(_behavior, _token, recipients) { calls.push(recipients); }
  });
  await controller.notice({ behavior, token, userIds: ["owner"], event: { type: "passiveCheck", total: 15, distance: 4 } });
  assert.deepEqual(calls, [
    { visibility: 3, ownership: { default: 0, owner: 2, other: 2 } },
    { "system.revealedTo": ["owner"], "system.state": "revealed" },
    ["owner"]
  ]);
});
test("a token moved by the GM, or one that is already inside a spent trap, notices nothing", async () => {
  // QA: passive detection whispered "X notices Trap" on GM staging and after the trap had fired.
  const { token, region } = scene();
  const trap = { state: "hidden", detect: { passive: true, skill: "prc", dc: 14, range: 5 }, revealedTo: [], revealedAll: false };
  region.behaviors = [{ type: "trapwright.trap", system: trap }];
  const notices = [];
  const check = createPassiveDetection({
    isActiveGM: () => true, getOwners: () => [{ id: "owner" }],
    adapter: { getPassive: () => 20 },
    controller: { async notice(request) { notices.push(request); } }
  });
  await check(token, {}, { byGM: true });
  assert.deepEqual(notices, [], "the GM staging a token is not a player noticing a trap");
  trap.state = "spent";
  await check(token, {});
  assert.deepEqual(notices, [], "a trap that has already gone off is not noticed");
  trap.state = "hidden";
  await check(token, {});
  assert.equal(notices.length, 1);
});

test("a wall between the token and the trap stops passive spotting", async () => {
  const { token, region } = scene();
  const trap = { state: "hidden", detect: { passive: true, skill: "prc", dc: 14, range: 5 }, revealedTo: [], revealedAll: false };
  region.behaviors = [{ type: "trapwright.trap", system: trap }];
  const notices = [];
  const asked = [];
  const check = createPassiveDetection({
    isActiveGM: () => true, getOwners: () => [{ id: "owner" }],
    adapter: { getPassive: () => 20 },
    controller: { async notice(request) { notices.push(request); } },
    canSee: (origin, candidate) => { asked.push([origin, candidate]); return false; }
  });
  await check(token, {});
  assert.deepEqual(notices, [], "the trap is behind a wall");
  assert.deepEqual(asked, [[{ x: 60, y: 150 }, region]], "the token's centre is tested against the trap's Region");
  // The same trap, seen through an open door.
  const open = createPassiveDetection({
    isActiveGM: () => true, getOwners: () => [{ id: "owner" }],
    adapter: { getPassive: () => 20 },
    controller: { async notice(request) { notices.push(request); } },
    canSee: () => true
  });
  await open(token, {});
  assert.equal(notices.length, 1);
});

test("walls are only consulted for a trap that is in range and could be noticed", async () => {
  const { token, region } = scene();
  const trap = { state: "hidden", detect: { passive: true, skill: "prc", dc: 14, range: 5 }, revealedTo: [], revealedAll: false };
  region.behaviors = [{ type: "trapwright.trap", system: trap }];
  let asked = 0;
  const check = createPassiveDetection({
    isActiveGM: () => true, getOwners: () => [{ id: "owner" }],
    adapter: { getPassive: () => 5 },
    controller: { async notice() {} },
    canSee: () => { asked++; return true; }
  });
  await check(token, {});
  assert.equal(asked, 0, "a passive score below the DC never reaches the wall test");
});

