/**
 * Coalesce a burst of calls into one. The Scene Traps list re-rendered on every single trap update,
 * so "Reveal all" on 151 traps took 9 s (QA); the updates now share one render.
 */
export function debounce(fn, delayMs = 100) {
  let timer = null;
  const run = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; fn(...args); }, delayMs);
  };
  run.cancel = () => { clearTimeout(timer); timer = null; };
  return run;
}
