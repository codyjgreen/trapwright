import assert from "node:assert/strict";
import { test } from "node:test";
import { createTrapController } from "../src/controller/trap-controller.mjs";

/** A hidden trap that "owner" can spot with a passive check, and a controller in the given notice mode. */
function setup(mode) {
  const trap = {
    state: "hidden", revealedAll: false, revealedTo: [],
    detect: { passive: true, range: 10, dc: 14, skill: "prc", action: "search" }
  };
  const calls = { reveals: [], writes: [], notices: [], sightings: [] };
  const behavior = {
    uuid: "Scene.a.Region.r.RegionBehavior.b",
    region: { uuid: "Scene.a.Region.r" },
    type: "trapwright.trap",
    system: { get state() { return trap.state; }, toObject: () => structuredClone(trap) },
    async update(changes) {
      calls.writes.push(changes);
      for ( const [key, value] of Object.entries(changes) ) trap[key.slice("system.".length)] = value;
    }
  };
  const controller = createTrapController({
    isActiveGM: () => true,
    noticeMode: () => mode,
    revealRegion: async (_behavior, next) => { calls.reveals.push({ revealedAll: next.revealedAll, revealedTo: next.revealedTo }); },
    onNotice: async (_behavior, _token, recipients) => { calls.notices.push(recipients); },
    onSighting: async (_behavior, token, userIds, event) => { calls.sightings.push({ token: token.name, userIds, event }); }
  });
  const token = { name: "Pocket" };
  const spot = () => controller.notice({ behavior, token, userIds: ["owner"], event: { type: "passiveCheck", total: 16, distance: 5 } });
  return { trap, calls, behavior, controller, spot };
}

test("Ask me first: the GM is told, and the trap stays hidden from everyone", async () => {
  const { trap, calls, spot } = setup("ask");
  const result = await spot();
  assert.deepEqual(result, ["owner"], "the caller still learns that someone spotted it");
  assert.equal(trap.state, "hidden");
  assert.deepEqual(trap.revealedTo, []);
  assert.deepEqual(calls.reveals, [], "the Region's visibility is not touched");
  assert.deepEqual(calls.notices, [], "the player is not told");
  assert.deepEqual(calls.sightings, [{ token: "Pocket", userIds: ["owner"], event: { type: "passiveCheck", total: 16, distance: 5 } }]);
});

test("Ask me first: walking about near the same trap asks the GM only once per player", async () => {
  const { calls, spot } = setup("ask");
  await spot();
  await spot();
  await spot();
  assert.equal(calls.sightings.length, 1);
});

test("Ask me first: after the GM hides the trap again, a new sighting asks again", async () => {
  const { calls, spot, controller, behavior } = setup("ask");
  await spot();
  await controller.show(behavior, ["owner"]);
  await controller.manage(behavior, "hide");
  await spot();
  assert.equal(calls.sightings.length, 2);
});

test("The GM's Show button reveals the trap to the players who spotted it, and tells them", async () => {
  const { trap, calls, spot, controller, behavior } = setup("ask");
  await spot();
  assert.equal(await controller.show(behavior, ["owner"], { token: { name: "Pocket" } }), true);
  assert.equal(trap.state, "revealed");
  assert.deepEqual(trap.revealedTo, ["owner"]);
  assert.equal(trap.revealedAll, false);
  assert.deepEqual(calls.reveals.at(-1), { revealedAll: false, revealedTo: ["owner"] });
  assert.deepEqual(calls.notices, [["owner"]]);
});

test("The GM's Show to everyone button reveals the trap to all players", async () => {
  const { trap, spot, controller, behavior } = setup("ask");
  await spot();
  assert.equal(await controller.show(behavior, "all", { token: { name: "Pocket" }, userIds: ["owner"] }), true);
  assert.equal(trap.state, "revealed");
  assert.equal(trap.revealedAll, true);
});

test("Show does nothing to a trap that has already gone off or been disarmed", async () => {
  const { trap, controller, behavior } = setup("ask");
  trap.state = "spent";
  assert.equal(await controller.show(behavior, ["owner"]), false);
  assert.deepEqual(trap.revealedTo, []);
});

test("Show it to whoever spotted it: today's behaviour, no question for the GM", async () => {
  const { trap, calls, spot } = setup("finder");
  await spot();
  assert.equal(trap.state, "revealed");
  assert.deepEqual(trap.revealedTo, ["owner"]);
  assert.equal(trap.revealedAll, false);
  assert.deepEqual(calls.notices, [["owner"]]);
  assert.deepEqual(calls.sightings, []);
});

test("Show it to everyone: the first sighting reveals the trap to all players", async () => {
  const { trap, calls, spot } = setup("everyone");
  await spot();
  assert.equal(trap.state, "revealed");
  assert.equal(trap.revealedAll, true);
  assert.deepEqual(calls.reveals.at(-1).revealedAll, true);
  assert.deepEqual(calls.notices, [["owner"]], "the spotter still gets the message");
});
