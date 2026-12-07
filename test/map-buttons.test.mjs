import assert from "node:assert/strict";
import { test } from "node:test";
import { mapButtons } from "../src/ui/map-buttons-model.mjs";

// Echo the key and data so the tests read the decisions, not the English.
const t = (key, data) => (data ? `${key} ${JSON.stringify(data)}` : key);
const trap = (overrides = {}) => ({
  state: "hidden", revealedAll: false, revealedTo: [], effectArea: { mode: "triggerer" },
  detect: { skill: "prc", dc: 14 }, disarm: { kind: "check", tool: "thief", dc: 15 }, ...overrides
});

test("a hidden, armed trap offers show, switch off, set off and edit", () => {
  const buttons = mapButtons("Hidden Pit", trap(), { format: t, names: () => [] });
  assert.deepEqual(buttons.map(b => b.action), ["visibility", "power", "trigger", "edit"]);
  assert.equal(buttons[0].operation, "reveal");
  assert.equal(buttons[0].active, false, "not lit: players can't see it");
  assert.match(buttons[0].tooltip, /Hidden\.Tooltip/);
  assert.equal(buttons[1].operation, "disarm");
  assert.match(buttons[2].tooltip, /Trigger\.token/, "a single-target trap needs a selected token");
});

test("a trap everyone can see is lit, and the eye hides it", () => {
  const [eye] = mapButtons("Pit", trap({ state: "revealed", revealedAll: true }), { format: t, names: () => [] });
  assert.equal(eye.active, true);
  assert.equal(eye.operation, "hide");
  assert.match(eye.tooltip, /Visible\.Tooltip/);
});

test("a trap some players found names them, and the eye shows it to everyone", () => {
  const [eye] = mapButtons("Pit", trap({ state: "revealed", revealedTo: ["a", "b"] }), {
    format: t, names: ids => ids.map(id => id.toUpperCase())
  });
  assert.equal(eye.operation, "reveal");
  assert.equal(eye.active, true);
  assert.match(eye.tooltip, /"names":"A, B"/);
});

test("a disarmed trap's power button arms it, a spent one resets it", () => {
  assert.equal(mapButtons("Pit", trap({ state: "disarmed" }), { format: t, names: () => [] })[1].operation, "arm");
  assert.equal(mapButtons("Pit", trap({ state: "spent" }), { format: t, names: () => [] })[1].operation, "reset");
});

test("an area trap is set off on everyone inside, without a selected token", () => {
  const buttons = mapButtons("Gas", trap({ effectArea: { mode: "trigger" } }), { format: t, names: () => [] });
  assert.match(buttons[2].tooltip, /Trigger\.area/);
});

test("a trap that is going off right now offers nothing but edit", () => {
  const buttons = mapButtons("Pit", trap({ state: "triggered" }), { format: t, names: () => [] });
  assert.deepEqual(buttons.map(b => [b.action, Boolean(b.disabled)]), [
    ["visibility", true], ["power", true], ["trigger", true], ["edit", false]
  ]);
});
