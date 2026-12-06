/**
 * Chained traps: when a trap fires, it sets off linked traps, now or after a number of combat rounds.
 * Links live in the source behavior's flags: flags["trapwright-premium"].chain = [{ uuid, delay }].
 */
export const MAX_CHAIN_DEPTH = 8;

export function normalizeLinks(raw) {
  // Form data arrives as { 0: {...}, 1: {...} }; stored data is an array.
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : [];
  return list.flatMap(link => {
    if ( typeof link?.uuid !== "string" || !link.uuid ) return [];
    const delay = Number(link.delay);
    return [{ uuid: link.uuid, delay: Number.isInteger(delay) && delay > 0 ? delay : 0 }];
  });
}

/**
 * Decide what to do with a source trap's links.
 * @param {object[]} links
 * @param {object} context
 * @param {{id: string, round: number}|null} context.combat  The started combat on this scene, if any.
 * @param {string[]} context.path  UUIDs already fired in this chain (cycle guard).
 * @returns {{now: object[], later: object[]}}  `later` entries carry the round they fall due.
 */
export function planChain(links, { combat, path }) {
  const now = [];
  const later = [];
  if ( path.length >= MAX_CHAIN_DEPTH ) return { now, later };
  for ( const link of links ) {
    if ( path.includes(link.uuid) ) continue;
    if ( link.delay && combat ) later.push({ ...link, combatId: combat.id, round: combat.round + link.delay, path });
    else now.push({ ...link, path });
  }
  return { now, later };
}

/** Split pending chain steps into those due at this combat round and those still waiting. */
export function dueSteps(pending, { combatId, round }) {
  const due = [];
  const waiting = [];
  for ( const step of pending ) {
    if ( step.combatId !== combatId ) {
      // The combat ended or changed: fire what was pending rather than losing it.
      due.push(step);
    } else if ( step.round <= round ) due.push(step);
    else waiting.push(step);
  }
  return { due, waiting };
}
