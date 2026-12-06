import { TRAP_TYPE } from "../config.mjs";

/** A Region may contain more than one trap, so reveal it to their combined audience. */
export async function revealTrapRegion(behavior, revealedTrap) {
  const region = behavior.region;
  const { REGION_VISIBILITY, DOCUMENT_OWNERSHIP_LEVELS } = CONST;
  const revealedTo = new Set();
  let revealedAll = false;
  for ( const candidate of region.behaviors ) {
    if ( candidate.type !== TRAP_TYPE ) continue;
    const trap = candidate === behavior ? revealedTrap : candidate.system;
    revealedAll ||= trap.revealedAll;
    for ( const id of trap.revealedTo ) revealedTo.add(id);
  }

  const ownership = { default: DOCUMENT_OWNERSHIP_LEVELS.NONE };
  for ( const id of Object.keys(region.ownership ?? {}) ) {
    if ( id !== "default" && !revealedTo.has(id) ) ownership[id] = DOCUMENT_OWNERSHIP_LEVELS.NONE;
  }
  for ( const id of revealedTo ) {
    ownership[id] = Math.max(DOCUMENT_OWNERSHIP_LEVELS.OBSERVER, region.ownership?.[id] ?? 0);
  }
  await region.update({
    visibility: revealedAll ? REGION_VISIBILITY.ALWAYS
      : revealedTo.size ? REGION_VISIBILITY.OBSERVER : REGION_VISIBILITY.GAMEMASTER,
    ownership
  });
}
