import { areaFromBounds } from "./generator-ui.mjs";
import { constellationLayout, plateRegions } from "./constellation.mjs";

const PREFIX = "TRAPWRIGHT_PREMIUM.Constellation";

export async function openConstellation(api) {
  const area = canvas.regions?.controlled[0]?.document;
  if ( !area ) return ui.notifications.warn(game.i18n.localize(`${PREFIX}.SelectArea`));
  const scene = area.parent;
  const traps = api.listTraps(scene).filter(trap => trap.parent !== area);
  if ( !traps.length ) return ui.notifications.warn(game.i18n.localize(`${PREFIX}.NoTraps`));
  const { escapeHTML } = foundry.utils;
  const l = key => escapeHTML(game.i18n.localize(`${PREFIX}.${key}`));
  const content = `
    <div class="form-group"><label>${l("Trap")}</label><select name="trap">
      ${traps.map(trap => `<option value="${escapeHTML(trap.uuid)}">${escapeHTML(trap.parent.name)}</option>`).join("")}</select></div>
    <div class="form-group"><label>${l("Stars")}</label><input type="number" name="stars" min="3" max="7" value="5"></div>
    <div class="form-group"><label>${l("DeleteArea")}</label><input type="checkbox" name="deleteArea" checked></div>
    <p class="hint">${l("Hint")}</p>`;
  const values = await foundry.applications.api.DialogV2.input({
    window: { title: game.i18n.localize(`${PREFIX}.Title`) }, content, rejectClose: false
  });
  if ( !values ) return;
  const count = Math.min(7, Math.max(3, Number(values.stars) || 5));
  const plates = constellationLayout(count, areaFromBounds(area.bounds, scene.grid.size));
  if ( !plates.length ) return ui.notifications.warn(game.i18n.localize(`${PREFIX}.TooSmall`));
  const group = `constellation-${foundry.utils.randomID(6)}`;
  const levelId = area.levels?.first?.() ?? [...(area.levels ?? [])][0];
  await scene.createEmbeddedDocuments("Region", plateRegions(plates, {
    gridSize: scene.grid.size, group, trapUuid: values.trap, levelId,
    name: game.i18n.localize(`${PREFIX}.Star`)
  }));
  if ( values.deleteArea ) await area.delete();
  ui.notifications.info(game.i18n.format(`${PREFIX}.Placed`, { count }));
}
