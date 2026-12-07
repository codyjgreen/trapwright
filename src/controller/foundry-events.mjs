import { canTrigger, rearmForTurn } from "../core/state-machine.mjs";
import { isFlyingOver } from "./area-targets.mjs";
import { handleTrapEntry } from "./movement.mjs";

/** Whether this move ended in a teleport-style action (Foundry's "displace", "blink" and similar). */
export function isTeleport(movement, actions = globalThis.CONFIG?.Token?.movement?.actions ?? {}) {
  const action = movement?.passed?.waypoints?.at(-1)?.action;
  return Boolean(action && actions[action]?.teleport);
}

/** How long a Region entry is remembered, so creatures that walked in together are all caught. */
export const ENTRY_WINDOW_MS = 5000;

export function createRegionEventHandler({
  relay, controller, activeGM, isActiveGM, combatFor, stopsMovement, onMissed, onResult,
  teleportTriggers = () => false, movementActions, canTriggerToken = () => true
}) {
  const lastTurns = new WeakMap();
  // Every creature that walked into this trap recently. Their documents can still read as outside
  // the Region when the first one sets the trap off, so they are handed to the firing directly.
  const entering = new WeakMap();

  function noteEntry(behavior, token) {
    const entries = entering.get(behavior) ?? new Map();
    entries.set(token.uuid, { token, at: Date.now() });
    entering.set(behavior, entries);
  }

  function recentEntries(behavior, except) {
    const entries = entering.get(behavior);
    if ( !entries ) return [];
    const now = Date.now();
    const recent = [];
    for ( const [uuid, entry] of entries ) {
      if ( now - entry.at > ENTRY_WINDOW_MS ) entries.delete(uuid);
      else if ( uuid !== except?.uuid ) recent.push(entry.token);
    }
    return recent;
  }

  /**
   * The key a firing is counted against. An area trap that fires on turn start has already hit
   * everyone in the room, so it counts once per round; a trap that only checks the creature whose
   * turn it is keeps counting per turn.
   */
  function turnFor(token, { round = false } = {}) {
    const combat = combatFor(token);
    if ( !combat?.started ) return null;
    return JSON.stringify(round ? [combat.id, combat.round] : [combat.id, combat.round, combat.turn]);
  }

  async function trigger(behavior, token, kind, turnKey, reply) {
    const tokenTurns = lastTurns.get(behavior);
    const event = { type: "trigger", kind, turnKey, lastTurnKey: tokenTurns?.get(token) };
    const outcome = await controller.trigger({
      behavior, token, event,
      extraTargets: kind === "enter" ? recentEntries(behavior, token) : [],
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
    // The world decides which creatures can set traps off (player characters only by default).
    if ( !canTriggerToken(token) ) return;

    if ( event.name === "tokenTurnStart" && isActiveGM() ) {
      const area = behavior.system.effectArea?.mode !== "triggerer";
      return trigger(behavior, token, "turnStart", turnFor(token, { round: area }));
    }
    if ( event.name !== "tokenEnter" || !movement?.id ) return;
    // A trap that ignores flying creatures is not set off by one passing overhead.
    if ( behavior.system.trigger?.ignoreFlying && isFlyingOver(behavior, token) ) return;
    noteEntry(behavior, token);
    // A trap that is already going off takes this creature into the same firing.
    if ( isActiveGM() && controller.addTarget?.(behavior, token) ) return;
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
