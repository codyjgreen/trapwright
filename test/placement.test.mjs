import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createPresetRegistry } from "../src/core/presets.mjs";
import { placeTrap, trapRegionData } from "../src/region/placement.mjs";

const starter = JSON.parse(readFileSync(new URL("../presets/original/slick-floor.json", import.meta.url)));

test("the shared registry validates batches atomically and isolates registered data", () => {
  const registry = createPresetRegistry();
  const extension = { ...structuredClone(starter), id: "extension.trap" };
  assert.throws(() => registry.registerPresets("Extension", [extension, { id: "malformed" }]), TypeError);
  assert.equal(registry.get(extension.id), undefined);
  registry.registerPresets("Trapwright", [starter]);
  registry.registerPresets("Extension", [extension]);
  assert.throws(() => registry.registerPresets("Extension", [extension]), /Duplicate/);
  const retrieved = registry.get(starter.id);
  assert.equal(retrieved.pack, "Trapwright");
  retrieved.save.dc = 99;
  assert.equal(registry.get(starter.id).save.dc, starter.save.dc);
});

test("placement builds a single hidden Region with a scaled trap and the requested dimensions", async t => {
  const previous = globalThis.CONST;
  t.after(() => { globalThis.CONST = previous; });
  globalThis.CONST = { REGION_VISIBILITY: { GAMEMASTER: 1 } };
  const writes = [];
  const scene = {
    grid: { size: 100 },
    async createEmbeddedDocuments(...data) {
      writes.push(data);
      return [{ id: "region" }];
    }
  };
  const result = await placeTrap(scene, starter, { x: 300, y: 500, w: 3, level: 9, levelId: "upper" });
  assert.deepEqual(result, { id: "region" });
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], "Region");
  const [data] = writes[0][1];
  assert.equal(data.visibility, 1);
  assert.deepEqual(data.levels, ["upper"]);
  assert.deepEqual(data.shapes, [{ type: "rectangle", x: 300, y: 500, width: 300, height: 200, anchorX: 0, anchorY: 0 }]);
  assert.equal(data.behaviors[0].type, "trapwright.trap");
  assert.equal(data.behaviors[0].system.presetId, starter.id);
  assert.deepEqual(data.behaviors[0].system.save, { ability: "dex", dc: 14, onSuccess: "negate" });
  assert.throws(() => trapRegionData(starter, { gridSize: 100, h: -3 }), RangeError);
});

test("drawn rectangles normalize drag direction and convert pixels to grid dimensions", async () => {
  const { rectangleFromPoints } = await import("../src/ui/draw-placement.mjs");
  assert.deepEqual(rectangleFromPoints({ x: 500, y: 450 }, { x: 200, y: 250 }, 100),
    { x: 200, y: 250, w: 3, h: 2 });
  assert.equal(rectangleFromPoints({ x: 200, y: 250 }, { x: 200, y: 400 }, 100), undefined);
});
