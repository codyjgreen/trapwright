import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";
import { installToolbar, TOOL_NAMES } from "../src/toolbar.mjs";

/** A Hooks stand-in that records what was registered and when. */
function hooksStub() {
  const registered = [];
  return {
    registered,
    on: (hook, fn) => { registered.push(hook); return fn; },
    once: hook => { registered.push(hook); }
  };
}

test("the premium toolbar tools are registered before the core announces it is ready", () => {
  const hooks = hooksStub();
  installToolbar({ hooks, isGM: () => true, api: { id: "api" } });
  // The scene controls are built from every hook registered by the time Foundry asks for them,
  // so registering inside "trapwright.ready" (after the presets load) misses the first build.
  assert.deepEqual(hooks.registered, ["getSceneControlButtons"]);
});

test("every premium tool appears on the Regions control, and only for the GM", () => {
  const hooks = hooksStub();
  installToolbar({ hooks, isGM: () => true, api: {} });
  const hook = hooks.on;
  const listener = hooksStub();
  // Re-install against a recording Hooks so the listener can be invoked.
  const installed = installToolbar({ hooks: { on: (_hook, fn) => { listener.registered.push(fn); } }, isGM: () => true, api: {} });
  assert.equal(typeof hook, "function");
  assert.equal(installed, undefined);

  const controls = { regions: { tools: {} } };
  for ( const fn of listener.registered ) fn(controls);
  assert.deepEqual(Object.keys(controls.regions.tools).sort(), [...TOOL_NAMES].sort());
  for ( const name of TOOL_NAMES ) {
    assert.equal(controls.regions.tools[name].button, true, name);
    assert.equal(typeof controls.regions.tools[name].onChange, "function", name);
  }

  const player = { regions: { tools: {} } };
  installToolbar({ hooks: { on: (_hook, fn) => fn(player) }, isGM: () => false, api: {} });
  assert.deepEqual(Object.keys(player.regions.tools), []);
});

test("a tool pressed before the presets finish loading does not throw", () => {
  const calls = [];
  let api;
  const hooks = { on: (_hook, fn) => { hooks.listener = fn; } };
  installToolbar({ hooks, isGM: () => true, api: () => api,
    open: { generator: a => calls.push(["generator", a]), chest: a => calls.push(["chest", a]), constellation: a => calls.push(["constellation", a]) } });
  const controls = { regions: { tools: {} } };
  hooks.listener(controls);
  for ( const name of TOOL_NAMES ) controls.regions.tools[name].onChange();
  assert.deepEqual(calls, []);
  api = { ready: true };
  for ( const name of TOOL_NAMES ) controls.regions.tools[name].onChange();
  assert.deepEqual(calls.map(([kind]) => kind), ["generator", "chest", "constellation"]);
});
