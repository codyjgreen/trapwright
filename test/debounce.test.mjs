import assert from "node:assert/strict";
import { test } from "node:test";
import { debounce } from "../src/ui/debounce.mjs";

test("a burst of updates renders once", async () => {
  const calls = [];
  const run = debounce(value => calls.push(value), 5);
  for ( let i = 0; i < 151; i++ ) run(i);
  assert.deepEqual(calls, [], "nothing yet");
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(calls, [150], "one render with the last value");
  run.cancel();
  run(1);
  run.cancel();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(calls, [150], "a cancelled render does not run");
});
