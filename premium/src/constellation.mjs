/**
 * Constellation floor tiles (Pack 1 puzzle): star plates laid out in a constellation shape.
 * Stepping on the stars in order disarms the linked trap; a wrong star sets it off.
 */

/** Star patterns in a unit square, listed in the order the stars must be pressed. */
export const CONSTELLATIONS = Object.freeze({
  3: [[0.1, 0.8], [0.5, 0.1], [0.9, 0.8]],
  4: [[0.1, 0.2], [0.4, 0.5], [0.7, 0.3], [0.9, 0.9]],
  5: [[0.5, 0.05], [0.9, 0.4], [0.75, 0.95], [0.25, 0.95], [0.1, 0.4]],
  6: [[0.05, 0.5], [0.3, 0.2], [0.5, 0.55], [0.7, 0.15], [0.95, 0.45], [0.6, 0.95]],
  7: [[0.05, 0.1], [0.3, 0.25], [0.5, 0.15], [0.7, 0.4], [0.95, 0.3], [0.8, 0.85], [0.35, 0.8]]
});

/**
 * Whole-square plate positions inside an area (in grid squares). Plates never overlap.
 * @returns {{x:number, y:number, order:number}[]}  Square coordinates, or [] if the area is too small.
 */
export function constellationLayout(count, area) {
  const pattern = CONSTELLATIONS[count];
  if ( !pattern || area.w < 3 || area.h < 3 ) return [];
  const used = new Set();
  const plates = [];
  for ( const [index, [u, v]] of pattern.entries() ) {
    const x = area.x + Math.round(u * (area.w - 1));
    const y = area.y + Math.round(v * (area.h - 1));
    const key = `${x},${y}`;
    if ( used.has(key) ) return [];
    used.add(key);
    plates.push({ x, y, order: index + 1 });
  }
  return plates;
}

/** Region data for each star plate. */
export function plateRegions(plates, { gridSize, group, trapUuid, levelId, name = "Star" }) {
  return plates.map(({ x, y, order }) => ({
    name: `${name} ${order}`,
    color: "#e0b341",
    visibility: 2,
    ...(levelId ? { levels: [levelId] } : {}),
    shapes: [{ type: "ellipse", x: (x + 0.5) * gridSize, y: (y + 0.5) * gridSize,
      radiusX: gridSize * 0.4, radiusY: gridSize * 0.4 }],
    behaviors: [{ type: "trapwright-premium.puzzle", name: `${name} ${order}`,
      system: { group, order, trapUuid: order === 1 ? trapUuid : "" } }]
  }));
}
