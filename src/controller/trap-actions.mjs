import { DETECT_ACTIONS, DISARM_KINDS, TRAP_STATES, TRAP_TYPE } from "../config.mjs";
import { distanceToTrap } from "./detection.mjs";

export const DISARM_ACTION = "disarm";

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

export function createTrapActions({ isActiveGM, adapter, controller, confirmItem, onOutcome }) {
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
    for ( const [skill, traps] of bySkill ) {
      // Omit the roll message so a check does not give away a trap's DC or location.
      const total = await adapter.rollCheck(token.actor, { skill }, undefined, { createMessage: false });
      if ( !Number.isFinite(total) || !isActiveGM() ) continue;
      for ( const behavior of traps ) {
        const range = behavior.system.detect.range;
        if ( behavior.region.hidden || distanceToTrap(token, behavior.region, range) > range ) continue;
        const noticed = await controller.notice({
          behavior, token, userIds: [user.id], event: { type: "search", action, total }
        });
        found ||= Boolean(noticed);
      }
    }
    if ( isActiveGM() ) await onOutcome({ token, user, action, status: found ? "found" : "nothing" });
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
    await onOutcome({
      behavior, token, user, action: DISARM_ACTION, total: event.total,
      status: outcome.disarmed ? "disarmed" : outcome.accepted ? "triggered" : "failed",
      results: outcome.results
    });
  }

  return async function execute({ token, user, action, behaviorUuid }) {
    if ( !isActiveGM() || !token?.actor || !token.parent || !user?.active || token.hidden && !user.isGM
      || !token.actor.testUserPermission(user, "OWNER") || busy.has(token.uuid) ) return;
    if ( action !== DISARM_ACTION && !Object.values(DETECT_ACTIONS).includes(action) ) return;
    busy.add(token.uuid);
    try {
      if ( action === DISARM_ACTION ) await disarm(token, user, behaviorUuid);
      else await search(token, user, action);
    } finally {
      busy.delete(token.uuid);
    }
  };
}
