/**
 * What the Scene Traps panel and the palette show at a glance, kept free of Foundry globals so it
 * can be tested in Node. Every label is injected: the UI passes dnd5e's own skill, tool, ability,
 * condition and damage-type names.
 */
import { scalePreset } from "../core/scaling.mjs";
import { presetSeverity } from "../region/placement.mjs";

const ICONS = Object.freeze({
  spot: "fa-solid fa-magnifying-glass",
  disarm: "fa-solid fa-screwdriver-wrench",
  save: "fa-solid fa-shield-halved",
  attack: "fa-solid fa-bullseye",
  damage: "fa-solid fa-burst",
  conditions: "fa-solid fa-dizzy"
});

const identity = value => value;
const defaults = { skill: identity, tool: identity, ability: identity, condition: identity, damageType: identity };

/**
 * The key numbers of a trap (or a scaled preset), one entry per line item.
 * @returns {{kind: string, icon: string, text: string}[]}
 */
export function trapStatParts(trap, labels = {}) {
  const { skill, tool, ability, condition, damageType } = { ...defaults, ...labels };
  const parts = [];
  const add = (kind, text) => parts.push({ kind, icon: ICONS[kind], text });

  if ( trap.detect ) {
    const { dc, range } = trap.detect;
    const name = trap.detect.skill ? skill(trap.detect.skill) : null;
    add("spot", [`DC ${dc}`, name, `${range} ft`].filter(Boolean).join(" · "));
  }

  const disarm = trap.disarm;
  if ( disarm ) {
    if ( disarm.kind === "check" ) {
      const name = disarm.skill ? skill(disarm.skill) : disarm.tool ? tool(disarm.tool) : null;
      add("disarm", [`DC ${disarm.dc}`, name].filter(Boolean).join(" · "));
    } else if ( disarm.kind === "item" ) add("disarm", "needs an item");
    else if ( disarm.kind === "auto" ) add("disarm", "no check");
  }

  if ( trap.attack?.enabled ) add("attack", `+${trap.attack.bonus} to hit`);
  else if ( trap.save?.ability ) add("save", `${ability(trap.save.ability)} DC ${trap.save.dc}`);

  const damage = (trap.damage ?? []).map(part => [part.formula, part.type ? damageType(part.type) : null].filter(Boolean).join(" "));
  if ( damage.length ) add("damage", damage.join(", "));

  const conditions = (trap.conditions ?? []).map(entry => condition(entry.statusId));
  if ( conditions.length ) add("conditions", conditions.join(", "));
  return parts;
}

/** Who can see the trap: nobody, some players, or everyone. */
export function visibilityKind(trap) {
  const count = (trap?.revealedTo ?? []).length;
  if ( trap?.revealedAll ) return { kind: "all", count };
  return count ? { kind: "some", count } : { kind: "none", count: 0 };
}

/** The chips on a trap row: severity, state, who can see it and its level. */
export function trapChips(trap, labels = {}) {
  const { severity = identity, state = identity } = labels;
  const seen = visibilityKind(trap);
  // An armed trap's state (hidden or revealed) is what the visibility chip already says.
  const armed = trap.state === "hidden" || trap.state === "revealed";
  return [
    { kind: "severity", text: severity(trap.severity), value: trap.severity },
    ...armed ? [] : [{ kind: "state", text: state(trap.state), value: trap.state }],
    { kind: "visibility", text: seen.kind, value: seen.kind, count: seen.count },
    { kind: "level", text: String(trap.level), value: trap.level }
  ];
}

/** Which creatures a trap affects: the first one, the triggerer, everyone in the area, or a shape. */
export function affectsKind(trap) {
  const mode = trap?.effectArea?.mode;
  if ( mode === "shape" ) return "shape";
  if ( mode === "trigger" ) return "area";
  return trap?.trigger?.who === "first" ? "first" : "triggerer";
}

/** The trap's footprint in grid squares, such as "2 × 3". */
export function sizeInSquares(size) {
  if ( !size || !Number.isFinite(size.w) || !Number.isFinite(size.h) ) return "";
  return `${size.w} × ${size.h}`;
}

/** How the trap re-arms: never, on the next turn, or by hand. */
export function resetKind(reset) {
  return reset?.kind === "nextTurn" || reset?.kind === "manual" ? reset.kind : "never";
}

/**
 * Everything a palette card shows for a preset at a party level. The numbers come from the same
 * scaling the placement uses, so the card matches the trap that gets placed.
 */
export function presetSummary(preset, level, labels = {}) {
  const scaled = scalePreset(preset, level);
  return {
    severity: presetSeverity(preset, level),
    stats: trapStatParts(scaled, labels),
    size: sizeInSquares(scaled.defaultSize),
    affects: affectsKind(scaled),
    resets: resetKind(scaled.reset)
  };
}
