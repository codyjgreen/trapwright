import { DETECT_ACTIONS, DISARM_KINDS, TRAP_STATES, TRAP_TYPE, TRIGGER_KINDS } from "../config.mjs";
import { distanceToTrap } from "./detection.mjs";

export const DISARM_ACTION = "disarm";
export const INTERACT_ACTION = "interact";

function* nearbyTraps(token) {
  for ( const region of token.parent.regions ) {
    if ( region.hidden ) continue;
    for ( const behavior of region.behaviors ) {
      if ( behavior.type !== TRAP_TYPE || behavior.disabled ) continue;
      const range = behavior.system.detect.range;
      if ( distanceToTrap(token, region, range) <= range ) yield behavior;
    }
  }
}

function knowsTrap(behavior, user) {
  const trap = behavior.system;
  return user.isGM || trap.revealedAll || trap.revealedTo.includes(user.id);
}

export function nearbyDisarmTargets(token, user) {
  return Array.from(nearbyTraps(token)).filter(behavior =>
    behavior.system.state === TRAP_STATES.REVEALED
    && behavior.system.disarm.kind !== DISARM_KINDS.NONE
    && knowsTrap(behavior, user));
}

/**
 * Armed "interact" traps within reach (touching or one grid space away), closest first.
 * The button is always offered, so its presence never gives away a hidden trap.
 */
export function nearbyInteractTraps(token) {
  const reach = token.parent.grid.distance;
  const found = [];
  for ( const region of token.parent.regions ) {
    if ( region.hidden ) continue;
    for ( const behavior of region.behaviors ) {
      const trap = behavior.system;
      if ( behavior.type !== TRAP_TYPE || behavior.disabled || trap.trigger?.kind !== TRIGGER_KINDS.INTERACT
        || (trap.state !== TRAP_STATES.HIDDEN && trap.state !== TRAP_STATES.REVEALED) ) continue;
      const distance = distanceToTrap(token, region, reach);
      if ( distance <= reach ) found.push({ behavior, distance });
    }
  }
  return found.sort((a, b) => a.distance - b.distance).map(entry => entry.behavior);
}

export function createTrapActions({
  isActiveGM, adapter, controller, confirmItem, onOutcome, onResult, canSee, canTriggerToken = () => true,
  noticeMode = () => "finder"
}) {
  const busy = new Set();

  async function search(token, user, action) {
    const bySkill = new Map();
    for ( const behavior of nearbyTraps(token) ) {
      const { state, detect } = behavior.system;
      if ( (state !== TRAP_STATES.HIDDEN && state !== TRAP_STATES.REVEALED)
        || knowsTrap(behavior, user) || detect.action !== action || !detect.skill ) continue;
      if ( !bySkill.has(detect.skill) ) bySkill.set(detect.skill, []);
      bySkill.get(detect.skill).push(behavior);
    }
    let found = false;
    const totals = [];
    // With no unknown trap in range, still roll the usual check so the reply gives nothing away.
    if ( !bySkill.size ) bySkill.set(action === DETECT_ACTIONS.STUDY ? "inv" : "prc", []);
    for ( const [skill, traps] of bySkill ) {
      // Omit the public roll message so a check does not give away a trap's DC or location;
      // the player sees their own total in the private reply.
      const total = await adapter.rollCheck(token.actor, { skill }, undefined, { createMessage: false });
      if ( !Number.isFinite(total) || !isActiveGM() ) continue;
      totals.push({ skill, total });
      for ( const behavior of traps ) {
        const range = behavior.system.detect.range;
        if ( behavior.region.hidden || distanceToTrap(token, behavior.region, range) > range ) continue;
        // Walls block spotting here too: a Search cannot find a trap the character cannot see.
        if ( canSee?.(token.getCenterPoint(), behavior.region) === false ) continue;
        const noticed = await controller.notice({
          behavior, token, userIds: [user.id], event: { type: "search", action, total }
        });
        found ||= Boolean(noticed);
      }
    }
    // With "Ask me first" the GM decides what the player learns, so the reply is the same either way.
    const status = noticeMode() === "ask" ? "searched" : found ? "found" : "nothing";
    if ( isActiveGM() ) await onOutcome({ token, user, action, status, totals });
  }

  async function disarm(token, user, behaviorUuid) {
    const currentTarget = () => nearbyDisarmTargets(token, user).find(behavior => behavior.uuid === behaviorUuid);
    const target = currentTarget();
    if ( !target ) return;
    const { kind, skill, tool, dc } = target.system.disarm;
    const event = { type: "disarm" };
    if ( kind === DISARM_KINDS.ITEM ) {
      event.confirmed = await confirmItem({ token, user, behavior: target });
      if ( !event.confirmed ) return;
    } else if ( kind === DISARM_KINDS.AUTO ) {
      event.confirmed = true;
    } else {
      event.total = await adapter.rollCheck(token.actor, tool ? { tool } : skill ? { skill } : { ability: "dex" }, dc,
        { createMessage: false });
      if ( !Number.isFinite(event.total) ) return;
    }
    if ( !isActiveGM() ) return;
    const behavior = currentTarget();
    if ( !behavior ) return;
    const outcome = await controller.trigger({ behavior, token, event });
    // A botched disarm that sets the trap off is a real firing: result card, effects and hooks.
    if ( outcome.accepted && !outcome.disarmed ) await onResult?.(behavior, outcome.results);
    await onOutcome({
      behavior, token, user, action: DISARM_ACTION, total: event.total,
      totals: Number.isFinite(event.total) ? [{ skill: tool ? "tool" : skill || "dex", total: event.total }] : [],
      status: outcome.disarmed ? "disarmed" : outcome.accepted ? "triggered" : "failed"
    });
  }

  async function interact(token, user) {
    if ( !canTriggerToken(token) ) {
      if ( isActiveGM() ) await onOutcome({ token, user, action: INTERACT_ACTION, status: "nothingHappens" });
      return;
    }
    for ( const behavior of nearbyInteractTraps(token) ) {
      if ( !isActiveGM() ) return;
      const outcome = await controller.trigger({ behavior, token, event: { type: "trigger", kind: TRIGGER_KINDS.INTERACT } });
      if ( outcome.accepted ) {
        await onResult?.(behavior, outcome.results);
        return;
      }
    }
    if ( isActiveGM() ) await onOutcome({ token, user, action: INTERACT_ACTION, status: "nothingHappens" });
  }

  return async function execute({ token, user, action, behaviorUuid }) {
    if ( !isActiveGM() || !token?.actor || !token.parent || !user?.active || token.hidden && !user.isGM
      || !token.actor.testUserPermission(user, "OWNER") || busy.has(token.uuid) ) return;
    if ( action !== DISARM_ACTION && action !== INTERACT_ACTION && !Object.values(DETECT_ACTIONS).includes(action) ) return;
    busy.add(token.uuid);
    try {
      if ( action === DISARM_ACTION ) await disarm(token, user, behaviorUuid);
      else if ( action === INTERACT_ACTION ) await interact(token, user);
      else await search(token, user, action);
    } finally {
      busy.delete(token.uuid);
    }
  };
}
