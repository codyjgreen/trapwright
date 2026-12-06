import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { createSaveRequests } from "../src/controller/save-requests.mjs";

const actor = { uuid: "Actor.character" };
const owner = { id: "player" };

function service({ mode = "ask", timeout = 1000 } = {}) {
  const prompts = [];
  const deleted = [];
  const gmRolls = [];
  const saves = createSaveRequests({
    isActiveGM: () => true, mode: () => mode, timeoutMs: () => timeout,
    findOwner: () => owner,
    async createRequest(...args) {
      prompts.push(args);
      const id = `request-${prompts.length}`;
      return { id, async delete() { deleted.push(id); } };
    },
    async rollSave(...args) { gmRolls.push(args); return 7; },
    onError: error => assert.fail(error)
  });
  return { saves, prompts, deleted, gmRolls };
}

function result(requestId, { actorUuid = actor.uuid, user = owner.id, total = 16 } = {}) {
  return { getFlag: () => ({ requestId, actorUuid }), author: { id: user }, rolls: [{ total }] };
}

test("only the matching dnd5e request, actor and owner can supply a save", async () => {
  const { saves, gmRolls } = service();
  const pending = saves.request(actor, "dex", 15);
  await setImmediate();
  saves.accept(result("other"), owner.id);
  saves.accept(result("request-1", { actorUuid: "Actor.other" }), owner.id);
  saves.accept(result("request-1", { user: "other" }), "other");
  saves.accept(result("request-1"), "other");
  saves.accept(result("request-1", { total: 19 }), owner.id);
  assert.equal(await pending, 19);
  assert.deepEqual(gmRolls, []);
});

test("multiple saves for one actor use distinct sequential prompts", async () => {
  const { saves, prompts } = service();
  const first = saves.request(actor, "dex", 15);
  const second = saves.request(actor, "wis", 14);
  await setImmediate();
  assert.deepEqual(prompts, [[actor, owner, "dex", 15]]);
  saves.accept(result("request-1"), owner.id);
  await first;
  await setImmediate();
  assert.deepEqual(prompts.at(-1), [actor, owner, "wis", 14]);
  saves.accept(result("request-2", { total: 18 }), owner.id);
  assert.equal(await second, 18);
});

test("expired prompts are retired and automatic mode skips them", async () => {
  const timed = service({ timeout: 1 });
  assert.equal(await timed.saves.request(actor, "dex", 15), 7);
  assert.deepEqual(timed.deleted, ["request-1"]);
  assert.deepEqual(timed.gmRolls, [[actor, "dex", 15]]);

  const automatic = service({ mode: "auto" });
  assert.equal(await automatic.saves.request(actor, "dex", 15), 7);
  assert.deepEqual(automatic.prompts, []);
});
