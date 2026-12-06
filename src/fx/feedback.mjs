/** Built-in feedback every client plays when a trap goes off: a short sound and a 300 ms flash. */
export const DEFAULT_SOUND = "sounds/lock.wav";

export function prefersReducedMotion() {
  return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

export function playTrapFeedback(behavior, { sound = DEFAULT_SOUND, volume = 0.6, flash = true } = {}) {
  if ( sound ) foundry.audio.AudioHelper.play({ src: sound, volume, autoplay: true, loop: false }, false);
  const region = behavior.region;
  if ( !flash || prefersReducedMotion() || !region || !canvas.ready ) return;
  if ( region.object?.isVisible ) return flashRegion(region);
  // A trap hidden from this player is often revealed to everyone right after it fires:
  // flash when that reveal arrives, but give up after a moment.
  const hookId = Hooks.on("updateRegion", document => {
    if ( document !== region ) return;
    Hooks.off("updateRegion", hookId);
    clearTimeout(timer);
    setTimeout(() => { if ( region.object?.isVisible ) flashRegion(region); }, 50);
  });
  const timer = setTimeout(() => Hooks.off("updateRegion", hookId), REVEAL_WAIT_MS);
}

/** How long a hidden trap's flash waits for the trap to be revealed. */
export const REVEAL_WAIT_MS = 2000;

function flashRegion(region) {
  if ( !canvas.ready || region.parent !== canvas.scene ) return;
  const graphics = canvas.interface.addChild(new PIXI.Graphics());
  graphics.eventMode = "none";
  graphics.beginFill(0xff5a36, 0.45);
  for ( const { points } of region.polygons ) graphics.drawPolygon(points);
  graphics.endFill();
  const start = performance.now();
  const fade = () => {
    if ( graphics.destroyed ) return;
    const t = (performance.now() - start) / 300;
    if ( t >= 1 ) {
      canvas.app.ticker.remove(fade);
      graphics.destroy();
      return;
    }
    graphics.alpha = 1 - t;
  };
  canvas.app.ticker.add(fade);
}
