/**
 * The trap Region behavior: the data stored on each trap, and the Region events it listens for.
 *
 * The registered behavior forwards Foundry events to the controller once the world is ready.
 * @module trapwright/region/trap-behavior
 */

import {
  DETECT_ACTIONS,
  DISARM_KINDS,
  EFFECT_AREA_MODES,
  RESET_KINDS,
  SAVE_SUCCESS,
  SEVERITIES,
  TRAP_STATES,
  TRIGGER_KINDS,
  TRIGGER_WHO
} from "../config.mjs";
import { listensForAutomaticTriggers } from "../core/state-machine.mjs";
import { debug } from "../debug.mjs";

let onTrapEvent;

export function setTrapEventHandler(handler) {
  onTrapEvent = handler;
}

const { ArrayField, BooleanField, HTMLField, NumberField, ObjectField, SchemaField, StringField } = foundry.data.fields;

/**
 * Build a `choices` object for a select field: each allowed value maps to its translation key.
 * @param {object} values  A frozen object of allowed values, as in config.mjs.
 * @param {string} group   The translation group under "TRAPWRIGHT.Choices".
 * @returns {Record<string, string>}
 */
function choices(values, group) {
  return Object.fromEntries(Object.values(values).map(value => [value, `TRAPWRIGHT.Choices.${group}.${value}`]));
}

/**
 * @extends {foundry.data.regionBehaviors.RegionBehaviorType}
 */
export class TrapRegionBehaviorType extends foundry.data.regionBehaviors.RegionBehaviorType {

  /** @override */
  static LOCALIZATION_PREFIXES = ["TRAPWRIGHT.Behavior"];

  /* -------------------------------------------- */

  /** @override */
  static defineSchema() {
    return {
      // Which preset this trap was placed from ("srd.hidden-pit", "tomb.sand-flood"). Empty = custom.
      presetId: new StringField({ required: true, blank: true, initial: "" }),

      // Character level the trap is scaled for; picks the scaling band of the preset.
      level: new NumberField({ required: true, integer: true, min: 1, max: 20, initial: 1 }),
      severity: new StringField({ required: true, choices: choices(SEVERITIES, "severity"), initial: SEVERITIES.NUISANCE }),

      trigger: new SchemaField({
        kind: new StringField({ required: true, choices: choices(TRIGGER_KINDS, "triggerKind"), initial: TRIGGER_KINDS.ENTER }),
        who: new StringField({ required: true, choices: choices(TRIGGER_WHO, "triggerWho"), initial: TRIGGER_WHO.EACH }),
        alsoOnTurnStart: new BooleanField({ initial: false }),
        firstPerTurn: new BooleanField({ initial: false }),
        // Creatures off the ground (flying, levitating) do not set this trap off or get caught by it.
        ignoreFlying: new BooleanField({ initial: false })
      }),

      effectArea: new SchemaField({
        mode: new StringField({ required: true, choices: choices(EFFECT_AREA_MODES, "effectAreaMode"), initial: EFFECT_AREA_MODES.TRIGGERER }),
        // A Foundry shape object ({ type: "rectangle", x, y, width, height, ... }) when mode is "shape".
        shape: new ObjectField({ nullable: true, initial: null })
      }),

      // An empty ability means the trap requires no saving throw.
      save: new SchemaField({
        ability: new StringField({ required: true, blank: true, initial: "" }),
        dc: new NumberField({ required: true, integer: true, min: 0, initial: 10 }),
        onSuccess: new StringField({ required: true, choices: choices(SAVE_SUCCESS, "saveSuccess"), initial: SAVE_SUCCESS.HALF })
      }),

      attack: new SchemaField({
        enabled: new BooleanField({ initial: false }),
        bonus: new NumberField({ required: true, integer: true, initial: 0 })
      }),

      damage: new ArrayField(new SchemaField({
        formula: new StringField({ required: true, blank: false, initial: "1d6" }),
        type: new StringField({ required: true, blank: true, initial: "" }),
        // Rolls this formula once per unit of a count roll such as "1d3" (the poisoned darts).
        perUnit: new StringField({ required: true, blank: true, initial: "" })
      })),

      conditions: new ArrayField(new SchemaField({
        statusId: new StringField({ required: true, blank: false }),
        onFail: new BooleanField({ initial: true }),
        duration: new StringField({ required: true, blank: true, initial: "" })
      })),

      detect: new SchemaField({
        action: new StringField({ required: true, choices: choices(DETECT_ACTIONS, "detectAction"), initial: DETECT_ACTIONS.SEARCH }),
        skill: new StringField({ required: true, blank: true, initial: "prc" }),
        dc: new NumberField({ required: true, integer: true, min: 0, initial: 15 }),
        passive: new BooleanField({ initial: true }),
        range: new NumberField({ required: true, integer: true, min: 0, initial: 10 })
      }),

      disarm: new SchemaField({
        kind: new StringField({ required: true, choices: choices(DISARM_KINDS, "disarmKind"), initial: DISARM_KINDS.NONE }),
        skill: new StringField({ required: true, blank: true, initial: "" }),
        tool: new StringField({ required: true, blank: true, initial: "" }),
        dc: new NumberField({ required: true, integer: true, min: 0, initial: 15 }),
        failBy: new NumberField({ required: true, integer: true, min: 1, initial: 5 }),
        failTriggers: new BooleanField({ initial: true }),
        hint: new StringField({ required: true, blank: true, initial: "" })
      }),

      reset: new SchemaField({
        kind: new StringField({ required: true, choices: choices(RESET_KINDS, "resetKind"), initial: RESET_KINDS.NEVER }),
        // 0 = no limit.
        maxFires: new NumberField({ required: true, integer: true, min: 0, initial: 0 })
      }),

      state: new StringField({ required: true, choices: choices(TRAP_STATES, "state"), initial: TRAP_STATES.HIDDEN }),
      // Placed already revealed to everyone (an open pit, a visible pressure plate).
      visibleAtStart: new BooleanField({ initial: false }),
      // Ids of the users who can see the trap, plus `revealedAll` for "everyone".
      revealedTo: new ArrayField(new StringField({ required: true, blank: false })),
      revealedAll: new BooleanField({ initial: false }),
      // Reveal the trap to everyone once it goes off (an open pit stays visible).
      revealOnTrigger: new BooleanField({ initial: false }),
      fires: new NumberField({ required: true, integer: true, min: 0, initial: 0 }),

      // Persisted so a GM handoff or reload cannot rearm a trap on the same combat turn.
      lastFiredTurn: new StringField({ blank: true, initial: "" }),

      notes: new HTMLField({ initial: "" })
    };
  }

  /* -------------------------------------------- */

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    this.events.clear();
    if ( !listensForAutomaticTriggers(this) ) return;

    // Foundry uses this dynamic set when deciding whether a token path needs
    // Region checkpoints. Static handlers would advertise every trap on every move.
    if ( this.trigger.kind === TRIGGER_KINDS.ENTER ) this.events.add(CONST.REGION_EVENTS.TOKEN_ENTER);
    if ( this.trigger.kind === TRIGGER_KINDS.TURN_START || this.trigger.alsoOnTurnStart ) {
      this.events.add(CONST.REGION_EVENTS.TOKEN_TURN_START);
    }
  }

  /* -------------------------------------------- */

  /**
   * Forward a Region event and log it on the triggering user's client.
   * @param {RegionEvent} event  The Region event.
   * @protected
   */
  async _handleRegionEvent(event) {
    if ( event.user.isSelf ) debug("region event", {
      event: event.name,
      region: this.region?.name,
      behavior: this.behavior?.name,
      state: this.state,
      token: event.data?.token?.name ?? null,
      hasMovement: !!event.data?.movement
    });
    await onTrapEvent?.(this.behavior, event);
  }

}
