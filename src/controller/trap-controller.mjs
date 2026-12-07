import { EFFECT_AREA_MODES, TRAP_STATES, TRAP_TYPE } from "../config.mjs";
import { resolveTrapEffect } from "../core/resolve.mjs";
import { rearmForTurn, transitionTrap } from "../core/state-machine.mjs";

/**
 * Resolve traps on the active GM client. Transport, turn tracking, and save prompts
 * supply inputs here. The first persisted write reserves the trap before rolling.
 */
export function createTrapController({
  isActiveGM, adapter, requestSave, revealRegion, onNotice, findAreaTargets, onFired, onError = console.error
}) {
  const pending = new Set();
  // Tokens that walked into a trap that is already resolving (several creatures entering at once).
  const lateTargets = new Map();

  const revealing = new Set();

  async function notice({ behavior, token, userIds, event }) {
    if ( !isActiveGM() || behavior.disabled || pending.has(behavior.uuid) || revealing.has(behavior.region.uuid) ) return;
    revealing.add(behavior.region.uuid);
    try {
      const current = behavior.system.toObject();
      let revealed = current;
      const recipients = [];
      for ( const userId of userIds ) {
        const next = transitionTrap(revealed, { ...event, userId });
        if ( next !== revealed ) recipients.push(userId);
        revealed = next;
      }
      if ( !recipients.length ) return;

      await revealRegion(behavior, revealed);
      if ( !isActiveGM() ) return;
      // The trigger path has its own lock. Re-read state after the Region update
      // so a simultaneous firing is never overwritten by a detection.
      const state = behavior.system.state;
      const changes = { "system.revealedTo": revealed.revealedTo };
      if ( state === TRAP_STATES.HIDDEN && !pending.has(behavior.uuid) ) changes["system.state"] = revealed.state;
      await behavior.update(changes);
      await onNotice?.(behavior, token, recipients);
      return recipients;
    } finally {
      revealing.delete(behavior.region.uuid);
    }
  }

  async function manage(behavior, action) {
    if ( !["arm", "disarm", "reveal", "hide", "reset"].includes(action)
      || !isActiveGM() || behavior.type !== TRAP_TYPE || pending.has(behavior.uuid)
      || revealing.has(behavior.region.uuid) ) return false;

    const trap = behavior.system.toObject();
    const event = { type: `gm.${action}`, revealAll: action === "reveal" };
    const next = transitionTrap(trap, event);
    if ( next === trap ) return false;

    pending.add(behavior.uuid);
    revealing.add(behavior.region.uuid);
    try {
      if ( action === "reveal" || action === "hide" ) await revealRegion(behavior, next);
      if ( !isActiveGM() ) return false;
      const changes = {};
      for ( const key of ["state", "fires", "lastFiredTurn", "revealedTo", "revealedAll"] ) {
        if ( Object.hasOwn(next, key) && next[key] !== trap[key] ) changes[`system.${key}`] = next[key];
      }
      if ( Object.keys(changes).length ) await behavior.update(changes);
      return true;
    } finally {
      revealing.delete(behavior.region.uuid);
      pending.delete(behavior.uuid);
    }
  }

  /** Ask every target for its save at once, so an area trap waits for the slowest player, not the sum. */
  async function collectSaves(trap, targets, attacks) {
    if ( !trap.save?.ability ) return new Map();
    // Targets an attack missed are not asked to save.
    const settled = await Promise.allSettled(targets.map(token => token.actor && attacks.get(token.uuid)?.hit !== false && !attacks.get(token.uuid)?.error
      ? requestSave(token.actor, trap.save.ability, trap.save.dc) : undefined));
    return new Map(targets.map((token, index) => [token.uuid, settled[index]]));
  }

  async function resolveTarget(trap, token, save, sharedRolls, attack) {
    const actor = token.actor;
    if ( !actor ) return { token, status: "skipped" };
    if ( attack?.error ) throw attack.error;
    if ( attack && !attack.hit ) {
      return { token, status: "resolved", attack, effect: { parts: [], multiplier: 0, conditions: [] } };
    }
    if ( save?.status === "rejected" ) throw save.reason;
    const saveTotal = trap.save?.ability ? save?.value : undefined;
    if ( !isActiveGM() || (trap.save?.ability && !Number.isFinite(saveTotal)) ) {
      return { token, status: "cancelled" };
    }

    const effect = await resolveTrapEffect(trap, {
      saveTotal, sharedRolls, attackHit: attack?.hit, critical: attack?.critical,
      roll: (formula, options) => adapter.rollFormula(formula, actor, options)
    });
    if ( !isActiveGM() ) return { token, status: "cancelled" };
    const applied = await adapter.applyDamage(actor, effect.parts, { multiplier: effect.multiplier });
    for ( const condition of effect.conditions ) {
      if ( !isActiveGM() ) return { token, status: "cancelled" };
      await adapter.applyCondition(actor, condition.statusId, true, condition.duration);
    }
    return {
      token, status: "resolved", saveTotal, effect, attack,
      damageCancelled: applied === false
    };
  }

  /**
   * Add a token to a firing that is already under way. Returns false when the trap is not resolving,
   * so the caller can start a new firing instead.
   */
  function addTarget(behavior, token) {
    if ( !pending.has(behavior.uuid) || !token?.actor ) return false;
    const list = lateTargets.get(behavior.uuid) ?? [];
    if ( !list.some(existing => existing.uuid === token.uuid) ) list.push(token);
    lateTargets.set(behavior.uuid, list);
    return true;
  }

  async function trigger({ behavior, token, event, areaTargets, extraTargets = [], stopMovement = false, onAccepted }) {
    if ( !isActiveGM() || pending.has(behavior.uuid) ) return { accepted: false };
    pending.add(behavior.uuid);
    try {
      const trap = behavior.system.toObject();
      const armed = rearmForTurn(trap, event.turnKey);
      const fired = transitionTrap(armed, event);
      if ( fired === armed ) return { accepted: false };
      if ( event.type === "disarm" && fired.state === TRAP_STATES.DISARMED ) {
        await behavior.update({ "system.state": fired.state });
        return { accepted: true, disarmed: true };
      }
      if ( fired.state !== TRAP_STATES.TRIGGERED ) return { accepted: false };

      // A trap fired remotely (chain, puzzle plate) has no triggerer of its own: it affects
      // whoever is in its area, which may be nobody.
      const areaMode = fired.effectArea.mode !== EFFECT_AREA_MODES.TRIGGERER;
      const targets = fired.effectArea.mode === EFFECT_AREA_MODES.TRIGGERER
        ? (token ? [token] : []) : areaTargets ?? findAreaTargets?.(behavior, token, fired);
      if ( !targets ) return { accepted: false, unsupported: "effectArea" };

      await behavior.update({
        "system.state": fired.state,
        "system.fires": fired.fires,
        "system.lastFiredTurn": event.turnKey ?? ""
      });
      const results = [];
      try {
        // Answer the mover after reserving the trap. A player save can take much
        // longer than the movement timeout.
        onAccepted?.(stopMovement ? "stop" : "resume");
        // Creatures that walked in with the triggerer, or while the trap was being reserved, are
        // part of the same firing even though their documents had not caught up with the movement.
        const joined = areaMode ? [...targets, ...extraTargets, ...(lateTargets.get(behavior.uuid) ?? [])] : targets;
        const uniqueTargets = [...new Map(joined.filter(target => target?.actor).map(target => [target.uuid, target])).values()];
        // Animations start as the trap goes off, not after every player has rolled their save.
        try { onFired?.(behavior, fired, uniqueTargets); } catch ( error ) { onError(error); }
        const attacks = new Map();
        if ( fired.attack?.enabled ) {
          for ( const target of uniqueTargets ) {
            if ( !target.actor ) continue;
            // A broken attack roll fails only its own target.
            try { attacks.set(target.uuid, await adapter.rollAttack(target.actor, fired.attack.bonus)); }
            catch ( error ) { attacks.set(target.uuid, { error }); }
          }
        }
        const saves = await collectSaves(fired, uniqueTargets, attacks);
        // One damage roll per firing, shared by every target, as at the table.
        const sharedRolls = new Map();
        for ( const target of uniqueTargets ) {
          if ( !isActiveGM() ) break;
          try {
            results.push(await resolveTarget(fired, target, saves.get(target.uuid), sharedRolls, attacks.get(target.uuid)));
          } catch ( error ) {
            results.push({ token: target, status: "error" });
            onError(error);
          }
        }
      } finally {
        if ( isActiveGM() && behavior.system.state === TRAP_STATES.TRIGGERED ) {
          const resolved = transitionTrap(fired, { type: "resolve-done", revealToAll: fired.revealOnTrigger });
          const changes = { "system.state": resolved.state };
          if ( resolved.revealedAll && !fired.revealedAll ) {
            await revealRegion?.(behavior, resolved);
            changes["system.revealedAll"] = true;
          }
          if ( isActiveGM() ) await behavior.update(changes);
        }
      }
      return { accepted: true, results };
    } finally {
      pending.delete(behavior.uuid);
      lateTargets.delete(behavior.uuid);
    }
  }

  return { trigger, notice, manage, addTarget };
}
