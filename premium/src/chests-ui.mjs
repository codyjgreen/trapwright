import { CHEST_FLAG, CHEST_IMAGES, REQUEST_FLAG, chestTileData, nearbyChests } from "./chests.mjs";
import { MODULE_ID } from "./puzzle.mjs";

const PREFIX = "TRAPWRIGHT_PREMIUM.Chest";
const l = key => game.i18n.localize(`${PREFIX}.${key}`);

/** Place a chest Tile with a hidden trap Region under it. Returns { tile, trap }. */
export async function placeChest(api, scene, { x, y, presetId = "srd.poisoned-needle", level = 1, image = CHEST_IMAGES[0], name = "" }) {
  if ( !game.user.isGM ) throw new Error("Only a GM can place a chest.");
  const size = scene.grid.size;
  const snapped = { x: Math.floor(x / size) * size, y: Math.floor(y / size) * size };
  const region = await api.placeTrap(scene, presetId, { ...snapped, w: 1, h: 1, level });
  const trap = region.behaviors.contents[0];
  const [tile] = await scene.createEmbeddedDocuments("Tile", [chestTileData({
    ...snapped, gridSize: size, image, moduleId: MODULE_ID, trapUuid: trap.uuid, name: name || trap.name
  })]);
  return { tile, trap };
}

export async function openChestDialog(api) {
  const presets = api.listPresets().filter(preset => preset.trigger.kind === "interact" || preset.id === "srd.poisoned-needle");
  const { escapeHTML } = foundry.utils;
  const content = `
    <div class="form-group"><label>${escapeHTML(l("Trap"))}</label><select name="preset">
      ${presets.map(p => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name)}</option>`).join("")}</select></div>
    <div class="form-group"><label>${escapeHTML(l("Level"))}</label><input type="number" name="level" min="1" max="20" value="3"></div>
    <div class="form-group"><label>${escapeHTML(l("Image"))}</label><select name="image">
      ${CHEST_IMAGES.map((src, i) => `<option value="${escapeHTML(src)}">${escapeHTML(l("Style"))} ${i + 1}</option>`).join("")}</select></div>
    <p class="hint">${escapeHTML(l("PlaceHint"))}</p>`;
  const values = await foundry.applications.api.DialogV2.input({
    window: { title: l("Title") }, content, rejectClose: false
  });
  if ( !values ) return;
  ui.notifications.info(l("ClickToPlace"));
  const point = await new Promise(resolve => {
    canvas.stage.once("pointerdown", event => resolve(event.getLocalPosition(canvas.stage)));
  });
  await placeChest(api, canvas.scene, {
    x: point.x, y: point.y, presetId: values.preset,
    level: Math.min(20, Math.max(1, Number(values.level) || 1)), image: values.image
  });
}

/** Token HUD: an "Open chest" button when the token stands next to a closed chest. */
export function renderChestButton(app, html) {
  const token = app.document;
  if ( !token?.actor?.isOwner ) return;
  const container = html.querySelector(".col.left") ?? html;
  container.querySelector(".trapwright-premium-chest")?.remove();
  const chests = nearbyChests(token, token.parent.tiles.contents, { moduleId: MODULE_ID, gridSize: token.parent.grid.size });
  if ( !chests.length ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-icon trapwright-premium-chest";
  button.dataset.tooltip = l("Open");
  button.setAttribute("aria-label", l("Open"));
  button.innerHTML = '<i class="fa-solid fa-box-open" aria-hidden="true"></i>';
  button.addEventListener("click", async event => {
    event.stopPropagation();
    button.disabled = true;
    try {
      await sendOpenRequest(token, chests[0]);
    } finally {
      button.disabled = false;
    }
  });
  container.append(button);
}

export async function sendOpenRequest(token, tile) {
  const gm = game.users.activeGM;
  if ( !gm ) return ui.notifications.warn(l("NoGM"));
  return ChatMessage.implementation.create({
    content: game.i18n.format(`${PREFIX}.Requested`, { name: token.name }),
    whisper: [gm.id],
    flags: { [MODULE_ID]: { [REQUEST_FLAG]: { tokenUuid: token.uuid, tileUuid: tile.uuid } } }
  });
}

const UUID = {
  token: /^Scene\.[a-zA-Z0-9]+\.Token\.[a-zA-Z0-9]+$/,
  tile: /^Scene\.[a-zA-Z0-9]+\.Tile\.[a-zA-Z0-9]+$/
};

/** Active GM: validate a request message and open the chest. */
export async function handleOpenRequest(message, userId, openChest) {
  if ( !game.users.activeGM?.isSelf || message.author?.id !== userId ) return;
  const request = message.getFlag(MODULE_ID, REQUEST_FLAG);
  if ( !request || !UUID.token.test(request.tokenUuid ?? "") || !UUID.tile.test(request.tileUuid ?? "") ) return;
  const [token, tile] = await Promise.all([fromUuid(request.tokenUuid), fromUuid(request.tileUuid)]);
  const user = game.users.get(userId);
  if ( !token || !tile || !user || token.parent.id !== user.viewedScene ) return;
  return openChest({ token, tile, user });
}

export { CHEST_FLAG };
