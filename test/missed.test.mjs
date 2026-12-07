import assert from "node:assert/strict";
import { test } from "node:test";
import { MISSED_KEY, missedTriggerMessage, planCatchUp, unhandledMissed } from "../src/controller/missed.mjs";

test("a missed trigger is recorded as a whisper only the GM sees", () => {
  const message = missedTriggerMessage({
    behavior: { uuid: "Scene.a.Region.pit.RegionBehavior.b" },
    token: { uuid: "Scene.a.Token.pocket" },
    reason: "noGM", gmIds: ["gm1"], now: 1000
  });
  assert.deepEqual(message.whisper, ["gm1"]);
  assert.deepEqual(message.flags.trapwright[MISSED_KEY], {
    behavior: "Scene.a.Region.pit.RegionBehavior.b", token: "Scene.a.Token.pocket", reason: "noGM", at: 1000, handled: false
  });
});

test("only unhandled records are picked up from chat", () => {
  const record = (handled, uuid) => ({ flags: { trapwright: { [MISSED_KEY]: { behavior: "B", token: uuid, handled } } } });
  const messages = [record(false, "t1"), record(true, "t2"), { flags: {} }, { flags: { trapwright: {} } }, record(false, "t3")];
  assert.deepEqual(unhandledMissed(messages).map(r => r.token), ["t1", "t3"]);
  assert.equal(unhandledMissed(messages)[0].message, messages[0]);
});

test("a creature still standing in the trap is fired on, the rest are reported to the GM", () => {
  // QA: Pocket walked into an armed Spiked Pit with no GM online and nothing happened, with no
  // catch-up when the GM came back.
  const records = [
    { behavior: "pit", token: "pocket", at: 1 },
    { behavior: "pit", token: "gone", at: 2 },
    { behavior: "pit", token: "left", at: 3 },
    { behavior: "spent", token: "nyx", at: 4 }
  ];
  const tokens = { pocket: { uuid: "pocket", actor: {} }, left: { uuid: "left", actor: {} }, nyx: { uuid: "nyx", actor: {} } };
  const plan = planCatchUp(records, {
    findBehavior: uuid => ({ uuid, system: { state: uuid === "spent" ? "spent" : "hidden" } }),
    findToken: uuid => tokens[uuid] ?? null,
    isInside: (behavior, token) => token.uuid !== "left",
    canTrigger: behavior => behavior.system.state !== "spent"
  });
  assert.deepEqual(plan.fire.map(entry => entry.token.uuid), ["pocket"]);
  assert.deepEqual(plan.report.map(entry => [entry.record.token, entry.reason]), [["gone", "gone"], ["left", "left"], ["nyx", "notArmed"]]);
});
