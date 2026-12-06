import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "./helpers/foundry-stub.mjs";
import { CHEST_IMAGES, chestTileData, createChestHandler, nearbyChests, OPEN_ALPHA } from "../src/chests.mjs";

const M = "trapwright-premium";
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url)));
const tile = (x, y, chest = { trapUuid: "T", open: false }, extra = {}) => ({ x, y, width: 100, height: 100, hidden: false, flags: { [M]: { chest } }, ...extra });
const token = (x, y) => ({ x, y, width: 1, height: 1 });

test("only closed, visible chests touching or next to the token are in reach", () => {
  const near = tile(200, 100);         // right next to a token at 100,100
  const diagonal = tile(200, 200);
  const far = tile(400, 100);
  const open = tile(0, 100, { open: true });
  const hidden = tile(100, 200, undefined, { hidden: true });
  const plain = { x: 100, y: 0, width: 100, height: 100, flags: {} };
  const found = nearbyChests(token(100, 100), [near, diagonal, far, open, hidden, plain], { moduleId: M, gridSize: 100 });
  assert.deepEqual(found, [near, diagonal]);
});

test("chest tiles are one square, visible, and remember their trap", () => {
  const data = chestTileData({ x: 300, y: 400, gridSize: 100, moduleId: M, trapUuid: "Trap", name: "Needle" });
  assert.deepEqual([data.x, data.y, data.width, data.height, data.hidden], [300, 400, 100, 100, false]);
  assert.equal(data.texture.src, CHEST_IMAGES[0]);
  assert.deepEqual(data.flags[M].chest, { trapUuid: "Trap", open: false, name: "Needle" });
  for ( const key of ["Title", "Trap", "Open", "Requested", "Outcome.opened", "Outcome.triggered", "ClickToPlace"] ) {
    assert.ok(lang[`TRAPWRIGHT_PREMIUM.Chest.${key}`], key);
  }
});

function setup({ state = "hidden", gm = true } = {}) {
  const scene = { grid: { size: 100 } };
  const calls = [];
  const chestTile = {
    ...tile(200, 100), parent: scene,
    getFlag: (_m, key) => chestTile.flags[M][key],
    async update(changes) {
      calls.push(["update", changes]);
      if ( changes[`flags.${M}.chest.open`] ) chestTile.flags[M].chest = { ...chestTile.flags[M].chest, open: true };
    }
  };
  const trap = { system: { state } };
  const owner = { id: "u", isGM: false };
  const tok = { ...token(100, 100), parent: scene, actor: { testUserPermission: user => user === owner } };
  const open = createChestHandler({
    isActiveGM: () => gm, moduleId: M, resolve: async () => trap,
    api: { trigger: async (t, options) => calls.push(["trigger", t, options.token]) },
    notify: outcome => calls.push(["notify", outcome])
  });
  return { open, chestTile, tok, owner, trap, calls };
}

test("opening an armed chest sets off its trap once and marks it open", async () => {
  const { open, chestTile, tok, owner, trap, calls } = setup();
  assert.equal(await open({ token: tok, tile: chestTile, user: owner }), "triggered");
  assert.deepEqual(calls[0], ["update", { alpha: OPEN_ALPHA, [`flags.${M}.chest.open`]: true }]);
  assert.deepEqual(calls[1], ["trigger", trap, tok]);
  assert.equal(await open({ token: tok, tile: chestTile, user: owner }), "already-open");
  assert.equal(calls.filter(c => c[0] === "trigger").length, 1);
});

test("disarmed chests just open; strangers, distant tokens and other clients are refused", async () => {
  let s = setup({ state: "disarmed" });
  assert.equal(await s.open({ token: s.tok, tile: s.chestTile, user: s.owner }), "opened");
  assert.ok(!s.calls.some(c => c[0] === "trigger"));
  s = setup();
  assert.equal(await s.open({ token: s.tok, tile: s.chestTile, user: { isGM: false } }), "not-owner");
  s = setup();
  assert.equal(await s.open({ token: { ...s.tok, x: 600 }, tile: s.chestTile, user: s.owner }), "too-far");
  s = setup({ gm: false });
  assert.equal(await s.open({ token: s.tok, tile: s.chestTile, user: s.owner }), "not-gm");
  assert.equal(s.calls.length, 0);
});
