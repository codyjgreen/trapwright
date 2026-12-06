/**
 * Random trap generator. Pure: the caller supplies presets, the area and a random source.
 */

/** Presets usable at `level`, optionally filtered by severity and pack, with a selection weight. */
export function candidates(presets, { level, severity = "", packs = [] }) {
  return presets.flatMap(preset => {
    const band = Object.entries(preset.severity).find(([, [min, max]]) => level >= min && level <= max);
    if ( !band ) return [];
    if ( severity && band[0] !== severity ) return [];
    if ( packs.length && !packs.includes(preset.pack) ) return [];
    // Themed packs are preferred over the starter set when a theme is chosen.
    const weight = (preset.weight ?? 1) * (packs.length && preset.pack !== "Trapwright" ? 2 : 1);
    return [{ preset, weight }];
  });
}

export function pickWeighted(pool, random) {
  const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = random() * total;
  for ( const entry of pool ) {
    roll -= entry.weight;
    if ( roll < 0 ) return entry;
  }
  return pool.at(-1);
}

/**
 * Lay out up to `count` traps inside a rectangle (grid squares), without overlaps and a one-square gap.
 * @returns {{preset: object, x: number, y: number, w: number, h: number}[]}  Positions in grid squares.
 */
export function generateTraps(presets, { level, severity, packs, count = 2, area, random = Math.random, attempts = 60 }) {
  const pool = candidates(presets, { level, severity, packs });
  const placed = [];
  if ( !pool.length ) return placed;
  const overlaps = (a, b) => a.x < b.x + b.w + 1 && b.x < a.x + a.w + 1 && a.y < b.y + b.h + 1 && b.y < a.y + a.h + 1;
  const used = new Set();
  for ( let n = 0; n < count; n++ ) {
    // Prefer variety: avoid repeating a preset while others remain.
    const fresh = pool.filter(entry => !used.has(entry.preset.id));
    const { preset } = pickWeighted(fresh.length ? fresh : pool, random);
    const w = Math.min(preset.defaultSize.w, area.w);
    const h = Math.min(preset.defaultSize.h, area.h);
    for ( let attempt = 0; attempt < attempts; attempt++ ) {
      const spot = {
        x: area.x + Math.floor(random() * (area.w - w + 1)),
        y: area.y + Math.floor(random() * (area.h - h + 1)), w, h
      };
      if ( placed.some(other => overlaps(spot, other)) ) continue;
      placed.push({ preset, ...spot });
      used.add(preset.id);
      break;
    }
  }
  return placed;
}

/** A small seeded generator so a GM can reproduce a layout. */
export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}
