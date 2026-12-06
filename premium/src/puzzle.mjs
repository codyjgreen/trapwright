import { stepPuzzle } from "./puzzle-logic.mjs";

export const MODULE_ID = "trapwright-premium";
export const PUZZLE_TYPE = `${MODULE_ID}.puzzle`;

let onPlate;
export function setPlateHandler(handler) { onPlate = handler; }

const { NumberField, StringField } = foundry.data.fields;

/** A pressure plate in an ordered puzzle. Plates sharing a group form one puzzle. */
export class PuzzlePlateBehaviorType extends foundry.data.regionBehaviors.RegionBehaviorType {
  static LOCALIZATION_PREFIXES = ["TRAPWRIGHT_PREMIUM.Puzzle"];

  static defineSchema() {
    return {
      group: new StringField({ required: true, blank: false, initial: "puzzle" }),
      order: new NumberField({ required: true, integer: true, min: 1, initial: 1 }),
      trapUuid: new StringField({ required: true, blank: true, initial: "" })
    };
  }

  static events = {
    [CONST.REGION_EVENTS.TOKEN_ENTER]: this.#onEnter
  };

  static async #onEnter(event) {
    if ( !event.data?.movement ) return;
    await onPlate?.(this.behavior, event.data.token);
  }
}

/** Puzzle progress per scene and group, kept in a scene flag so it survives reloads and GM handoff. */
export function createPlateHandler({ isActiveGM, api, notify }) {
  // Two tokens can land on plates in the same instant. Each group's progress is read and
  // written one step at a time so the second step sees the first. Side effects (disarm,
  // firing the trap) run after the step so a slow save does not hold up the next plate.
  const queues = new Map();
  function serialize(key, task) {
    const run = (queues.get(key) ?? Promise.resolve()).then(task, task);
    const tail = run.catch(() => {});
    queues.set(key, tail);
    tail.then(() => { if ( queues.get(key) === tail ) queues.delete(key); });
    return run;
  }

  return async function handle(behavior, token) {
    if ( !isActiveGM() || behavior.disabled || !token?.actor ) return;
    const scene = behavior.parent?.parent;
    const { group, order, trapUuid } = behavior.system;
    const key = `puzzles.${group}`;
    const step = await serialize(`${scene.uuid ?? scene.id}:${group}`, async () => {
      const plates = scene.regions.contents.flatMap(region => region.behaviors.contents)
        .filter(candidate => candidate.type === PUZZLE_TYPE && !candidate.disabled && candidate.system.group === group);
      const total = Math.max(...plates.map(plate => plate.system.order));
      const linked = trapUuid || plates.find(plate => plate.system.trapUuid)?.system.trapUuid;
      const current = scene.getFlag(MODULE_ID, key) ?? {};
      const next = stepPuzzle(current, { order, total });
      if ( next.outcome !== "ignored" ) await scene.setFlag(MODULE_ID, key, { progress: next.progress, solved: next.solved });
      return { next, linked };
    });
    const { next, linked } = step;
    if ( next.outcome === "ignored" ) return next.outcome;
    if ( next.outcome === "solved" && linked ) await api.setState(linked, "disarm");
    if ( next.outcome === "wrong" && linked ) await api.trigger(linked, { token });
    await notify?.(next.outcome, { group, token, behavior });
    return next.outcome;
  };
}

/**
 * When the GM re-arms or resets a trap whose puzzle was solved, lock the puzzle again.
 * Only solved puzzles are cleared, so a trap being spotted mid-puzzle keeps the progress.
 */
export async function relockPuzzles(behavior, state) {
  if ( state !== "hidden" && state !== "revealed" ) return [];
  const scene = behavior.parent?.parent;
  if ( !scene ) return [];
  const groups = new Set(scene.regions.contents.flatMap(region => region.behaviors.contents)
    .filter(plate => plate.type === PUZZLE_TYPE && plate.system.trapUuid === behavior.uuid)
    .map(plate => plate.system.group));
  const cleared = [];
  for ( const group of groups ) {
    if ( !scene.getFlag(MODULE_ID, `puzzles.${group}`)?.solved ) continue;
    await scene.unsetFlag(MODULE_ID, `puzzles.${group}`);
    cleared.push(group);
  }
  return cleared;
}
