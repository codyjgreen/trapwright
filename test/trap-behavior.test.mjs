import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { ArrayField, expandObject, getProperty, SchemaField } from "./helpers/foundry-stub.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lang = JSON.parse(fs.readFileSync(path.join(root, "lang/en.json"), "utf8"));

const { MODULE_ID, TRAP_TYPE } = await import("../src/config.mjs");
const { TrapRegionBehaviorType } = await import("../src/region/trap-behavior.mjs");

/**
 * The names of every field in a schema, as Foundry's own field paths: nested fields are dotted, and fields inside an
 * ArrayField sit under "<name>.element".
 * @param {object} fields  A schema fields object.
 * @param {string} prefix  The path prefix.
 * @returns {string[]}
 */
function fieldPaths(fields, prefix = "") {
  const paths = [];
  for (const [name, field] of Object.entries(fields)) {
    paths.push(prefix + name);
    if ( field instanceof SchemaField ) paths.push(...fieldPaths(field.fields, `${prefix}${name}.`));
    if ( field instanceof ArrayField && field.element instanceof SchemaField ) {
      paths.push(...fieldPaths(field.element.fields, `${prefix}${name}.element.`));
    }
  }
  return paths;
}

const schema = TrapRegionBehaviorType.defineSchema();

test("the behavior is a RegionBehaviorType", () => {
  assert.ok(TrapRegionBehaviorType.prototype instanceof foundry.data.regionBehaviors.RegionBehaviorType);
  assert.equal(TRAP_TYPE, "trapwright.trap");
  assert.equal(MODULE_ID, "trapwright");
});

test("the schema holds every field of the trap data model", () => {
  const expected = [
    "presetId", "level", "severity",
    "trigger", "trigger.kind", "trigger.who", "trigger.alsoOnTurnStart", "trigger.firstPerTurn",
    "trigger.ignoreFlying",
    "effectArea", "effectArea.mode", "effectArea.shape",
    "save", "save.ability", "save.dc", "save.onSuccess",
    "attack", "attack.enabled", "attack.bonus",
    "damage", "damage.element.formula", "damage.element.type", "damage.element.perUnit",
    "conditions", "conditions.element.statusId", "conditions.element.onFail", "conditions.element.duration",
    "detect", "detect.action", "detect.skill", "detect.dc", "detect.passive", "detect.range",
    "disarm", "disarm.kind", "disarm.skill", "disarm.tool", "disarm.dc", "disarm.failBy",
    "disarm.failTriggers", "disarm.hint",
    "reset", "reset.kind", "reset.maxFires",
    "state", "visibleAtStart", "revealedTo", "revealedAll", "revealOnTrigger", "fires", "lastFiredTurn", "notes"
  ];
  assert.deepEqual(fieldPaths(schema).sort(), expected.sort());
});

test("new traps start hidden, unfired and on the simplest settings", () => {
  assert.equal(schema.level.options.initial, 1);
  assert.equal(schema.state.options.initial, "hidden");
  assert.equal(schema.fires.options.initial, 0);
  assert.equal(schema.revealedAll.options.initial, false);
  assert.ok(schema.revealedTo instanceof ArrayField);
  assert.equal(schema.trigger.fields.kind.options.initial, "enter");
  assert.equal(schema.trigger.fields.who.options.initial, "each");
  assert.equal(schema.effectArea.fields.mode.options.initial, "triggerer");
  assert.equal(schema.save.fields.ability.options.initial, "", "an empty ability means no saving throw");
  assert.equal(schema.save.fields.onSuccess.options.initial, "half");
  assert.equal(schema.disarm.fields.kind.options.initial, "none");
  assert.equal(schema.reset.fields.kind.options.initial, "never");
  assert.equal(schema.reset.fields.maxFires.options.initial, 0);
  assert.equal(schema.detect.fields.action.options.initial, "search");
  assert.equal(schema.detect.fields.skill.options.initial, "prc");
});

test("select fields offer their choices as translation keys", () => {
  const selects = [
    [schema.severity, "severity", ["nuisance", "deadly"]],
    [schema.state, "state", ["hidden", "revealed", "disarmed", "triggered", "spent"]],
    [schema.trigger.fields.kind, "triggerKind", ["enter", "turnStart", "interact", "manual"]],
    [schema.trigger.fields.who, "triggerWho", ["first", "each"]],
    [schema.effectArea.fields.mode, "effectAreaMode", ["triggerer", "trigger", "shape"]],
    [schema.save.fields.onSuccess, "saveSuccess", ["half", "none", "negate"]],
    [schema.detect.fields.action, "detectAction", ["search", "study"]],
    [schema.disarm.fields.kind, "disarmKind", ["none", "auto", "check", "item"]],
    [schema.reset.fields.kind, "resetKind", ["never", "nextTurn", "manual"]]
  ];
  for (const [field, group, values] of selects) {
    const choices = field.options.choices;
    assert.deepEqual(Object.keys(choices).sort(), [...values].sort(), group);
    for (const value of values) assert.equal(choices[value], `TRAPWRIGHT.Choices.${group}.${value}`);
  }
});

test("only eligible traps subscribe to matching Foundry Region events", () => {
  const model = new TrapRegionBehaviorType();
  Object.assign(model, {
    state: "hidden", fires: 0, reset: { kind: "never", maxFires: 0 },
    trigger: { kind: "enter", alsoOnTurnStart: true }
  });
  function events() {
    model.prepareDerivedData();
    return [...model.events];
  }

  assert.deepEqual(TrapRegionBehaviorType.events, {});
  assert.deepEqual(events(), ["tokenEnter", "tokenTurnStart"]);
  model.state = "disarmed";
  assert.deepEqual(events(), []);
  model.state = "spent";
  assert.deepEqual(events(), []);
  model.reset.kind = "nextTurn";
  assert.deepEqual(events(), ["tokenEnter", "tokenTurnStart"]);
  model.fires = model.reset.maxFires = 2;
  assert.deepEqual(events(), []);
  model.state = "revealed";
  model.fires = 0;
  model.trigger = { kind: "turnStart" };
  assert.deepEqual(events(), ["tokenTurnStart"]);
  model.trigger = { kind: "manual" };
  assert.deepEqual(events(), []);
});

test("event handlers log only on the triggering user's client, and only when debug is on", async () => {
  const logged = [];
  const original = console.debug;
  console.debug = (...args) => logged.push(args);
  const self = { region: { name: "Trip wire" }, behavior: { name: "Trap" }, state: "hidden" };
  const event = user => ({ name: "tokenEnter", user, data: { token: { name: "Hero" }, movement: {} } });
  try {
    await TrapRegionBehaviorType.prototype._handleRegionEvent.call(self, event({ isSelf: true }));
    assert.equal(logged.length, 0, "quiet by default");

    CONFIG.debug.trapwright = true;
    await TrapRegionBehaviorType.prototype._handleRegionEvent.call(self, event({ isSelf: true }));
    await TrapRegionBehaviorType.prototype._handleRegionEvent.call(self, event({ isSelf: false }));
    assert.equal(logged.length, 1);
    assert.equal(logged[0][0], "trapwright |");
    assert.equal(logged[0][1], "region event");
    assert.deepEqual(logged[0][2], {
      event: "tokenEnter", region: "Trip wire", behavior: "Trap", state: "hidden", token: "Hero", hasMovement: true
    });
  } finally {
    console.debug = original;
    CONFIG.debug.trapwright = false;
  }
});

test("the language file survives Foundry's translation loader", () => {
  // Foundry runs expandObject on the file and drops all of it if one key is a dot-prefix of another.
  assert.doesNotThrow(() => expandObject(lang), "no key may be a dot-prefix of another key");
  const expanded = expandObject(lang);
  assert.equal(getProperty(expanded, "TYPES.RegionBehavior.trapwright.trap"), "Trap");
  assert.equal(getProperty(expanded, "TRAPWRIGHT.Label.Level"), "Level");
  assert.equal(getProperty(expanded, "TRAPWRIGHT.Choices.state.hidden"), "Hidden");
});

test("every field and choice has an English label", () => {
  // Foundry reads field labels from "<LOCALIZATION_PREFIXES[0]>.FIELDS.<field path>.label", and the label is itself a
  // translation key (Localization.localizeSchema).
  const prefix = TrapRegionBehaviorType.LOCALIZATION_PREFIXES[0];
  const fields = getProperty(expandObject(lang), `${prefix}.FIELDS`);
  for ( const fieldPath of fieldPaths(schema) ) {
    const labelKey = getProperty(fields, `${fieldPath}.label`);
    assert.ok(labelKey, `missing label for ${fieldPath}`);
    assert.equal(typeof lang[labelKey], "string", `${labelKey} has text`);
  }
  const choiceKeys = new Set(Object.values(schema).flatMap(function collect(field) {
    if ( field instanceof SchemaField ) return Object.values(field.fields).flatMap(collect);
    if ( field instanceof ArrayField ) return collect(field.element);
    return Object.values(field.options.choices ?? {});
  }));
  for ( const key of choiceKeys ) assert.equal(typeof lang[key], "string", `missing label for ${key}`);
  assert.equal(lang["TYPES.RegionBehavior.trapwright.trap"], "Trap");
});
