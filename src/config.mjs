/**
 * Constants shared across the module. No Foundry globals here, so this file can be imported in Node tests.
 * @module trapwright/config
 */

/** The module id. Must match module.json. */
export const MODULE_ID = "trapwright";

/** The RegionBehavior subtype registered by this module ("<module id>.<type>"). */
export const TRAP_TYPE = `${MODULE_ID}.trap`;

/** Font Awesome icon for the trap behavior type. */
export const TRAP_ICON = "fa-solid fa-dungeon";

/** Lifecycle states of a trap (Dev Plan §6.1). */
export const TRAP_STATES = Object.freeze({
  HIDDEN: "hidden",
  REVEALED: "revealed",
  DISARMED: "disarmed",
  TRIGGERED: "triggered",
  SPENT: "spent"
});

/** What sets a trap off. */
export const TRIGGER_KINDS = Object.freeze({
  ENTER: "enter",
  TURN_START: "turnStart",
  INTERACT: "interact",
  MANUAL: "manual"
});

/** Whether only the first creature or every creature triggers the trap. */
export const TRIGGER_WHO = Object.freeze({ FIRST: "first", EACH: "each" });

/** How severe a trap is for its level band. */
export const SEVERITIES = Object.freeze({ NUISANCE: "nuisance", DEADLY: "deadly" });

/** Which tokens are affected. */
export const EFFECT_AREA_MODES = Object.freeze({
  /** The triggering token only. */
  TRIGGERER: "triggerer",
  /** Every token inside the triggering area. */
  TRIGGER: "trigger",
  /** Every token inside `effectArea.shape` (cones, lines, blasts). */
  SHAPE: "shape"
});

/** What a successful saving throw does. */
export const SAVE_SUCCESS = Object.freeze({ HALF: "half", NONE: "none", NEGATE: "negate" });

/** The action used to look for a trap. */
export const DETECT_ACTIONS = Object.freeze({ SEARCH: "search", STUDY: "study" });

/** How a trap is neutralised once it is found. */
export const DISARM_KINDS = Object.freeze({
  /** Nothing to do once found. */
  NONE: "none",
  /** No ability check needed (cut the trip wire, step around it). */
  AUTO: "auto",
  /** An ability check (skill or tool). */
  CHECK: "check",
  /** Use an item, confirmed by the GM (wedge an iron spike). */
  ITEM: "item"
});

/** What happens after a trap goes off. */
export const RESET_KINDS = Object.freeze({ NEVER: "never", NEXT_TURN: "nextTurn", MANUAL: "manual" });
