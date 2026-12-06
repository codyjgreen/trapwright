/**
 * Trapped chests: a Tile with chest art linked to a hidden trap Region underneath it.
 * A player opens a chest from the Token HUD; the active GM sets off the linked trap if it is
 * still armed, then marks the chest open.
 */
export const CHEST_FLAG = "chest";
export const REQUEST_FLAG = "chestRequest";
export const CHEST_IMAGES = Object.freeze([
  "icons/containers/chest/chest-reinforced-steel-red.webp",
  "icons/containers/chest/chest-oak-steel-brown.webp",
  "icons/containers/chest/chest-worn-oak-tan.webp",
  "icons/containers/chest/chest-simple-box-gold-brown.webp"
]);
const ARMED = new Set(["hidden", "revealed"]);
export const OPEN_ALPHA = 0.5;

/** Closed, visible chests the token touches or stands next to (diagonals count). */
export function nearbyChests(token, tiles, { moduleId, gridSize }) {
  const left = token.x;
  const top = token.y;
  const right = left + token.width * gridSize;
  const bottom = top + token.height * gridSize;
  return tiles.filter(tile => {
    const chest = tile.flags?.[moduleId]?.[CHEST_FLAG];
    if ( !chest || chest.open || tile.hidden ) return false;
    const gapX = Math.max(0, tile.x - right, left - (tile.x + tile.width));
    const gapY = Math.max(0, tile.y - bottom, top - (tile.y + tile.height));
    return gapX < gridSize / 2 && gapY < gridSize / 2;
  });
}

/** The Tile and trap Region data for a new chest. Trap fields come from the core API afterwards. */
export function chestTileData({ x, y, gridSize, image = CHEST_IMAGES[0], moduleId, trapUuid, name = "" }) {
  return {
    texture: { src: image }, x, y, width: gridSize, height: gridSize, hidden: false,
    flags: { [moduleId]: { [CHEST_FLAG]: { trapUuid, open: false, name } } }
  };
}

/**
 * The GM side of an "open chest" request.
 * @returns {Promise<string>}  "opened", "triggered", or why it was refused.
 */
export function createChestHandler({ isActiveGM, api, moduleId, resolve, notify }) {
  return async function openChest({ token, tile, user }) {
    if ( !isActiveGM() ) return "not-gm";
    const chest = tile?.getFlag(moduleId, CHEST_FLAG);
    if ( !chest || tile.parent !== token.parent ) return "invalid";
    if ( !user.isGM && !token.actor?.testUserPermission(user, "OWNER") ) return "not-owner";
    if ( chest.open ) return "already-open";
    const gridSize = token.parent.grid.size;
    if ( !nearbyChests(token, [tile], { moduleId, gridSize }).length ) return "too-far";
    // Mark it open first so a double click cannot fire the trap twice.
    await tile.update({ alpha: OPEN_ALPHA, [`flags.${moduleId}.${CHEST_FLAG}.open`]: true });
    const trap = chest.trapUuid ? await resolve(chest.trapUuid) : null;
    let outcome = "opened";
    if ( trap && ARMED.has(trap.system.state) ) {
      await api.trigger(trap, { token });
      outcome = "triggered";
    }
    await notify?.(outcome, { token, tile, user });
    return outcome;
  };
}
