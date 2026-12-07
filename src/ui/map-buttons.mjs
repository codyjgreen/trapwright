import { EFFECT_AREA_MODES, TRAP_TYPE } from "../config.mjs";
import { mapButtons } from "./map-buttons-model.mjs";
import { TrapEditor } from "./trap-editor.mjs";

const MODULE_ID = "trapwright";

/**
 * Small GM-only buttons beside every trap on the map: show or hide it, switch it off or on,
 * set it off, and edit it, without opening the Scene Traps panel. They sit just outside the
 * trap's top-right corner, keep their size at any zoom, and follow the map as it pans.
 */
export function installMapButtons({ controller, postResult, getRegistry, isActiveGM }) {
  const editors = new WeakMap();
  let root;
  let frame;

  const enabled = () => game.user?.isGM && game.settings.get(MODULE_ID, "mapButtons") && canvas?.ready;

  function container() {
    if ( root?.isConnected ) return root;
    root = document.createElement("div");
    root.id = "trapwright-map-buttons";
    root.addEventListener("click", onClick);
    // Clicks on the buttons must not reach the canvas underneath.
    root.addEventListener("pointerdown", event => { if ( event.target.closest("button") ) event.stopPropagation(); });
    // Same layer as Foundry's map HUD: above the board, below the sidebar, hotbar and windows.
    document.body.append(root);
    return root;
  }

  function traps() {
    return canvas.scene?.regions.contents.flatMap(region => region.behaviors.contents
      .filter(behavior => behavior.type === TRAP_TYPE && !behavior.disabled && region.object?.isVisible !== false)) ?? [];
  }

  function draw() {
    frame = undefined;
    if ( !enabled() ) {
      root?.replaceChildren();
      return;
    }
    const host = container();
    const scale = canvas.stage.scale.x;
    // Zoomed far out, a cluster of buttons on every trap would hide the map.
    if ( scale < 0.25 ) return host.replaceChildren();
    const view = canvas.app.view.getBoundingClientRect();
    const groups = [];
    const perRegion = new Map();
    for ( const behavior of traps() ) {
      // Several traps in one Region share its corner: stack their groups downwards.
      const region = behavior.region;
      const offset = perRegion.get(region.id) ?? 0;
      perRegion.set(region.id, offset + 1);
      const corner = canvas.stage.toGlobal({ x: region.bounds.right, y: region.bounds.top });
      const group = document.createElement("div");
      group.className = "trapwright-map-group";
      group.dataset.trap = behavior.uuid;
      group.style.left = `${view.left + corner.x + 4}px`;
      group.style.top = `${view.top + corner.y + (offset * 112)}px`;
      const buttons = mapButtons(behavior.name, behavior.system, {
        format: (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key)),
        names: ids => ids.map(id => game.users.get(id)?.name ?? "?")
      });
      for ( const spec of buttons ) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `trapwright-map-button${spec.active ? " active" : ""}`;
        button.dataset.action = spec.action;
        if ( spec.operation ) button.dataset.operation = spec.operation;
        button.dataset.tooltip = spec.tooltip;
        button.dataset.tooltipDirection = "RIGHT";
        button.setAttribute("aria-label", spec.tooltip);
        button.disabled = Boolean(spec.disabled);
        button.innerHTML = `<i class="${spec.icon}" inert></i>`;
        group.append(button);
      }
      groups.push(group);
    }
    host.replaceChildren(...groups);
  }

  const refresh = () => { frame ??= requestAnimationFrame(draw); };

  async function onClick(event) {
    const button = event.target.closest("button[data-action]");
    const behavior = button && fromUuidSync(button.closest("[data-trap]")?.dataset.trap);
    if ( !behavior ) return;
    const { action, operation } = button.dataset;
    if ( action === "edit" ) return edit(behavior);
    if ( !isActiveGM() ) return ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.SceneTraps.ActiveGM"));
    button.disabled = true;
    try {
      if ( action === "trigger" ) await trigger(behavior);
      else if ( !await controller.manage(behavior, operation) ) {
        ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.SceneTraps.Unavailable"));
      }
    } finally {
      refresh();
    }
  }

  async function trigger(behavior) {
    const token = canvas.tokens.controlled[0]?.document;
    const mode = behavior.system.effectArea.mode;
    if ( mode === EFFECT_AREA_MODES.TRIGGERER && !token?.actor ) {
      return ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.SceneTraps.SelectToken"));
    }
    const areaTargets = mode === EFFECT_AREA_MODES.TRIGGER
      ? canvas.scene.tokens.contents.filter(candidate => candidate.actor && candidate.testInsideRegion(behavior.region))
      : undefined;
    const outcome = await controller.trigger({ behavior, token: token ?? null, areaTargets, event: { type: "gm.trigger" } });
    if ( outcome.accepted ) await postResult(behavior, outcome.results);
    else ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.SceneTraps.Unavailable"));
  }

  async function edit(behavior) {
    const registry = getRegistry();
    if ( !registry ) return;
    let editor = editors.get(behavior);
    if ( !editor?.rendered ) {
      editor = new TrapEditor(behavior, registry);
      editors.set(behavior, editor);
    }
    await editor.render({ force: true });
  }

  for ( const hook of ["canvasReady", "canvasPan", "canvasTearDown", "createRegion", "updateRegion", "deleteRegion",
    "createRegionBehavior", "updateRegionBehavior", "deleteRegionBehavior", "refreshRegion", "sightRefresh"] ) {
    Hooks.on(hook, refresh);
  }
  window.addEventListener("resize", refresh);
  refresh();
  return { refresh };
}
