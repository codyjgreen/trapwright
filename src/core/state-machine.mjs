import { DISARM_KINDS, RESET_KINDS, TRAP_STATES, TRIGGER_KINDS, TRIGGER_WHO } from "../config.mjs";

const { HIDDEN, REVEALED, DISARMED, TRIGGERED, SPENT } = TRAP_STATES;

function armedState(trap) {
  return trap.state === REVEALED || trap.revealedAll || trap.revealedTo?.length ? REVEALED : HIDDEN;
}

function isArmed(trap) {
  return trap.state === HIDDEN || trap.state === REVEALED;
}

function canRearm(trap) {
  return trap.state === SPENT && trap.reset.kind === RESET_KINDS.NEXT_TURN && hasCharges(trap);
}

/** Whether there is any reason to ask Foundry for future Region trigger events. */
export function listensForAutomaticTriggers(trap) {
  return (isArmed(trap) && hasCharges(trap)) || canRearm(trap);
}

function hasCharges(trap) {
  const limit = trap.reset.maxFires ?? 0;
  return limit === 0 || trap.fires < limit;
}

function reveal(trap, { userId, revealAll }) {
  if ( revealAll ) return { ...trap, revealedAll: true };
  if ( !userId || trap.revealedAll || trap.revealedTo?.includes(userId) ) return trap;
  return { ...trap, revealedTo: [...(trap.revealedTo ?? []), userId] };
}

function fire(trap) {
  return hasCharges(trap) ? { ...trap, state: TRIGGERED, fires: trap.fires + 1 } : trap;
}

/** Re-arm on demand when a Foundry event arrives on a different combat turn. */
export function rearmForTurn(trap, turnKey) {
  if ( !turnKey || trap.lastFiredTurn === turnKey ) return trap;
  return transitionTrap(trap, { type: "next-turn" });
}

/**
 * Evaluate an automatic trigger. The controller supplies candidates in event order and
 * the last fire's turn key for this token (including combat ID, round, and turn).
 * A null turn key means the trap is being used outside combat.
 */
export function canTrigger(trap, { kind, candidateIndex = 0, turnKey = null, lastTurnKey = null }) {
  return isArmed(trap)
    && hasCharges(trap)
    && (kind === trap.trigger.kind
      || (kind === TRIGGER_KINDS.TURN_START && trap.trigger.alsoOnTurnStart))
    && (trap.trigger.who !== TRIGGER_WHO.FIRST || candidateIndex === 0)
    && (!trap.trigger.firstPerTurn || turnKey === null || turnKey !== lastTurnKey);
}

/**
 * Calculate the next persisted trap state. Return the original trap for ignored events.
 * The controller owns authorization, rolls, combat timing, and document writes.
 */
export function transitionTrap(trap, event) {
  const armed = isArmed(trap);
  switch ( event.type ) {
    case "passiveCheck":
      if ( !trap.detect.passive || !(event.distance >= 0 && event.distance <= trap.detect.range) ) return trap;
      // Passive checks may reveal the same trap independently to more than one player.
      // falls through
    case "search": {
      if ( !armed || !Number.isFinite(event.total) || event.total < trap.detect.dc ) return trap;
      if ( event.type === "search" && event.action !== trap.detect.action ) return trap;
      const revealed = reveal(trap, event);
      return revealed === trap ? trap : { ...revealed, state: REVEALED };
    }
    case "disarm": {
      if ( trap.state !== REVEALED ) return trap;
      const { kind, dc, failBy = 5, failTriggers = true } = trap.disarm;
      if ( kind === DISARM_KINDS.AUTO || kind === DISARM_KINDS.ITEM ) {
        return event.confirmed ? { ...trap, state: DISARMED } : trap;
      }
      if ( kind !== DISARM_KINDS.CHECK || !Number.isFinite(event.total) ) return trap;
      if ( event.total >= dc ) return { ...trap, state: DISARMED };
      return failTriggers && dc - event.total >= failBy ? fire(trap) : trap;
    }
    case "trigger":
      return canTrigger(trap, event) ? fire(trap) : trap;
    case "gm.trigger":
      return armed ? fire(trap) : trap;
    case "resolve-done": {
      if ( trap.state !== TRIGGERED ) return trap;
      const resolved = event.revealToAll ? reveal(trap, { revealAll: true }) : trap;
      return { ...resolved, state: SPENT };
    }
    case "next-turn":
      return canRearm(trap)
        ? { ...trap, state: armedState(trap) } : trap;
    case "gm.arm":
      return trap.state === TRIGGERED || !hasCharges(trap) ? trap : { ...trap, state: armedState(trap) };
    case "gm.disarm":
      return { ...trap, state: DISARMED };
    case "gm.reveal": {
      const revealed = reveal(trap, event);
      return revealed !== trap && trap.state === HIDDEN ? { ...revealed, state: REVEALED } : revealed;
    }
    case "gm.hide":
      return { ...trap, state: trap.state === REVEALED ? HIDDEN : trap.state, revealedAll: false, revealedTo: [] };
    case "gm.reset":
      return { ...trap, state: armedState(trap), fires: 0, lastFiredTurn: "" };
    default:
      return trap;
  }
}
