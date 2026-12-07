/**
 * The party level the palette starts at, kept free of Foundry globals so it can be tested.
 */
import { isTrapLevel } from "../core/scaling.mjs";

/**
 * The average level of the characters a player owns, rounded, between 1 and 20. Level 0 actors
 * (vehicles, mounts, companions without classes) are skipped. A world with no such character starts
 * at level 1.
 * @param {object[]} actors  Actor documents.
 */
export function averagePartyLevel(actors = []) {
  const levels = actors
    .filter(actor => actor?.hasPlayerOwner === true && actor.system?.details?.level >= 1)
    .map(actor => actor.system.details.level);
  if ( !levels.length ) return 1;
  const average = Math.round(levels.reduce((total, level) => total + level, 0) / levels.length);
  return Math.min(20, Math.max(1, average));
}

/** A level remembered from an earlier visit, or null when it is not usable. */
export function rememberedLevel(stored) {
  if ( typeof stored !== "string" || !stored.trim() ) return null;
  const level = Number(stored);
  return isTrapLevel(level) ? level : null;
}
