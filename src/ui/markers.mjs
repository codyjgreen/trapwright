import { EFFECT_AREA_MODES, TRAP_STATES, TRAP_TYPE } from "../config.mjs";
import { isEffectShape, shapeOutline } from "../core/geometry.mjs";

export function markerState(region, user) {
  if ( !region.object?.isVisible ) return;
  const traps = region.behaviors.contents
    .filter(behavior => behavior.type === TRAP_TYPE && !behavior.disabled)
    .map(behavior => behavior.system);
  const visible = traps.filter(trap => user.isGM || trap.revealedAll || trap.revealedTo.includes(user.id));
  const active = visible.find(trap => trap.state === TRAP_STATES.TRIGGERED)
    ?? visible.find(trap => trap.state === TRAP_STATES.REVEALED)
    ?? visible.find(trap => trap.state === TRAP_STATES.HIDDEN);
  return active?.state ?? visible[0]?.state;
}

/** Maintain an inert marker per visible Region without scanning the scene on token movement. */
export function installTrapMarkers() {
  const markers = new Map();
  const areas = new Map();
  const dirty = new Map();
  let layer;
  let frame;

  function clear() {
    if ( frame !== undefined ) cancelAnimationFrame(frame);
    frame = undefined;
    dirty.clear();
    markers.clear();
    areas.clear();
    if ( layer && !layer.destroyed ) layer.destroy({ children: true });
    layer = undefined;
  }

  /** GM-only outline of effect shapes (a statue's Cone) that differ from the trigger area. */
  function paintArea(region, visible) {
    const shapes = visible && game.user.isGM ? region.behaviors.contents
      .filter(behavior => behavior.type === TRAP_TYPE && !behavior.disabled
        && behavior.system.effectArea.mode === EFFECT_AREA_MODES.SHAPE && isEffectShape(behavior.system.effectArea.shape))
      .map(behavior => behavior.system.effectArea.shape) : [];
    let area = areas.get(region.id);
    if ( !shapes.length ) {
      area?.destroy();
      areas.delete(region.id);
      return;
    }
    if ( !area ) {
      area = layer.addChildAt(new PIXI.Graphics(), 0);
      areas.set(region.id, area);
    }
    area.clear();
    for ( const shape of shapes ) {
      area.lineStyle(2, 0xd9822b, 0.8).beginFill(0xd9822b, 0.08).drawPolygon(shapeOutline(shape)).endFill();
    }
  }

  function paint(region, state) {
    paintArea(region, Boolean(state));
    let marker = markers.get(region.id);
    if ( !state ) {
      marker?.destroy();
      markers.delete(region.id);
      return;
    }
    if ( !marker ) {
      marker = layer.addChild(new PIXI.Graphics());
      markers.set(region.id, marker);
    }
    const point = region.bounds.center;
    marker.position.set(point.x, point.y);
    // Drawn at 22 px for a 100 px grid; scale with the grid so markers stay readable on 150-300 px maps.
    marker.scale.set(Math.max(1, (canvas.grid?.size ?? 100) / 100));
    const inactive = state === TRAP_STATES.SPENT || state === TRAP_STATES.DISARMED;
    marker.alpha = state === TRAP_STATES.HIDDEN ? 0.45 : 1;
    marker.clear();
    marker.lineStyle(2, 0xffffff);
    marker.beginFill(inactive ? 0x555b66 : state === TRAP_STATES.TRIGGERED ? 0xb6402e : 0x262d39);
    marker.drawPolygon([0, -11, 11, 0, 0, 11, -11, 0]);
    marker.endFill();
    marker.moveTo(-4, 0).lineTo(4, 0);
    if ( !inactive ) marker.moveTo(0, -4).lineTo(0, 4);
  }

  function schedule(region) {
    if ( !layer || !region || region.parent !== canvas.scene ) return;
    dirty.set(region.id, region);
    if ( frame !== undefined ) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      for ( const [id, changed] of dirty ) {
        const current = canvas.scene?.regions.get(id);
        paint(current ?? changed, current && markerState(current, game.user));
      }
      dirty.clear();
    });
  }

  function draw() {
    clear();
    layer = canvas.interface.addChild(new PIXI.Container());
    layer.label = "Trapwright markers";
    layer.eventMode = "none";
    for ( const region of canvas.scene.regions ) schedule(region);
  }

  Hooks.on("canvasReady", draw);
  Hooks.on("canvasTearDown", clear);
  Hooks.on("refreshRegion", object => schedule(object.document));
  Hooks.on("createRegion", schedule);
  Hooks.on("updateRegion", schedule);
  Hooks.on("deleteRegion", schedule);
  for ( const action of ["create", "update", "delete"] ) {
    Hooks.on(`${action}RegionBehavior`, behavior => schedule(behavior.region));
  }
  if ( canvas.ready ) draw();
}
