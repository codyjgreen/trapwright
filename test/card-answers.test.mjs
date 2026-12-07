import { test } from "node:test";
import assert from "node:assert/strict";
import { answerSightingCard, applyDamageCard } from "../src/ui/card-answers.mjs";

/** A chat message with Trapwright flags; update() applies dotted paths like Foundry does. */
function message(flags) {
  const m = {
    flags: { trapwright: structuredClone(flags) },
    updates: [],
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    async update(changes) {
      this.updates.push(changes);
      for ( const [path, value] of Object.entries(changes) ) {
        const keys = path.split(".");
        let at = this;
        for ( const key of keys.slice(0, -1) ) at = at[key];
        at[keys.at(-1)] = value;
      }
    }
  };
  return m;
}

test("a sighting answer is done once and remembered on the card", async () => {
  const card = message({ sighting: { behavior: "B", token: "T", userIds: ["u1"], answer: null } });
  const calls = [];
  const answer = async (data, choice) => { calls.push(choice); return true; };
  assert.equal(await answerSightingCard(card, "finder", answer), "finder");
  assert.equal(card.getFlag("trapwright", "sighting").answer, "finder");
  assert.equal(await answerSightingCard(card, "all", answer), null, "a second answer is ignored");
  assert.deepEqual(calls, ["finder"]);
});

test("a sighting answer that fails, or an unknown choice, leaves the card open", async () => {
  const card = message({ sighting: { answer: null } });
  assert.equal(await answerSightingCard(card, "finder", async () => false), null);
  assert.equal(await answerSightingCard(card, "reveal-all-the-things", async () => true), null);
  assert.equal(await answerSightingCard(message({}), "keep", async () => true), null, "not a sighting card");
  assert.equal(card.getFlag("trapwright", "sighting").answer, null);
  assert.equal(card.updates.length, 0);
});

test("applying damage skips creatures already done, one at a time or all", async () => {
  const card = message({ damage: { targets: [{ name: "A", applied: false }, { name: "B", applied: true }, { name: "C", applied: false }] } });
  const asked = [];
  const apply = async (_targets, indexes) => { asked.push(indexes); return indexes; };
  assert.deepEqual(await applyDamageCard(card, 1, apply), [], "B was already applied");
  assert.deepEqual(await applyDamageCard(card, "0", apply), [0]);
  assert.deepEqual(await applyDamageCard(card, "all", apply), [2]);
  assert.deepEqual(asked, [[0], [2]]);
  assert.deepEqual(card.getFlag("trapwright", "damage").targets.map(t => t.applied), [true, true, true]);
  assert.deepEqual(await applyDamageCard(card, "all", apply), [], "nothing left");
});

test("only the creatures that were really applied are marked", async () => {
  const card = message({ damage: { targets: [{ name: "A" }, { name: "B" }] } });
  assert.deepEqual(await applyDamageCard(card, "all", async () => [1]), [1]);
  assert.deepEqual(card.getFlag("trapwright", "damage").targets.map(t => Boolean(t.applied)), [false, true]);
  assert.deepEqual(await applyDamageCard(message({}), "all", async () => [0]), [], "not a damage card");
});
