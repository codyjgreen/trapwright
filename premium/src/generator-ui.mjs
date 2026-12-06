import { generateTraps, seededRandom } from "./generator.mjs";

const PREFIX = "TRAPWRIGHT_PREMIUM.Generator";

/** The selected Region's bounds in whole grid squares. */
export function areaFromBounds(bounds, gridSize) {
  const x = Math.ceil(bounds.x / gridSize);
  const y = Math.ceil(bounds.y / gridSize);
  return {
    x, y,
    w: Math.floor((bounds.x + bounds.width) / gridSize) - x,
    h: Math.floor((bounds.y + bounds.height) / gridSize) - y
  };
}

export async function openGenerator(api) {
  const area = canvas.regions?.controlled[0]?.document;
  if ( !area ) return ui.notifications.warn(game.i18n.localize(`${PREFIX}.SelectArea`));
  const presets = api.listPresets();
  const packs = [...new Set(presets.map(preset => preset.pack))];
  const { escapeHTML } = foundry.utils;
  const l = key => escapeHTML(game.i18n.localize(`${PREFIX}.${key}`));
  const content = `
    <div class="form-group"><label>${l("Level")}</label><input type="number" name="level" min="1" max="20" value="3"></div>
    <div class="form-group"><label>${l("Severity")}</label><select name="severity">
      <option value="">${l("Any")}</option>
      <option value="nuisance">${escapeHTML(game.i18n.localize("TRAPWRIGHT.Choices.severity.nuisance"))}</option>
      <option value="deadly">${escapeHTML(game.i18n.localize("TRAPWRIGHT.Choices.severity.deadly"))}</option></select></div>
    <div class="form-group"><label>${l("Pack")}</label><select name="pack"><option value="">${l("Any")}</option>
      ${packs.map(pack => `<option value="${escapeHTML(pack)}">${escapeHTML(pack)}</option>`).join("")}</select></div>
    <div class="form-group"><label>${l("Count")}</label><input type="number" name="count" min="1" max="3" value="2"></div>
    <div class="form-group"><label>${l("Seed")}</label><input type="number" name="seed" placeholder="${l("Random")}"></div>
    <div class="form-group"><label>${l("DeleteArea")}</label><input type="checkbox" name="deleteArea" checked></div>`;
  const values = await foundry.applications.api.DialogV2.input({
    window: { title: game.i18n.localize(`${PREFIX}.Title`) }, content, rejectClose: false
  });
  if ( !values ) return;
  const scene = area.parent;
  const level = Math.min(20, Math.max(1, Number(values.level) || 1));
  const seed = Number(values.seed);
  const layout = generateTraps(presets, {
    level, severity: values.severity, packs: values.pack ? [values.pack] : [],
    count: Math.min(3, Math.max(1, Number(values.count) || 1)),
    area: areaFromBounds(area.bounds, scene.grid.size),
    random: Number.isFinite(seed) && values.seed !== "" && values.seed !== null ? seededRandom(seed) : Math.random
  });
  if ( !layout.length ) return ui.notifications.warn(game.i18n.localize(`${PREFIX}.NoneFit`));
  for ( const { preset, x, y, w, h } of layout ) {
    await api.placeTrap(scene, preset.id, { x: x * scene.grid.size, y: y * scene.grid.size, w, h, level,
      levelId: area.levels?.first?.() ?? [...(area.levels ?? [])][0] });
  }
  if ( values.deleteArea ) await area.delete();
  ui.notifications.info(game.i18n.format(`${PREFIX}.Placed`, { count: layout.length }));
}
