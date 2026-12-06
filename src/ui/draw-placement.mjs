import { placeTrap } from "../region/placement.mjs";

export function rectangleFromPoints(start, end, gridSize) {
  const width = Math.abs(start.x - end.x);
  const height = Math.abs(start.y - end.y);
  if ( width < 1 || height < 1 ) return;
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: width / gridSize, h: height / gridSize };
}

/** Draw a single trap rectangle with an inert preview, without intercepting other canvas use. */
export function startTrapDrawing(preset, level) {
  const scene = canvas.scene;
  const view = canvas.app.view;
  const levelId = canvas.level?.id;
  const listeners = new AbortController();
  const preview = canvas.interface.addChild(new PIXI.Graphics());
  preview.eventMode = "none";
  let pointer;
  let start;

  function position(event) {
    const screen = new PIXI.Point();
    canvas.app.renderer.events.mapPositionToPoint(screen, event.clientX, event.clientY);
    const point = canvas.stage.toLocal(screen);
    return canvas.grid.getSnappedPoint(point, { mode: CONST.GRID_SNAPPING_MODES.VERTEX });
  }

  const hook = Hooks.once("canvasTearDown", cancel);

  function cancel() {
    listeners.abort();
    Hooks.off("canvasTearDown", hook);
    if ( pointer !== undefined && view.hasPointerCapture(pointer) ) view.releasePointerCapture(pointer);
    if ( !preview.destroyed ) preview.destroy();
  }

  const options = { capture: true, signal: listeners.signal };
  function capture(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  view.addEventListener("pointerdown", event => {
    if ( event.button !== 0 || pointer !== undefined ) return;
    capture(event);
    pointer = event.pointerId;
    start = position(event);
    view.setPointerCapture(pointer);
  }, options);
  view.addEventListener("pointermove", event => {
    if ( event.pointerId !== pointer ) return;
    capture(event);
    const end = position(event);
    preview.clear().lineStyle(2, 0xffffff, 0.9).beginFill(0x2f475f, 0.4)
      .drawRect(Math.min(start.x, end.x), Math.min(start.y, end.y),
        Math.abs(end.x - start.x), Math.abs(end.y - start.y)).endFill();
  }, options);
  view.addEventListener("pointerup", event => {
    if ( event.pointerId !== pointer ) return;
    capture(event);
    const rectangle = rectangleFromPoints(start, position(event), scene.grid.size);
    if ( !rectangle ) {
      view.releasePointerCapture(pointer);
      pointer = undefined;
      preview.clear();
      return;
    }
    cancel();
    if ( game.user.isGM && canvas.ready && canvas.scene === scene ) {
      placeTrap(scene, preset, { ...rectangle, level, levelId }).catch(error => {
        console.error("Trapwright drawing", error);
        ui.notifications.error(game.i18n.localize("TRAPWRIGHT.Palette.DrawFailed"));
      });
    }
  }, options);
  view.addEventListener("pointercancel", event => {
    if ( event.pointerId === pointer ) cancel();
  }, options);
  document.addEventListener("keydown", event => {
    if ( event.key !== "Escape" ) return;
    capture(event);
    cancel();
  }, options);

  return cancel;
}
