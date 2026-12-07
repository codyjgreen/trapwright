/**
 * Which creatures can set a trap off. The world setting chooses between player characters only
 * (the default) and every creature; GM triggers, chains and api.trigger are never filtered.
 */

export const TRIGGER_WHO_MODES = Object.freeze({ PLAYERS: "players", ALL: "all" });

/**
 * @param {object} token  A token document (or anything with an `actor`).
 * @param {string} [mode]  One of TRIGGER_WHO_MODES.
 */
export function canSetOffTrap(token, mode = TRIGGER_WHO_MODES.PLAYERS) {
  const actor = token?.actor;
  if ( !actor ) return false;
  if ( mode === TRIGGER_WHO_MODES.ALL ) return true;
  // A player owns it, or it is a dnd5e character type (which covers prep worlds where nobody owns it yet).
  return actor.hasPlayerOwner === true || actor.type === "character";
}
