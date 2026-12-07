/**
 * Which trap fields live on which editor tab. Kept free of Foundry globals so it can be tested.
 */
export const EDITOR_SECTIONS = Object.freeze({
  basics: ["level", "severity", "visibleAtStart"],
  trigger: ["trigger"],
  detection: ["detect", "disarm"],
  effect: ["effectArea.mode", "save", "attack"],
  reset: ["reset", "revealOnTrigger"]
});
