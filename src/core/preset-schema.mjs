import {
  DETECT_ACTIONS, DISARM_KINDS, EFFECT_AREA_MODES, RESET_KINDS, SAVE_SUCCESS,
  SEVERITIES, TRIGGER_KINDS, TRIGGER_WHO
} from "../config.mjs";
import { isEffectShape } from "./geometry.mjs";
import { isTrapLevel } from "./scaling.mjs";

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const string = value => typeof value === "string";
const nonblank = value => string(value) && value.trim().length > 0;
const integer = Number.isSafeInteger;
const nonnegative = value => integer(value) && value >= 0;
const positive = value => integer(value) && value > 0;
const boolean = value => typeof value === "boolean";
const choice = values => value => Object.values(values).includes(value);
const band = value => Array.isArray(value) && value.length === 2
  && value.every(isTrapLevel) && value[0] <= value[1];

const fields = {
  trigger: { kind: choice(TRIGGER_KINDS), who: choice(TRIGGER_WHO), alsoOnTurnStart: boolean, firstPerTurn: boolean },
  effectArea: { mode: choice(EFFECT_AREA_MODES), shape: value => value === null || object(value) },
  save: { ability: string, dc: nonnegative, onSuccess: choice(SAVE_SUCCESS) },
  attack: { enabled: boolean, bonus: integer },
  damage: { formula: nonblank, type: string, perUnit: string },
  conditions: { statusId: nonblank, onFail: boolean, duration: string },
  detect: { action: choice(DETECT_ACTIONS), skill: string, dc: nonnegative, passive: boolean, range: nonnegative },
  disarm: { kind: choice(DISARM_KINDS), skill: string, tool: string, dc: nonnegative, failBy: positive,
    failTriggers: boolean, hint: string },
  reset: { kind: choice(RESET_KINDS), maxFires: nonnegative },
  defaultSize: { w: value => Number.isFinite(value) && value > 0, h: value => Number.isFinite(value) && value > 0 },
  afterTrigger: { state: value => value === "spent", revealToAll: boolean }
};

const scalable = ["save", "attack", "detect", "disarm", "damage", "effectArea"];

/** Validate the shared JSON format. Returns field paths for errors. Extensions may add metadata. */
export function validatePreset(preset) {
  const errors = [];
  function check(value, path, validate) {
    if ( !validate(value) ) errors.push(path);
  }
  function group(value, key, path, required = []) {
    if ( !object(value) ) {
      errors.push(path);
      return;
    }
    for ( const [field, validate] of Object.entries(fields[key]) ) {
      if ( Object.hasOwn(value, field) || required.includes(field) ) {
        check(value[field], `${path}.${field}`, validate);
      }
    }
  }
  function list(value, key, path, requiredField) {
    if ( !Array.isArray(value) ) {
      errors.push(path);
      return;
    }
    value.forEach((entry, index) => group(entry, key, `${path}[${index}]`, [requiredField]));
  }

  if ( !object(preset) ) return ["preset"];
  check(preset.id, "id", value => string(value) && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value));
  check(preset.name, "name", nonblank);
  check(preset.source, "source", nonblank);
  if ( object(preset.severity) ) {
    if ( !Object.keys(preset.severity).length ) errors.push("severity");
    for ( const [key, levels] of Object.entries(preset.severity) ) {
      check(levels, `severity.${key}`, value => choice(SEVERITIES)(key) && band(value));
    }
  } else {
    errors.push("severity");
  }
  group(preset.trigger, "trigger", "trigger", ["kind"]);
  group(preset.effectArea, "effectArea", "effectArea", ["mode"]);
  if ( preset.effectArea?.mode === EFFECT_AREA_MODES.SHAPE ) check(preset.effectArea.shape, "effectArea.shape", isEffectShape);
  group(preset.defaultSize, "defaultSize", "defaultSize", ["w", "h"]);
  for ( const key of ["save", "attack", "detect", "disarm", "reset", "afterTrigger"] ) {
    if ( Object.hasOwn(preset, key) ) group(preset[key], key, key);
  }
  if ( Object.hasOwn(preset, "damage") ) list(preset.damage, "damage", "damage", "formula");
  if ( Object.hasOwn(preset, "conditions") ) list(preset.conditions, "conditions", "conditions", "statusId");
  for ( const key of ["icon", "sound", "text"] ) {
    if ( Object.hasOwn(preset, key) ) check(preset[key], key, string);
  }
  // Optional: place the trap already revealed to everyone.
  if ( Object.hasOwn(preset, "visibleAtStart") ) check(preset.visibleAtStart, "visibleAtStart", boolean);

  if ( !Object.hasOwn(preset, "scaling") ) return errors;
  if ( !Array.isArray(preset.scaling) ) return [...errors, "scaling"];
  const seen = new Set();
  for ( const [index, entry] of preset.scaling.entries() ) {
    const path = `scaling[${index}]`;
    if ( !object(entry) ) {
      errors.push(path);
      continue;
    }
    if ( band(entry.levels) ) {
      const [min, max] = entry.levels;
      for ( let level = min; level <= max; level++ ) {
        if ( seen.has(level) && !errors.includes(`${path}.levels`) ) errors.push(`${path}.levels`);
        seen.add(level);
      }
    } else {
      errors.push(`${path}.levels`);
    }
    for ( const key of Object.keys(entry) ) {
      if ( key === "levels" ) continue;
      if ( !scalable.includes(key) ) errors.push(`${path}.${key}`);
      else if ( key === "damage" ) list(entry[key], key, `${path}.${key}`, "formula");
      else if ( key === "effectArea" ) {
        const merged = { ...preset.effectArea, ...entry.effectArea,
          shape: { ...preset.effectArea?.shape, ...entry.effectArea?.shape } };
        if ( !object(entry.effectArea) || (merged.mode === EFFECT_AREA_MODES.SHAPE && !isEffectShape(merged.shape)) ) {
          errors.push(`${path}.effectArea`);
        }
      }
      else group(entry[key], key, `${path}.${key}`);
    }
  }
  return errors;
}
