import { SAVE_SUCCESS } from "../config.mjs";

/**
 * Calculate one target's damage and conditions. The adapter supplies an async formula
 * roller and applies the multiplier alongside system resistance and immunity rules.
 */
export async function resolveTrapEffect(trap, { saveTotal, attackHit, roll }) {
  const hasSave = Boolean(trap.save?.ability);
  if ( trap.attack?.enabled && typeof attackHit !== "boolean" ) {
    throw new TypeError("An attack outcome is required.");
  }
  if ( trap.attack?.enabled && !attackHit ) return { parts: [], multiplier: 0, conditions: [] };
  if ( hasSave && !Number.isFinite(saveTotal) ) throw new TypeError("A saving throw total is required.");

  const saved = hasSave && saveTotal >= trap.save.dc;
  const multiplier = saved ? (trap.save.onSuccess === SAVE_SUCCESS.HALF ? 0.5 : 0) : 1;
  const parts = [];
  if ( multiplier > 0 ) {
    for ( const { formula, type, perUnit } of trap.damage ?? [] ) {
      const count = perUnit ? await roll(perUnit) : 1;
      if ( !Number.isSafeInteger(count) || count < 0 || count > 100 ) {
        throw new RangeError("Damage count must be an integer between 0 and 100.");
      }
      let value = 0;
      for ( let unit = 0; unit < count; unit++ ) {
        const amount = await roll(formula);
        if ( !Number.isFinite(amount) ) throw new TypeError("Damage roll must have a finite total.");
        value += Math.max(0, amount);
      }
      if ( count > 0 ) parts.push({ value, type });
    }
  }

  const conditions = (trap.conditions ?? []).filter(condition => !saved || condition.onFail === false);
  return { parts, multiplier, conditions };
}

const DURATION_UNITS = {
  round: "rounds", turn: "turns", second: "seconds", minute: "minutes", hour: "hours", day: "days",
  rd: "rounds", sec: "seconds", s: "seconds", min: "minutes", m: "minutes", hr: "hours", h: "hours", d: "days"
};

/** Parse a condition duration such as "1 hour", "10 minutes" or "2 rounds". Blank or unknown → null. */
export function parseDuration(text) {
  const match = /^\s*(\d+)\s*([a-z]+?)s?\s*$/i.exec(text ?? "");
  if ( !match ) return null;
  const units = DURATION_UNITS[match[2].toLowerCase()];
  const value = Number(match[1]);
  return units && value > 0 ? { value, units } : null;
}
