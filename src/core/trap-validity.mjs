/**
 * Checks a live trap's data before it is saved. The trap editor used to accept anything, and the
 * trap then failed when it fired ("Error resolving trap", spent and revealed with a raw d20 roll).
 * Every lookup is injected so this can be tested without Foundry.
 */
import { isEffectShape } from "./geometry.mjs";
import { parseDuration } from "./resolve.mjs";

/**
 * A conservative dice-formula check for when Foundry's Roll is not available. It rejects the
 * mistakes a GM makes when typing ("2dd6+", "+1d6", "fire") and accepts ordinary formulas.
 */
export function looksLikeFormula(value) {
  const text = String(value ?? "").trim();
  if ( !text || !/\d/.test(text) ) return false;
  if ( /^\s*[+\-*/]|[+\-*/]\s*$/.test(text) ) return false;
  if ( /\d\s*[dD]\s*[dD]/.test(text) ) return false;
  // Roll data references such as @mod or @attributes.spelldc stand in for a number.
  return !/[^\d\s+\-*/(),.dD]/.test(text.replace(/@[a-zA-Z_][\w.]*/g, "1"));
}

const isFormula = value => {
  const roll = globalThis.Roll;
  if ( typeof roll?.validate === "function" ) {
    try { return roll.validate(value) === true; } catch { return false; }
  }
  return looksLikeFormula(value);
};

const whole = value => Number.isSafeInteger(value);
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

/**
 * @param {object} system  The trap's system data.
 * @param {object} lookups  { abilities, skills, tools, damageTypes, statusIds } as arrays of keys.
 * @returns {{path: string, message: string}[]}  Empty when the trap can be saved.
 */
export function validateTrapSystem(system, lookups = {}) {
  const { abilities = [], skills = [], tools = [], damageTypes = [], statusIds = [] } = lookups;
  const problems = [];
  const bad = (path, message) => problems.push({ path, message });
  const optional = (path, value, allowed, what) => {
    if ( value !== "" && value != null && !allowed.includes(value) ) bad(path, `${what} "${value}" is not one of: ${allowed.join(", ") || "none"}.`);
  };

  if ( !inRange(system.level, 1, 20) ) bad("level", "The trap level must be between 1 and 20.");

  const save = system.save ?? {};
  optional("save.ability", save.ability, abilities, "Saving throw ability");
  if ( !inRange(save.dc, 0, 100) ) bad("save.dc", "The saving throw DC must be 0 or more.");

  if ( system.attack?.enabled && !whole(system.attack.bonus) ) bad("attack.bonus", "The attack bonus must be a whole number.");

  for ( const [index, part] of (system.damage ?? []).entries() ) {
    if ( !isFormula(part.formula) ) bad(`damage.${index}.formula`, `Damage formula "${part.formula}" is not a formula.`);
    optional(`damage.${index}.type`, part.type, damageTypes, "Damage type");
    if ( part.perUnit && !isFormula(part.perUnit) ) bad(`damage.${index}.perUnit`, `Count formula "${part.perUnit}" is not a formula.`);
  }

  for ( const [index, condition] of (system.conditions ?? []).entries() ) {
    if ( !statusIds.includes(condition.statusId) ) bad(`conditions.${index}.statusId`, `Condition "${condition.statusId}" does not exist.`);
    if ( condition.duration && !parseDuration(condition.duration) ) {
      bad(`conditions.${index}.duration`, `Duration "${condition.duration}" is not understood (try "1 minute" or "2 rounds").`);
    }
  }

  const detect = system.detect ?? {};
  optional("detect.skill", detect.skill, skills, "Detection skill");
  if ( !inRange(detect.dc, 0, 100) ) bad("detect.dc", "The detection DC must be 0 or more.");
  if ( !inRange(detect.range, 0, 1000) ) bad("detect.range", "The detection range must be 0 or more.");

  const disarm = system.disarm ?? {};
  optional("disarm.skill", disarm.skill, skills, "Disarm skill");
  optional("disarm.tool", disarm.tool, tools, "Disarm tool");
  if ( !inRange(disarm.dc, 0, 100) ) bad("disarm.dc", "The disarm DC must be 0 or more.");
  if ( !inRange(disarm.failBy, 1, 100) ) bad("disarm.failBy", "The disarm failure margin must be at least 1.");

  if ( system.effectArea?.mode === "shape" && !isEffectShape(system.effectArea.shape) ) {
    bad("effectArea.shape", "A custom effect area needs a circle, cone or rectangle shape.");
  }
  return problems;
}

/** Which editor tab a problem is on, so Save can take the GM straight to it. */
export function tabForProblem(path) {
  const [head] = String(path).split(".");
  if ( head === "level" || head === "severity" ) return "basics";
  if ( head === "trigger" ) return "trigger";
  if ( head === "detect" || head === "disarm" ) return "detection";
  if ( head === "reset" || head === "revealOnTrigger" ) return "reset";
  return "effect";
}
