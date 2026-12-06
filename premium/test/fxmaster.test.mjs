import assert from "node:assert/strict";
import { test } from "node:test";
import { createFxMasterPlayer, FXMASTER_EFFECTS, particleBehaviorData } from "../src/fxmaster.mjs";

test("FX Master behavior data names fields the way FX Master stores them", () => {
  const data = particleBehaviorData("sun-king.mummy-dust");
  assert.equal(data.type, "fxmaster.particleEffectsRegion");
  assert.deepEqual(data.system, { events: [], fog_enabled: true, fog_tint_apply: true, fog_tint: "#6fae4a", fog_density: 0.15 });
  assert.equal(data.flags["trapwright-premium"].temporary, true);
  assert.equal(particleBehaviorData("original.alarm-tripwire"), null);
  for ( const [id, effect] of Object.entries(FXMASTER_EFFECTS) ) {
    assert.ok(["embers", "fog", "spiders"].includes(effect.type), id);
  }
});

test("particles are added to the trap's region and removed afterwards", async () => {
  const behaviors = new Map();
  const region = {
    behaviors: { has: id => behaviors.has(id) },
    async createEmbeddedDocuments(_type, [data]) {
      const doc = { id: "fx1", data, async delete() { behaviors.delete("fx1"); } };
      behaviors.set("fx1", doc);
      return [doc];
    }
  };
  let waited = 0;
  const play = createFxMasterPlayer({ isActive: () => true, durationMs: 50, wait: async ms => { waited = ms; assert.ok(behaviors.has("fx1")); } });
  assert.equal(await play({ region, system: { presetId: "srd.fire-casting-statue" } }), true);
  assert.equal(waited, 50);
  assert.equal(behaviors.size, 0, "removed after the effect");
  assert.equal(await play({ region, system: { presetId: "original.slick-floor" } }), false);
  const off = createFxMasterPlayer({ isActive: () => false });
  assert.equal(await off({ region, system: { presetId: "srd.fire-casting-statue" } }), false);
});

test("darts are thrown from two squares beside the trap towards the target", async () => {
  const { launchPoint } = await import("../src/fx-curated.mjs");
  const region = { parent: { grid: { size: 150 } }, bounds: { x: 1000, y: 500, width: 300, height: 300, center: { x: 1150, y: 650 } } };
  assert.deepEqual(launchPoint(region, { object: { center: { x: 1150, y: 640 } } }), { x: 700, y: 640 });
});
