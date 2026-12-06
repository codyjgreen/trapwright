import assert from "node:assert/strict";
import { test } from "node:test";
import { markerState } from "../src/ui/markers.mjs";

test("trap markers respect Region visibility and individual trap reveals", () => {
  const trap = { type: "trapwright.trap", system: { state: "spent", revealedTo: ["owner"] } };
  const secret = { type: "trapwright.trap", system: { state: "hidden", revealedTo: [] } };
  const region = { object: { isVisible: true }, behaviors: { contents: [secret, trap] } };
  assert.equal(markerState(region, { id: "owner" }), "spent");
  assert.equal(markerState(region, { id: "outsider" }), undefined);
  assert.equal(markerState(region, { isGM: true }), "hidden");
  trap.system.revealedAll = true;
  assert.equal(markerState(region, { id: "outsider" }), "spent");
  region.object.isVisible = false;
  assert.equal(markerState(region, { id: "owner" }), undefined);
});
