# Changelog

## 0.2.1

- **Answer traps from Touch Deck.** Two new API calls, `answerSighting` and `applyDamage`, answer the GM's "spotted
  a trap" and damage cards exactly as their chat buttons do. Touch Deck uses them to show those questions on the
  tablet. The chat buttons and the API share one code path.
- An Apply button for a creature that was already applied (from another client, say) now does nothing instead of
  applying again.

## 0.2.0

- **The Scene Traps panel shows a trap at a glance.** Each row now carries chips for severity, state, who can see it
  and level, a line of key numbers (spot DC, disarm, save or attack, damage, conditions) and icon buttons whose
  tooltips say exactly what they will do, such as "Set off Hidden Pit on the selected token". Only the buttons that
  apply to the trap right now are shown. Three play-style switches at the top change **When spotted**, **Saves** and
  **Damage** without opening Configure Settings.
- **Palette cards show their numbers for the party level.** Spot DC, disarm, save or attack, damage, condition, size
  in squares, who it affects and whether it resets, scaled exactly as the trap will be placed. The party level now
  starts at the average level of the player-owned characters instead of 1, and the GM's last choice is remembered.

- **Walls block spotting traps.** A character now has to be able to see part of a trap to notice it, with a passive
  check or with Search/Study, so a wall or a closed door in the way hides it (an open door does not). New world
  setting **Walls block spotting traps** (on by default).
- **Who sets off traps.** New world setting **Who sets off traps**: *Player characters only* (the default, meaning an
  actor a player owns or a dnd5e character) or *Every creature*. It covers walking in, turn start and Interact;
  GM triggers, chained traps and `api.trigger` always work.
- **Visible from the start.** A trap can now be placed already revealed to everyone instead of hidden. New per-trap
  option **Visible from the start** (editor, Basics tab), an optional `visibleAtStart` boolean on a preset, and a
  `visible` option on `api.placeTrap`.
- **You decide when a spotted trap is shown.** New world setting **When a character spots a trap**. *Ask me first*
  (the new default): only the GM is told who spotted which trap and how ("Passive Perception 16 vs DC 14"), with
  buttons to **Show to** that player, **Show to everyone** or **Keep hidden**. The player learns nothing until then,
  and a Search gets the same reply whether or not it found something. The GM is asked once per player and trap,
  and again after hiding the trap. *Show it to whoever spotted it* is how 0.1.x worked; *Show it to everyone*
  reveals the trap to all players at the first sighting.
- **You approve trap damage.** New world setting **Trap damage**. *GM applies* (the new default): the trap still rolls
  everything once, after all the saves are in, but the result card now shows one line per creature ("Dexterity save 8
  vs DC 13: failure · takes 9 bludgeoning before resistances · Prone") with an **Apply** button, plus **Apply to all**.
  Nothing changes on a character sheet until you press it. *Automatic* is how 0.1.x worked.
- **Buttons beside each trap on the map** (GM only): show or hide it, switch it off or on (or reset it once it has
  gone off), set it off on the selected token or on everyone in its area, and edit it, without opening Scene Traps.
  Each button says exactly what it will do. They keep their size at any zoom and hide when you zoom far out. New
  per-GM setting **Trap buttons on the map** (on by default).
- **Scene Traps has a search box** once a scene has more than three traps.
- **Trap editor drop-downs.** Saves, skills, tools, damage types and conditions are lists with dnd5e's own names
  instead of codes such as "prc".
- The party level skips level 0 actors, and tool names use dnd5e's own labels.
- Premium has no changes in this release; its version number now matches Trapwright's. It still works with
  Trapwright 0.1.2 or newer.

## 0.1.2

Fixes from a full QA pass. Premium now needs Trapwright 0.1.2.

Traps that went wrong:
- **Stop movement leaves the token on the grid.** A token halted by a trap is put on the nearest grid square
  instead of being left between squares.
- **Chains and puzzle plates aim each trap at its own area.** A trap set off by another one hits whoever is standing
  in it (possibly nobody), not the creature that set off the first trap.
- **Area traps catch every creature that walked in together**, including one that enters while the trap is going off.
- **A trap that fires at the start of a turn counts a round, not every turn**, so an area trap no longer hits
  everyone again on each creature's turn.
- **Animations play on the trap's scene**, even when the GM is looking at another one.
- **With no GM online** (or the GM reloading), a creature that sets off a trap is noted in a GM-only chat message,
  and the trap goes off when a GM is back if the creature is still standing in it.
- **Place on map snaps the trap to the grid**, including when holding Shift to place several.
- **The trap editor refuses values a trap can't use** (abilities, skills, damage types, formulas, conditions,
  durations, ranges) and opens the tab with the first problem.
- New per-trap option **Ignore flying creatures** (off by default).
- Premium: the toolbar tools stay after the GM reloads.
- Premium: every player plays the trap animation from their own JB2A pack, so a player with only JB2A Free no longer
  gets "Invalid Asset" when the GM has JB2A Patreon.

Smaller fixes:
- Staging a token as the GM no longer sets off passive trap detection.
- The chest result card is whispered to the GM instead of naming a hidden trap to everyone.
- The Scene Traps list refreshes when traps are added, deleted or pasted, and "Reveal all" redraws it once
  instead of once per trap.
- Touch Deck's "trigger trap" uses the GM's selected token when the key names none.
- Chain and constellation options name each trap once, with its column and row.

## 0.1.1 — Test build

Fixes from hands-on testing:
- **Fire-Casting Statue and other shape traps always catch the creature that set them off.** Before, a token that
  stepped onto the statue's plate outside its cone was not hit at all: the trap "went off" with no save and no damage.
- **Animations start the moment a trap goes off**, not after every player has rolled their save.
- Poisoned Darts now fly in from two squares beside the trap, so the throw is visible when the target stands in the
  middle of it.
- The GM gets a short notice while a trap waits for a player's saving throw ("Trap sprung: waiting for …").
- The result card says "No creatures were caught." when nobody was in the area, and tells the GM when a trap is
  spent and needs a reset from the Scene Traps panel before it can go off again.
- Trap markers on the GM's map scale with the grid, so they stay visible on 150–300 px grids.
- If Sequencer or JB2A is not enabled in the world, the GM is told once per session why traps are not animating.
- New `trapwright.fired(behavior, targets)` hook, called on the active GM as a trap goes off.

## 0.1.0
- New **Interact** button on the Token HUD. A player standing next to an "interact" trap (a sarcophagus lid, a cursed
  idol) sets it off; with nothing there the reply is just "Nothing happens."
- Search, Study and Disarm replies now show the player their own roll ("You rolled Perception 14."). Search always
  rolls, even with no trap in range, so the reply never gives a trap away.
- Attack-roll traps: the trap rolls 1d20 + its attack bonus against each target's AC. A hit can still allow a save;
  a miss skips the save and the damage; a natural 20 doubles the damage dice. The chat card shows "Attack 17 vs AC 15: hit".
- New world setting **Teleporting sets off traps** (off by default). Teleports that cannot be paused still tell
  the GM, so a trap set to fire on teleports is never missed.
- A disarm attempt that sets the trap off now posts the full trap result instead of a short notice.
- Area traps ask every player for their saving throw at the same time instead of one after another, so a trap that
  catches four characters waits for the slowest player rather than all four in turn.
- Area traps roll damage once per firing and every target uses that roll, as at the table. Per-dart damage is still
  rolled for each target.
- A trap that applies a condition the creature already has (such as Poisoned) now restarts that condition's duration.
- New `trapwright.feedback` hook so add-ons can replace the built-in sound.
- Players now see the trap flash when a trap hidden from them goes off and is revealed.
- Nine starter presets: seven SRD 5.2.1 traps (Collapsing Roof, Falling Net, Fire-Casting Statue, Hidden Pit,
  Poisoned Darts, Poisoned Needle, Spiked Pit) and two originals (Alarm Tripwire, Slick Floor), scaled by party level.
- Area traps: "trigger area" hits everyone in the trap; "shape" traps such as the statue's Cone hit everyone inside
  the shape. The GM sees the effect shape outlined on the map.
- Door traps: an "interact" trap fires when a player opens a door inside it (the Poisoned Needle).
- Pits and other one-shot traps reveal themselves to everyone after they fire. Conditions can carry a duration
  ("1 hour").
- Built-in feedback: every client hears a short sound and sees a 300 ms flash on the trap area when a trap goes off
  (client setting; the flash respects reduced motion). Sounds are Foundry's own interface sounds.
- Optional starter animations: with Sequencer and JB2A Free active, the Fire-Casting Statue and Poisoned Darts play a
  JB2A animation. Keys are checked at playback; missing assets fall back to the built-in feedback.
- API: `registerFxProvider`, `listTraps`, `registerPresets`, `placeTrap`, and the `trapwright.ready` /
  `trapwright.triggered` hooks. Preset icons and an in-game Credits dialog with the SRD 5.2.1 attribution.
- GM palette (click or drag to place), Scene Traps panel, trap editor, Token HUD Search/Study/Disarm, passive detection.
- Shared core rules cover trap state, rearming, charge limits, level scaling, save outcomes, repeated damage rolls, and preset validation.
- Initial D&D 5e adapter passes rolls, typed damage, and conditions to the system APIs.
- Module skeleton: registers the `trapwright.trap` Region behavior (data model, event logging).
