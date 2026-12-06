import assert from "node:assert/strict";
import { test } from "node:test";
import { createRegionEventHandler, isTeleport } from "../src/controller/foundry-events.mjs";
import { createTrapRelay, TRAP_CHANNEL } from "../src/controller/socket.mjs";

function world(timeoutMs = 30) {
  const clients = new Map();
  function connect(id, controller, extra = {}) {
    const socket = {
      on(channel, receive) {
        assert.equal(channel, TRAP_CHANNEL);
        clients.set(id, receive);
      },
      emit(channel, message) {
        assert.equal(channel, TRAP_CHANNEL);
        for ( const [other, receive] of clients ) if ( other !== id ) receive(message);
      }
    };
    const relay = createTrapRelay({
      socket, getUserId: () => id, getActiveGMId: () => "gm", timeoutMs
    });
    const handler = createRegionEventHandler({
      relay, controller, activeGM: () => ({ id: "gm" }), isActiveGM: () => id === "gm",
      combatFor: () => undefined, stopsMovement: () => true, onMissed: () => {},
      movementActions: { walk: {}, displace: { teleport: true } }, ...extra
    });
    return { handler, relay, socket };
  }
  return { connect };
}

const behavior = {
  uuid: "Scene.s.Region.r.RegionBehavior.b",
  system: { state: "hidden", fires: 0, trigger: { kind: "enter" }, reset: {} }
};

test("player movement pauses locally and only the GM resolves the Foundry event", async () => {
  for ( const playerFirst of [false, true] ) {
    const calls = [];
    const { connect } = world();
    const gm = connect("gm", {
      async trigger({ behavior: trap, token, stopMovement, onAccepted }) {
        assert.equal(trap, behavior);
        assert.equal(token.uuid, "Scene.s.Token.t");
        assert.equal(stopMovement, true);
        calls.push("resolve");
        onAccepted("stop");
      }
    });
    const player = connect("player", { trigger: () => assert.fail("Player resolved trap") });
    const token = {
      uuid: "Scene.s.Token.t",
      actor: {},
      pauseMovement() {
        calls.push("pause");
        return () => calls.push("resume");
      },
      stopMovement() { calls.push("stop"); return true; }
    };
    const event = { name: "tokenEnter", data: { token, movement: { id: "move" } } };
    const observe = () => gm.handler(behavior, { ...event, user: { id: "player", isSelf: false } });
    if ( !playerFirst ) observe();
    const moving = player.handler(behavior, { ...event, user: { id: "player", isSelf: true } });
    if ( playerFirst ) observe();
    await moving;
    assert.deepEqual(calls, ["pause", "resolve", "stop"]);
  }
});

test("socket requests cannot resolve a trap without a matching GM event and mover", async () => {
  const { connect } = world(15);
  const gm = connect("gm");
  const other = connect("other");
  gm.relay.observe("authentic-event", "player", () => assert.fail("Wrong mover resolved trap"));
  assert.equal(await other.relay.request("authentic-event", "gm"), "timeout");
  assert.equal(await other.relay.request("made-up-event", "gm"), "timeout");
});

test("GM moves are delivered locally and an ordinary Region activation is ignored", async () => {
  const { connect } = world();
  const calls = [];
  const gm = connect("gm", { async trigger({ onAccepted }) {
    calls.push("resolve");
    onAccepted("resume");
  } });
  const token = {
    uuid: "Scene.s.Token.t",
    actor: {},
    pauseMovement: () => () => calls.push("resume")
  };
  const event = { name: "tokenEnter", user: { id: "gm", isSelf: true }, data: { token } };
  await gm.handler(behavior, event);
  assert.deepEqual(calls, []);
  await gm.handler(behavior, { ...event, data: { token, movement: { id: "move" } } });
  assert.deepEqual(calls, ["resolve", "resume"]);
});

test("teleports are skipped unless the world allows them, and then fire without a pause", async () => {
  assert.equal(isTeleport({ passed: { waypoints: [{ action: "walk" }, { action: "displace" }] } }, { displace: { teleport: true } }), true);
  assert.equal(isTeleport({ passed: { waypoints: [{ action: "walk" }] } }, { displace: { teleport: true } }), false);
  assert.equal(isTeleport(undefined, {}), false);
  for ( const allowed of [false, true] ) {
    const calls = [];
    const { connect } = world();
    const missed = [];
    const options = { teleportTriggers: () => allowed, onMissed: reason => missed.push(reason) };
    const player = connect("player", { trigger: () => assert.fail("Player resolved trap") }, options);
    const gmClient = connect("gm", { async trigger({ onAccepted }) { calls.push("resolve"); onAccepted("resume"); } }, options);
    // A teleport cannot be paused: pauseMovement returns nothing.
    const token = { uuid: "Scene.s.Token.t", actor: {}, pauseMovement: () => undefined };
    const movement = { id: "move", passed: { waypoints: [{ action: "displace" }] } };
    const event = { name: "tokenEnter", data: { token, movement } };
    gmClient.handler(behavior, { ...event, user: { id: "player", isSelf: false } });
    await player.handler(behavior, { ...event, user: { id: "player", isSelf: true } });
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.deepEqual(calls, allowed ? ["resolve"] : [], `teleportTriggers ${allowed}`);
    if ( !allowed ) assert.ok(missed.includes("teleport"));
  }
});
