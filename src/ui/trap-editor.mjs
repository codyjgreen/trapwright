import { TRAP_STATES } from "../config.mjs";
import { presetBehaviorData } from "../region/placement.mjs";
import { tabForProblem, validateTrapSystem } from "../core/trap-validity.mjs";
import { EDITOR_SECTIONS } from "./editor-sections.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const PREFIX = "TRAPWRIGHT.Editor";
const SECTIONS = EDITOR_SECTIONS;
const PRESET_FIELDS = ["presetId", ...Object.values(SECTIONS).flat().filter(path => path !== "effectArea.mode"),
  "effectArea", "damage", "conditions", "revealOnTrigger"];

/** The keys dnd5e knows, for the editor's validation. */
function trapLookups() {
  const dnd5e = CONFIG.DND5E ?? {};
  return {
    abilities: Object.keys(dnd5e.abilities ?? {}),
    skills: Object.keys(dnd5e.skills ?? {}),
    tools: Object.keys(dnd5e.tools ?? {}),
    damageTypes: Object.keys(dnd5e.damageTypes ?? {}),
    statusIds: (CONFIG.statusEffects ?? []).map(effect => effect.id)
  };
}

/** Label every key in a dnd5e config table, sorted by label. */
function labelled(table = {}, label = entry => entry?.label) {
  return Object.fromEntries(Object.entries(table)
    .map(([key, entry]) => [key, label(entry, key) ?? key])
    .sort((a, b) => a[1].localeCompare(b[1])));
}

/**
 * Drop-down lists for the fields that hold a dnd5e key, so the GM picks "Perception" rather than
 * typing "prc". The empty choice keeps its meaning (no save, no skill), and a value dnd5e doesn't
 * know, such as a tool from another module, stays in the list so saving never loses it.
 */
function keyChoices(path, value) {
  const dnd5e = CONFIG.DND5E ?? {};
  const toolLabel = (entry, key) => entry?.label ?? globalThis.dnd5e?.documents?.Trait?.keyLabel?.(key, { trait: "tool" });
  const tables = {
    "system.save.ability": [labelled(dnd5e.abilities), `${PREFIX}.Choice.NoSave`],
    "system.detect.skill": [labelled(dnd5e.skills), `${PREFIX}.Choice.None`],
    "system.disarm.skill": [labelled(dnd5e.skills), `${PREFIX}.Choice.None`],
    "system.disarm.tool": [labelled(dnd5e.tools, toolLabel), `${PREFIX}.Choice.None`],
    damageType: [labelled(dnd5e.damageTypes), `${PREFIX}.Choice.None`],
    statusId: [Object.fromEntries((CONFIG.statusEffects ?? []).map(effect =>
      [effect.id, game.i18n.localize(effect.name ?? effect.label ?? effect.id)]).sort((a, b) => a[1].localeCompare(b[1]))), null]
  };
  const key = /^system.damage.d+.type$/.test(path) ? "damageType"
    : /^system.conditions.d+.statusId$/.test(path) ? "statusId" : path;
  const entry = tables[key];
  if ( !entry ) return {};
  const [options, blank] = entry;
  if ( !Object.keys(options).length ) return {};
  const choices = value && !(value in options) ? { [value]: value, ...options } : options;
  return blank ? { choices, blank: game.i18n.localize(blank) } : { choices };
}

export class TrapEditor extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["trapwright"],
    window: { title: `${PREFIX}.Title`, resizable: true },
    position: { width: 620, height: 560 },
    form: { handler: TrapEditor.#save, closeOnSubmit: true },
    actions: { add: TrapEditor.#add, remove: TrapEditor.#remove, resetPreset: TrapEditor.#resetPreset }
  };

  static TABS = {
    editor: {
      initial: "basics",
      tabs: Object.keys(SECTIONS).map(id => ({ id, label: `${PREFIX}.Tab.${id}` }))
    }
  };

  static PARTS = { editor: { template: "modules/trapwright/templates/trap-editor.hbs", scrollable: [".trapwright-editor-fields"] } };

  constructor(behavior, registry) {
    super({ id: `trapwright-editor-${behavior.id}` });
    this.behavior = behavior;
    this.registry = registry;
    this.draft = { name: behavior.name, system: behavior.system.toObject() };
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const fields = this.behavior.system.schema.fields;
    const { getProperty } = foundry.utils;
    const rootId = this.id;
    const inputs = (field, path, values = this.draft) => field.fields
      ? Object.values(field.fields).flatMap(child => inputs(child, `${path}.${child.name}`, values))
      : [{ field, path, value: getProperty(values, path), rootId, ...keyChoices(path, getProperty(values, path)) }];
    const sections = Object.entries(SECTIONS).map(([id, keys]) => ({
      ...context.tabs[id],
      id,
      isBasics: id === "basics",
      isEffect: id === "effect",
      fields: keys.flatMap(key => inputs(getProperty(fields, key.replaceAll(".", ".fields.")), `system.${key}`))
    }));
    const groups = ["damage", "conditions"].map(key => ({
      key, label: `${PREFIX}.List.${key}`,
      rows: this.draft.system[key].map((_entry, index) => ({
        index, fields: Object.values(fields[key].element.fields).flatMap(field =>
          inputs(field, `system.${key}.${index}.${field.name}`))
      }))
    }));
    const preset = this.registry.get(this.draft.system.presetId);
    return Object.assign(context, {
      sections, groups, preset: preset?.name ?? this.draft.system.presetId,
      canReset: Boolean(preset), name: this.draft.name, notes: this.draft.system.notes,
      shape: this.draft.system.effectArea.shape ? JSON.stringify(this.draft.system.effectArea.shape, null, 2) : ""
    });
  }

  #canEdit() {
    if ( game.users.activeGM?.isSelf && this.behavior.system.state !== TRAP_STATES.TRIGGERED ) return true;
    ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.SceneTraps.Unavailable"));
    return false;
  }

  #read(formData) {
    const { expandObject } = foundry.utils;
    const data = expandObject(formData.object);
    for ( const key of ["damage", "conditions"] ) data.system[key] = Object.values(data.system[key] ?? {});
    const shape = data.system.effectArea.shape.trim();
    data.system.effectArea.shape = shape ? JSON.parse(shape) : null;
    if ( data.system.effectArea.mode === "shape" && !data.system.effectArea.shape?.type ) {
      throw new TypeError("A custom effect area requires a shape object.");
    }
    data.name = data.name.trim();
    if ( !data.name ) throw new TypeError("A trap requires a name.");
    // Catch values the trap cannot use (an ability called "dexterity", damage "2dd6+") here,
    // rather than letting the trap fail when it fires.
    const problems = validateTrapSystem(data.system, trapLookups());
    if ( problems.length ) {
      const error = new TypeError(problems.map(problem => problem.message).join(" "));
      error.problems = problems;
      throw error;
    }
    return data;
  }

  #readOrWarn(formData) {
    try {
      return this.#read(formData);
    } catch ( error ) {
      const problems = error.problems;
      if ( !problems ) {
        ui.notifications.error(game.i18n.localize(`${PREFIX}.Invalid`));
        return undefined;
      }
      // Say what is wrong and open the tab it is on, so a field on a hidden tab is not a mystery.
      const shown = problems.slice(0, 3).map(problem => problem.message).join(" ");
      const more = problems.length > 3 ? ` ${game.i18n.format(`${PREFIX}.InvalidMore`, { count: problems.length - 3 })}.` : "";
      ui.notifications.error(`${game.i18n.localize(`${PREFIX}.InvalidFields`)} ${shown}${more}`, { permanent: true });
      this.element?.querySelector(`a[data-tab="${tabForProblem(problems[0].path)}"]`)?.click();
      return undefined;
    }
  }

  #capture() {
    const formData = new foundry.applications.ux.FormDataExtended(this.element);
    const data = this.#readOrWarn(formData);
    if ( !data ) return false;
    this.draft = { ...data, system: { ...this.draft.system, ...data.system } };
    return true;
  }

  static async #save(_event, _form, formData) {
    if ( !this.#canEdit() ) return;
    const data = this.#readOrWarn(formData);
    // Foundry closes the sheet on fulfilled handlers when closeOnSubmit is enabled.
    if ( !data ) throw new Error("Trap editor contains invalid fields.");
    await this.behavior.update(data);
  }

  static async #add(_event, button) {
    if ( !this.#capture() ) return;
    const collection = button.dataset.collection;
    const value = collection === "damage"
      ? { formula: "1d6", type: "", perUnit: "" }
      : { statusId: "prone", onFail: true, duration: "" };
    this.draft.system[collection].push(value);
    await this.render();
  }

  static async #remove(_event, button) {
    if ( !this.#capture() ) return;
    this.draft.system[button.dataset.collection].splice(Number(button.dataset.index), 1);
    await this.render();
  }

  static async #resetPreset() {
    if ( !this.#canEdit() || !this.#capture() ) return;
    const preset = this.registry.get(this.draft.system.presetId);
    if ( !preset ) return;
    const confirm = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize(`${PREFIX}.ResetPreset`) },
      content: `<p>${game.i18n.localize(`${PREFIX}.ResetHint`)}</p>`,
      rejectClose: false
    });
    if ( !confirm ) return;
    const scene = this.behavior.parent?.parent;
    const shape = this.behavior.region?.shapes?.[0];
    const scaled = presetBehaviorData(preset, this.draft.system.level, {
      origin: { x: shape?.x ?? 0, y: shape?.y ?? 0 },
      pixelsPerFoot: scene ? scene.grid.size / scene.grid.distance : 20
    });
    const defaults = new this.behavior.system.constructor(scaled, { parent: this.behavior }).toObject();
    for ( const key of PRESET_FIELDS ) this.draft.system[key] = defaults[key];
    this.draft.name = preset.name;
    await this.render();
  }
}
