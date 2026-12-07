import assert from "node:assert/strict";
import { test } from "node:test";
import { handleTrapEntry } from "../src/controller/movement.mjs";
import { snapStoppedToken } from "../src/controller/movement.mjs";

function mover() {
  const calls = [];
  const token = {
    pauseMovement() {
      calls.push("pause");
      return async () => { calls.push("resume"); };
    },
    stopMovement() {
      calls.push("stop");
      return true;
    }
  };
  return { token, calls };
}

test("moving token pauses locally before requesting the active GM and stops on approval", async () => {
  const { token, calls } = mover();
  const gm = { id: "gm" };
  await handleTrapEntry({
    token,
    movement: { id: "move" },
    activeGM: gm,
    async request(user) {
      assert.equal(user, gm);
      calls.push("request");
      return "stop";
    }
  });
  assert.deepEqual(calls, ["pause", "request", "stop"]);
});

test("timeouts and transport failures resume movement", async () => {
  for ( const reason of ["timeout", "error"] ) {
    const { token, calls } = mover();
    await handleTrapEntry({
      token,
      movement: {},
      activeGM: { id: "gm" },
      request: async () => {
        if ( reason === "error" ) throw new Error("socket disconnected");
        return new Promise(() => {});
      },
      onMissed: value => calls.push(value),
      timeoutMs: 1
    });
    assert.deepEqual(calls, ["pause", "resume", reason]);
  }
});

test("a region change or an absent GM never pauses the token", async () => {
  const { token, calls } = mover();
  const request = () => assert.fail("GM request sent");
  await handleTrapEntry({ token, request });
  await handleTrapEntry({ token, movement: {}, request, onMissed: value => calls.push(value) });
  assert.deepEqual(calls, ["noGM"]);
});

test("a move that cannot be paused still asks the GM, so the trap fires", async () => {
  const calls = [];
  const token = { pauseMovement: () => undefined, stopMovement: () => assert.fail("stopped") };
  await handleTrapEntry({ token, movement: {}, activeGM: { id: "gm" }, request: async () => { calls.push("request"); return "resume"; } });
  assert.deepEqual(calls, ["request"]);
});

test("a stopped token is put back on the grid", async () => {
  // QA: a token halted by "Stop movement" stopped 1 px inside the region edge (y=1949 instead of 1900).
  const updates = [];
  const token = {
    x: 571, y: 1949,
    parent: { grid: { size: 100 } },
    async update(changes) { updates.push(changes); Object.assign(this, changes); }
  };
  assert.equal(await snapStoppedToken(token), true);
  assert.deepEqual(updates, [{ x: 600, y: 1900 }]);
  assert.deepEqual({ x: token.x, y: token.y }, { x: 600, y: 1900 });
});

test("a token already on the grid is left alone, and an unknown grid size is not a failure", async () => {
  const updates = [];
  const onGrid = { x: 200, y: 300, parent: { grid: { size: 100 } }, async update(c) { updates.push(c); } };
  assert.equal(await snapStoppedToken(onGrid), false);
  const noGrid = { x: 571, y: 1949, parent: {}, update: () => assert.fail("updated without a grid") };
  assert.equal(await snapStoppedToken(noGrid), false);
  assert.deepEqual(updates, []);
});

test("stopping a move snaps the token before the mover resumes", async () => {
  const calls = [];
  const token = {
    x: 571, y: 1949,
    parent: { grid: { size: 100 } },
    pauseMovement() { calls.push("pause"); return async () => calls.push("resume"); },
    stopMovement() { calls.push("stop"); return true; },
    async update(changes) { calls.push(["update", changes.x, changes.y]); }
  };
  await handleTrapEntry({ token, movement: { id: "move" }, activeGM: { id: "gm" }, request: async () => "stop" });
  assert.deepEqual(calls, ["pause", "stop", ["update", 600, 1900]]);
});
