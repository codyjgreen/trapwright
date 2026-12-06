/**
 * Ordered pressure-plate puzzles. Each plate is a Region with a puzzle behavior: { group, order, trapUuid }.
 * Stepping on the plates in order solves the puzzle and disarms the linked trap; a wrong plate fires it
 * and resets progress.
 */
export function stepPuzzle({ progress = 0, solved = false }, { order, total }) {
  if ( solved ) return { progress, solved, outcome: "ignored" };
  if ( order === progress + 1 ) {
    const next = progress + 1;
    return next >= total ? { progress: next, solved: true, outcome: "solved" } : { progress: next, solved: false, outcome: "advanced" };
  }
  // Re-stepping the plate just pressed is harmless.
  if ( order === progress ) return { progress, solved, outcome: "ignored" };
  return { progress: 0, solved: false, outcome: "wrong" };
}
