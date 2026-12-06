# Changelog

## 0.1.1 (test build)

- **FX Master particles** (optional, world setting, on by default): with FX Master active, traps add particles in
  their area for 8 seconds alongside the JB2A animation: embers for the fire statue, dust for collapses, pits and
  sand, green fog for mummy dust, crawling bugs for the scarab urn. They are removed automatically.
- Curated darts fly in from beside the trap instead of from its centre, so the throw is visible.
- Curated animations now start as the trap goes off instead of after the saving throws.

## 0.1.0

- Puzzle plates and constellation tiles stepped on at the same moment are handled one after the other, so two
  players reaching their plates together no longer read the same progress and reset the puzzle.
- Sliding Sarcophagus Lid and Cursed Gold are now "interact" traps: players set them off with the new Interact button.
- Re-arming or resetting a trap whose puzzle was solved locks the puzzle again. Progress is kept if the trap is only spotted.
- PSFX (Peri's Sound Effects) sounds for 16 traps, played on each player's client in place of the built-in sound.
- JB2A Patreon picks checked against the real library: animated spike trap, thrown darts, sandstone rocks, curse and green fog. JB2A Free is used when Patreon is not installed.
- Screen shake plays on each client separately and respects each player's reduced-motion setting and the Trapwright sound-and-flash setting.
- Curated effects for all nine free presets. Uses JB2A Patreon files when installed, falls back to JB2A Free, and skips missing files.
- Puzzle plates: a new Region behavior. Step on plates in order to disarm a linked trap; a wrong plate sets it off.
- Chained traps: pick the traps a trap sets off in the trap editor, optionally a number of combat rounds later. Loops are stopped.
- Trap generator: select a Region and fill it with traps for a party level and severity.
- Touch Deck actions to list, trigger, disarm and reset traps.
- Pack 1, Tomb of the Sun King: 8 new traps (Sand-Flooding Room, Scarab Swarm Urn, Sliding Sarcophagus Lid, Collapsing Stairs, Mummy-Dust Burst, Cursed Gold, Blade Pendulum Hall, False Treasure Door) with curated effects.
- Trapped chests: place a chest with a hidden trap under it from the Regions toolbar. Players open it from the Token HUD when standing next to it; an armed trap goes off.
- Constellation floor: select an area and lay out 3–7 star tiles that guard a trap. Step on them in order to disarm it.
