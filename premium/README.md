# Trapwright Premium (private)

Premium add-on for [Trapwright](https://github.com/codyjgreen/trapwright). Requires the free module.

- **Curated effects** for every starter trap through Sequencer: JB2A Patreon variants first, then JB2A Free, then the
  core's built-in sound and flash. Screen shake respects reduced motion.
- **Puzzle plates** (`Puzzle plate` Region behavior): step on plates 1, 2, 3… in order to disarm the linked trap; a
  wrong plate fires it and resets the puzzle.
- **Chained traps**: in the trap editor's Reset tab, pick traps this one sets off, now or after N combat rounds. Loops
  stop after one pass and chains are capped at 8 steps.
- **Generator** (Regions toolbar → dice): select a Region, choose level, severity, theme and 1–3 traps.
- **Trapped chests** (Regions toolbar → open box): pick a trap and click the map. Players next to the chest get an "Open chest" button on the Token HUD. Script it with `game.modules.get("trapwright-premium").api.placeChest(scene, { x, y, presetId, level })`.
- **Constellation floor** (Regions toolbar → star): select an area of at least 3 × 3 squares, pick the trap it guards and the number of stars (3–7). Stepping on the stars in order disarms the trap; a wrong star sets it off.
- **Pack 1, Tomb of the Sun King:** 8 desert-tomb traps in the palette's pack filter, each with a curated effect.
- **Touch Deck actions**: `trapwright.list`, `trapwright.setState`, `trapwright.trigger` (when Touch Deck is active).

Development: `npm test`, `npm run package -- --base-url http://<host>:8765`.
