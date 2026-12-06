/**
 * A minimal stand-in for the Foundry globals that src/region/trap-behavior.mjs touches, so the data model can be
 * checked in Node. Import this module before importing the behavior.
 */

/** Base class for the data fields used by the trap behavior. */
class Field {
  constructor(options = {}) {
    this.options = options;
  }
}

/** Stands in for foundry.data.fields.SchemaField. */
export class SchemaField extends Field {
  constructor(fields, options = {}) {
    super(options);
    this.fields = fields;
  }
}

/** Stands in for foundry.data.fields.ArrayField. */
export class ArrayField extends Field {
  constructor(element, options = {}) {
    super(options);
    this.element = element;
  }
}

class RegionBehaviorType {
  static events = {};
  events = new Set();
  prepareDerivedData() {}
}

globalThis.foundry = {
  abstract: { DataModel: class {} },
  data: {
    fields: {
      ArrayField,
      BooleanField: Field,
      HTMLField: Field,
      NumberField: Field,
      ObjectField: Field,
      SchemaField,
      StringField: Field
    },
    regionBehaviors: { RegionBehaviorType }
  }
};

globalThis.CONST = {
  REGION_EVENTS: { TOKEN_ENTER: "tokenEnter", TOKEN_TURN_START: "tokenTurnStart" }
};

globalThis.CONFIG = { debug: {} };

/**
 * Stand-in for foundry.utils.expandObject, which Foundry runs on every translation file. A dotted key creates nested
 * objects; setting a property on a value that is already a string throws, exactly as in Foundry ("Cannot use 'in'
 * operator"). That happens when one key is a dot-prefix of another key.
 * @param {object} object  A flat object with dotted keys.
 * @returns {object} The nested object.
 */
export function expandObject(object) {
  const expanded = {};
  for ( const [key, value] of Object.entries(object) ) {
    const parts = key.split(".");
    let target = expanded;
    for ( const part of parts.slice(0, -1) ) {
      if ( !(part in target) ) target[part] = {};
      target = target[part];
    }
    target[parts.at(-1)] = value;
  }
  return expanded;
}

/**
 * Stand-in for foundry.utils.getProperty.
 * @param {object} object  The object to read.
 * @param {string} key     A dotted path.
 * @returns {*}
 */
export function getProperty(object, key) {
  return key.split(".").reduce((value, part) => value?.[part], object);
}
