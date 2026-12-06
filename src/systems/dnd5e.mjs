import { parseDuration } from "../core/resolve.mjs";

/** dnd5e 6.1 document APIs used by the active GM's trap controller. */
export const dnd5eAdapter = {
  getPassive(actor, skill) {
    return actor.system.skills?.[skill]?.passive;
  },

  async rollSave(actor, ability, dc, { configure = false } = {}) {
    const rolls = await actor.rollSavingThrow({ ability, target: dc }, { configure });
    return rolls?.[0]?.total;
  },

  async rollCheck(actor, { skill, tool, ability }, dc, { configure = false, createMessage = true } = {}) {
    const message = { create: createMessage };
    const dialog = { configure };
    let rolls;
    if ( tool ) rolls = await actor.rollToolCheck({ tool, target: dc }, dialog, message);
    else if ( skill ) rolls = await actor.rollSkill({ skill, target: dc }, dialog, message);
    else if ( ability ) rolls = await actor.rollAbilityCheck({ ability, target: dc }, dialog, message);
    else throw new TypeError("A tool, skill, or ability is required for a trap check.");
    return rolls?.[0]?.total;
  },

  async rollFormula(formula, actor, { critical = false } = {}) {
    let roll = new Roll(formula, actor.getRollData());
    // Critical hits double the dice, not the flat bonus.
    if ( critical ) roll = roll.alter(2, 0, { multiplyNumeric: false });
    await roll.evaluate();
    return roll.total;
  },

  /** A trap's attack roll against the target's Armour Class. Natural 20 always hits (critical), natural 1 always misses. */
  async rollAttack(actor, bonus = 0) {
    const roll = await new Roll("1d20 + @bonus", { bonus: Number(bonus) || 0 }).evaluate();
    const natural = roll.dice[0]?.total ?? roll.total - bonus;
    const ac = actor.system.attributes?.ac?.value;
    const hit = natural === 20 || (natural !== 1 && Number.isFinite(ac) && roll.total >= ac);
    return { total: roll.total, natural, ac, hit, critical: natural === 20 };
  },

  async applyDamage(actor, parts, { multiplier = 1 } = {}) {
    if ( parts.length === 0 || multiplier === 0 ) return;
    const options = { multiplier };
    let applied = false;
    const hook = Hooks.on("dnd5e.applyDamage", (target, _amount, appliedOptions) => {
      if ( target === actor && appliedOptions === options ) applied = true;
    });
    try {
      await actor.applyDamage(parts, options);
      return applied;
    } finally {
      Hooks.off("dnd5e.applyDamage", hook);
    }
  },

  async applyCondition(actor, statusId, active = true, duration = "") {
    const effect = await actor.toggleStatusEffect(statusId, { active });
    const parsed = active ? parseDuration(duration) : null;
    // toggleStatusEffect returns the new ActiveEffect, or true when the condition was already present.
    // An existing condition gets the trap's duration too, so a second dose restarts the clock.
    const target = typeof effect?.update === "function" ? effect
      : effect === true ? actor.effects?.find(candidate => candidate.statuses?.has(statusId)) : null;
    if ( parsed && target ) await target.update({ duration: parsed });
    return effect;
  }
};
