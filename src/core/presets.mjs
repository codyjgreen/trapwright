import { validatePreset } from "./preset-schema.mjs";

/** Free and premium modules register through the same checked catalog. */
export function createPresetRegistry() {
  const entries = new Map();

  return {
    registerPresets(source, presets) {
      if ( !Array.isArray(presets) || typeof source !== "string" || !source.trim() ) {
        throw new TypeError("Preset registration requires a source and an array of presets.");
      }
      const additions = new Map();
      for ( const preset of presets ) {
        const errors = validatePreset(preset);
        if ( errors.length ) throw new TypeError(`Invalid trap preset ${preset?.id ?? ""}: ${errors.join(", ")}`);
        if ( entries.has(preset.id) || additions.has(preset.id) ) {
          throw new Error(`Duplicate trap preset ID: ${preset.id}`);
        }
        additions.set(preset.id, { ...structuredClone(preset), pack: source });
      }
      for ( const [id, preset] of additions ) entries.set(id, preset);
    },

    get(presetId) {
      return structuredClone(entries.get(presetId));
    },

    list() {
      return structuredClone([...entries.values()]);
    }
  };
}
