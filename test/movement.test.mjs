import assert from "node:assert/strict";
import { test } from "node:test";
import { handleTrapEntry } from "../src/controller/movement.mjs";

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
