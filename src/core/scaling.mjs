/** Shared by preset validation and the level picker. */
export function isTrapLevel(level) {
  return Number.isInteger(level) && level >= 1 && level <= 20;
}

/** Apply the matching band to a copy of the preset. Unlisted levels use base values. */
export function scalePreset(preset, level) {
  if ( !isTrapLevel(level) ) throw new RangeError("Trap level must be an integer between 1 and 20.");

  const scaled = structuredClone(preset);
  const band = scaled.scaling?.find(({ levels: [min, max] }) => level >= min && level <= max);
  if ( band ) {
    for ( const key of ["save", "attack", "detect", "disarm"] ) {
      if ( band[key] ) scaled[key] = { ...scaled[key], ...band[key] };
    }
    if ( band.damage ) scaled.damage = band.damage;
    if ( band.effectArea ) {
      const { shape, ...rest } = band.effectArea;
      scaled.effectArea = { ...scaled.effectArea, ...rest };
      if ( shape ) scaled.effectArea.shape = { ...scaled.effectArea.shape, ...shape };
    }
  }
  return { ...scaled, level };
}
