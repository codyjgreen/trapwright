/**
 * Line of sight between a token and a trap, kept free of Foundry globals so it can be tested in Node.
 * The caller supplies the wall test (see controller/sight.mjs).
 */

/**
 * The points worth looking at on a trap: its centre and its four corners. A token that can see any
 * of them can see the trap, so a wall between the token and one corner does not hide it.
 * @param {{x: number, y: number, width: number, height: number}} [bounds]
 */
export function samplePoints(bounds) {
  if ( !bounds || !Number.isFinite(bounds.x) || !Number.isFinite(bounds.y) ) return [];
  const width = Number.isFinite(bounds.width) ? bounds.width : 0;
  const height = Number.isFinite(bounds.height) ? bounds.height : 0;
  const centre = { x: bounds.x + width / 2, y: bounds.y + height / 2 };
  if ( width === 0 && height === 0 ) return [centre];
  return [
    centre,
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + width, y: bounds.y },
    { x: bounds.x + width, y: bounds.y + height },
    { x: bounds.x, y: bounds.y + height }
  ];
}

/**
 * Whether any target point can be seen from the origin.
 * @param {{x: number, y: number}} origin
 * @param {{x: number, y: number}[]} targets
 * @param {(from: object, to: object) => boolean} isBlocked  True when a wall lies between the two.
 */
export function canSeeAny(origin, targets, isBlocked) {
  if ( !origin || !targets?.length ) return false;
  for ( const target of targets ) {
    // Standing on the trap is a sighting whatever the walls say.
    if ( target.x === origin.x && target.y === origin.y ) return true;
    if ( !isBlocked(origin, target) ) return true;
  }
  return false;
}
