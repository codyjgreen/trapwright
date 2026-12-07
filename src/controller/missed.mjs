/**
 * Triggers the active GM could not resolve: no GM online, or a GM who was still loading. The mover
 * records the miss in a GM-only chat message (the one shared write a player can make), and the GM
 * catches up when they are next ready.
 */
import { MODULE_ID } from "../config.mjs";

export const MISSED_KEY = "missed";

/** The chat message a mover posts when a trap could not be resolved. */
export function missedTriggerMessage({ behavior, token, reason, gmIds, now = Date.now() }) {
  return {
    whisper: gmIds,
    flags: { [MODULE_ID]: { [MISSED_KEY]: {
      behavior: behavior.uuid, token: token.uuid, reason, at: now, handled: false
    } } }
  };
}

/** The unhandled records in a list of chat messages, oldest first, each with its message. */
export function unhandledMissed(messages) {
  return messages
    .map(message => ({ message, record: message?.flags?.[MODULE_ID]?.[MISSED_KEY] }))
    .filter(({ record }) => record && record.handled !== true)
    .map(({ message, record }) => ({ ...record, message }));
}

/**
 * Decide what to do with the missed triggers that were found.
 * @returns {{fire: object[], report: object[]}}  Creatures still in an armed trap, and the rest.
 */
export function planCatchUp(records, { findBehavior, findToken, isInside, canTrigger }) {
  const fire = [];
  const report = [];
  for ( const record of records ) {
    const behavior = findBehavior(record.behavior);
    const token = findToken(record.token);
    if ( !behavior || !token?.actor ) report.push({ record, reason: "gone" });
    else if ( !isInside(behavior, token) ) report.push({ record, reason: "left" });
    else if ( !canTrigger(behavior) ) report.push({ record, reason: "notArmed" });
    else fire.push({ record, behavior, token });
  }
  return { fire, report };
}
