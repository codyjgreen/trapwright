import { TRAP_TYPE, TRIGGER_KINDS } from "../config.mjs";

/** The token a player most plausibly used to open a door: their character's token, else their nearest token. */
export function findInteractor(user, scene, point) {
  const owned = scene.tokens.contents.filter(token => token.actor && token.actor.testUserPermission(user, "OWNER"));
  const character = owned.find(token => token.actor === user.character);
  if ( character ) return character;
  let best;
  let bestDistance = Infinity;
  for ( const token of owned ) {
    const center = token.getCenterPoint();
    const distance = Math.hypot(center.x - point.x, center.y - point.y);
    if ( distance < bestDistance ) [best, bestDistance] = [token, distance];
  }
  return best;
}

/**
 * Fire "interact" traps when a player opens a door inside (or touching) the trap's Region.
 * Runs on the active GM, from the updateWall hook.
 */
export function createDoorTriggers({ isActiveGM, controller, onResult, getUser, openState, findToken = findInteractor, canTriggerToken = () => true }) {
  return async function onWallUpdate(wall, changes, userId) {
    if ( !isActiveGM() || changes?.ds !== openState || !wall.door ) return;
    const user = getUser(userId);
    const scene = wall.parent;
    if ( !user || user.isGM || !scene ) return;
    const [x0, y0, x1, y1] = wall.c;
    const point = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const tolerance = scene.grid.size / 2;
    for ( const region of scene.regions ) {
      for ( const behavior of region.behaviors ) {
        if ( behavior.type !== TRAP_TYPE || behavior.disabled
          || behavior.system.trigger.kind !== TRIGGER_KINDS.INTERACT ) continue;
        if ( !region.polygonTree.testPoint(point, tolerance) ) continue;
        const token = findToken(user, scene, point);
        if ( !token || !canTriggerToken(token) ) continue;
        const outcome = await controller.trigger({ behavior, token, event: { type: "trigger", kind: TRIGGER_KINDS.INTERACT } });
        if ( outcome?.accepted && isActiveGM() ) await onResult?.(behavior, outcome.results);
      }
    }
  };
}
