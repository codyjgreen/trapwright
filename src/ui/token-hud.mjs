import { DETECT_ACTIONS } from "../config.mjs";
import { DISARM_ACTION, INTERACT_ACTION, nearbyDisarmTargets } from "../controller/trap-actions.mjs";

const PREFIX = "TRAPWRIGHT.Actions";

export function renderTrapActions(app, html, send) {
  const token = app.document;
  if ( !token?.actor?.isOwner ) return;
  const container = html.querySelector(".col.left") ?? html;
  container.querySelector(".trapwright-actions")?.remove();
  const controls = document.createElement("div");
  controls.className = "trapwright-actions";

  function addButton(action, icon, run) {
    const label = game.i18n.localize(`${PREFIX}.${action}`);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "control-icon";
    button.setAttribute("aria-label", label);
    button.dataset.tooltip = label;
    const image = document.createElement("i");
    image.className = icon;
    image.setAttribute("aria-hidden", "true");
    button.append(image);
    button.addEventListener("click", async event => {
      event.stopPropagation();
      button.disabled = true;
      try {
        await run();
      } catch ( error ) {
        console.error("Trapwright action request", error);
        ui.notifications.error(game.i18n.localize(`${PREFIX}.RequestFailed`));
      } finally {
        button.disabled = false;
      }
    });
    controls.append(button);
  }

  addButton(DETECT_ACTIONS.SEARCH, "fa-solid fa-magnifying-glass", () => send(token, DETECT_ACTIONS.SEARCH));
  addButton(DETECT_ACTIONS.STUDY, "fa-solid fa-book-open", () => send(token, DETECT_ACTIONS.STUDY));
  addButton(INTERACT_ACTION, "fa-solid fa-hand", () => send(token, INTERACT_ACTION));

  if ( nearbyDisarmTargets(token, game.user).length ) {
    addButton(DISARM_ACTION, "fa-solid fa-screwdriver-wrench", async () => {
      const targets = nearbyDisarmTargets(token, game.user);
      if ( !targets.length ) return;
      let uuid = targets[0].uuid;
      if ( targets.length > 1 ) {
        const escape = foundry.utils.escapeHTML;
        const options = targets.map(target =>
          `<option value="${escape(target.uuid)}">${escape(target.name)}</option>`).join("");
        const label = escape(game.i18n.localize(`${PREFIX}.disarm`));
        uuid = await foundry.applications.api.DialogV2.input({
          window: { title: label },
          content: `<label>${label} <select name="trap">${options}</select></label>`,
          ok: { callback: (_event, button) => button.form.elements.trap.value },
          rejectClose: false
        });
      }
      if ( uuid ) await send(token, DISARM_ACTION, uuid);
    });
  }
  container.append(controls);
}
