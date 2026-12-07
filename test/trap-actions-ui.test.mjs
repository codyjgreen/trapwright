import assert from "node:assert/strict";
import { test } from "node:test";
import { actionTooltips } from "../src/ui/action-tooltips.mjs";
import { averagePartyLevel, rememberedLevel } from "../src/ui/party-level.mjs";

const labels = {
  skill: key => ({ ste: "Stealth" })[key] ?? key,
  tool: key => ({ thief: "Thieves' tools" })[key] ?? key
};

const trap = {
  state: "hidden", revealedAll: false, revealedTo: [],
  trigger: { kind: "enter", who: "first" },
  detect: { skill: "prc", dc: 14, range: 10 },
  disarm: { kind: "check", skill: "ste", tool: "", dc: 15, failBy: 5, failTriggers: true },
  save: { ability: "dex", dc: 14, onSuccess: "half" },
  damage: [{ formula: "2d6", type: "piercing" }]
};

test("the trigger tooltip names the trap and the token it goes off on", () => {
  const tips = actionTooltips(trap, { name: "Hidden Pit", tokenName: "Nyx", labels });
  assert.equal(tips.trigger, "Set off Hidden Pit on Nyx");
  // Without a selected token the tooltip says what is missing instead of promising nothing.
  assert.equal(actionTooltips(trap, { name: "Hidden Pit", labels }).trigger, "Select a token, then set off Hidden Pit");
});

test("the disarm tooltip spells out the check and what a bad failure does", () => {
  const tips = actionTooltips(trap, { name: "Hidden Pit", tokenName: "Nyx", labels });
  assert.equal(tips.disarm, "Disarm: Stealth DC 15. Failing by 5 or more sets it off");
  const safe = actionTooltips({ ...trap, disarm: { kind: "check", skill: "ste", dc: 15, failBy: 5, failTriggers: false } }, { name: "Pit", labels });
  assert.equal(safe.disarm, "Disarm: Stealth DC 15");
  const tool = actionTooltips({ ...trap, disarm: { kind: "check", tool: "thief", dc: 15, failBy: 5, failTriggers: true } }, { name: "Pit", labels });
  assert.equal(tool.disarm, "Disarm: Thieves' tools DC 15. Failing by 5 or more sets it off");
  assert.equal(actionTooltips({ ...trap, disarm: { kind: "auto" } }, { name: "Pit", labels }).disarm, "Disarm: no check needed");
  assert.equal(actionTooltips({ ...trap, disarm: { kind: "item", hint: "Wedge an iron spike" } }, { name: "Pit", labels }).disarm,
    "Disarm: needs an item. Wedge an iron spike");
  assert.equal(actionTooltips({ ...trap, disarm: { kind: "none" } }, { name: "Pit", labels }).disarm, "Disarm: nothing to do");
});

test("reveal, hide, arm, reset, pan and edit say what they will do to this trap", () => {
  const tips = actionTooltips(trap, { name: "Hidden Pit", labels });
  assert.equal(tips.reveal, "Reveal Hidden Pit to everyone");
  assert.equal(tips.hide, "Hide Hidden Pit from players");
  assert.equal(tips.arm, "Arm Hidden Pit so it can go off again");
  assert.equal(tips.reset, "Reset Hidden Pit: re-arm it and clear its fire count");
  assert.equal(tips.pan, "Pan the map to Hidden Pit");
  assert.equal(tips.edit, "Edit Hidden Pit");
  // A revealed trap's reveal tooltip says it is already out.
  assert.equal(actionTooltips({ ...trap, revealedAll: true }, { name: "Pit", labels }).reveal, "Pit is already revealed to everyone");
});

test("the party level is the average of player-owned characters, clamped to 1-20", () => {
  const actor = (level, hasPlayerOwner = true) => ({ hasPlayerOwner, system: { details: { level } } });
  assert.equal(averagePartyLevel([actor(3), actor(4), actor(5)]), 4);
  assert.equal(averagePartyLevel([actor(3), actor(4)]), 4, "3.5 rounds up");
  assert.equal(averagePartyLevel([actor(3), actor(2)]), 3, "2.5 rounds up");
  assert.equal(averagePartyLevel([actor(7), actor(1, false)]), 7, "only characters a player owns count");
  assert.equal(averagePartyLevel([]), 1);
  assert.equal(averagePartyLevel([actor(0), actor(0)]), 1);
  assert.equal(averagePartyLevel([actor(9), actor(9), actor(0), actor(0)]), 9, "level 0 (vehicles, mounts) is skipped");
  assert.equal(averagePartyLevel([actor(25)]), 20);
  assert.equal(averagePartyLevel([actor(3), { hasPlayerOwner: true }, null]), 3);
});

test("a remembered level is used only when it is still a trap level", () => {
  assert.equal(rememberedLevel("7"), 7);
  assert.equal(rememberedLevel("0"), null);
  assert.equal(rememberedLevel("21"), null);
  assert.equal(rememberedLevel("2.5"), null);
  assert.equal(rememberedLevel("abc"), null);
  assert.equal(rememberedLevel(null), null);
  assert.equal(rememberedLevel(""), null);
});
