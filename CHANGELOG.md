# Changelog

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
