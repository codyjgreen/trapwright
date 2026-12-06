import { canTrigger, rearmForTurn } from "../core/state-machine.mjs";
import { handleTrapEntry } from "./movement.mjs";

/** Whether this move ended in a teleport-style action (Foundry's "displace", "blink" and similar). */
export function isTeleport(movement, actions = globalThis.CONFIG?.Token?.movement?.actions ?? {}) {
  const action = movement?.passed?.waypoints?.at(-1)?.action;
  return Boolean(action && actions[action]?.teleport);
}

export function createRegionEventHandler({
  relay, controller, activeGM, isActiveGM, combatFor, stopsMovement, onMissed, onResult,
  teleportTriggers = () => false, movementActions
}) {
  const lastTurns = new WeakMap();

  function turnFor(token) {
    const combat = combatFor(token);
    return combat?.started ? JSON.stringify([combat.id, combat.round, combat.turn]) : null;
  }

  async function trigger(behavior, token, kind, turnKey, reply) {
    const tokenTurns = lastTurns.get(behavior);
    const event = { type: "trigger", kind, turnKey, lastTurnKey: tokenTurns?.get(token) };
    const outcome = await controller.trigger({
      behavior, token, event,
      stopMovement: kind === "enter" && stopsMovement(),
      onAccepted(action) {
        if ( turnKey && behavior.system.trigger.firstPerTurn ) {
          if ( !lastTurns.has(behavior) ) lastTurns.set(behavior, new WeakMap());
          lastTurns.get(behavior).set(token, turnKey);
        }
        reply?.(action);
      }
    });
    if ( outcome?.accepted && isActiveGM() ) await onResult?.(behavior, outcome.results);
    return outcome;
  }

  return function onRegionEvent(behavior, event) {
    const { token, movement } = event.data ?? {};
    if ( !token?.actor || behavior.disabled ) return;

    if ( event.name === "tokenTurnStart" && isActiveGM() ) {
      return trigger(behavior, token, "turnStart", turnFor(token));
    }
    if ( event.name !== "tokenEnter" || !movement?.id ) return;
    if ( isTeleport(movement, movementActions) && !teleportTriggers() ) {
      onMissed?.("teleport", behavior, token);
      return;
    }
    const turnKey = turnFor(token);
    const trap = rearmForTurn(behavior.system, turnKey);
    if ( !canTrigger(trap, { kind: "enter", turnKey }) ) return;

    const key = JSON.stringify([behavior.uuid, token.uuid, movement.id]);
    if ( isActiveGM() ) relay.observe(key, event.user.id, reply => trigger(behavior, token, "enter", turnKey, reply));

    // The client that moved the token is the only one that can pause or stop it.
    if ( !event.user.isSelf ) return;
    return handleTrapEntry({
      token, movement, activeGM: activeGM(),
      request: gm => relay.request(key, gm.id),
      onMissed: reason => onMissed(reason, behavior, token)
    });
  };
}
