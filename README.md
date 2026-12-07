# Trapwright

**Guides and help: [the Trapwright wiki](https://github.com/codyjgreen/trapwright/wiki).**

Placeable traps for Foundry VTT. Drop a ready-made trap on the map: it stays hidden, can be spotted, disarmed or
set off, and handles the saving throws, damage and conditions for you.

![Trapwright traps on a dungeon map, as the GM sees them](docs/wiki/images/map-overview.jpg)

- **Foundry VTT:** v14 (tested on 14.370)
- **Game system:** dnd5e 6.1 or newer (tested on 6.1.1)
- **License:** MIT, except the `premium/` folder, which is proprietary (see `premium/LICENSE`)

<!-- GIFs: placing a trap from the palette · a player spotting and disarming one · the Fire-Casting Statue cone -->

## What it does

- **Trap palette** (Regions toolbar → plus): nine ready-made traps. Seven come from the SRD 5.2.1 (Collapsing Roof,
  Falling Net, Fire-Casting Statue, Hidden Pit, Poisoned Darts, Poisoned Needle, Spiked Pit) and two are originals
  (Alarm Tripwire, Slick Floor). Filter by severity and pack, then click or drag a trap onto the map. Damage and DCs
  scale with the party level you choose.
- **Hidden until found:** traps are GM-only Regions. Passive Perception spots them as tokens come near; players
  can also use the **Search** and **Study** buttons on their Token HUD. A found trap is revealed only to the
  players who found it.
- **Set off by movement, doors, turns and touch:** stepping in, opening a door the trap covers, starting a turn
  inside, or pressing **Interact** on the Token HUD next to a trapped object.
  Area traps hit everyone inside, and cones and other shapes hit only the tokens in their path.
- **Attacks, saves, damage and conditions handled:** the trap rolls its attack against AC if it has one, the player
  is asked to roll the save (or the GM rolls, see Settings),
  then damage and conditions such as Poisoned for 1 hour are applied, with a chat card for the GM.
- **Disarm:** a **Disarm** button appears next to a found trap. It rolls the right skill or tool check, or asks the
  GM to confirm an item such as an iron spike. Some traps go off when the check fails badly.
- **Scene traps list** (Regions toolbar → trap): every trap on the scene with its state, plus arm, disarm, reveal,
  hide, reset, edit and set off.
- **Trap editor:** change any rule on a placed trap, or restore its preset.
- **Feedback:** a short sound and flash when a trap goes off. With **Sequencer** and **JB2A** (free or Patreon)
  enabled, starter traps also play an animation, starting the moment the trap goes off. Without them, traps work the
  same with the built-in feedback (the GM is told once why there is no animation).
- **Clear for the GM:** each firing posts a GM-only card with every creature caught, saves and damage; it says when
  nobody was caught and when a one-shot trap is now spent (reset it from Scene Traps to use it again).

**Trapwright Premium** (the `premium/` folder, for now) is a separate add-on that adds monthly trap packs, curated effects, puzzle plates,
constellation floors, trapped chests, chained traps, a trap generator, Touch Deck buttons and optional FX Master
particles in the trap area.

## Settings

| Setting | Scope | Default | What it does |
|---|---|---|---|
| Trap saving throws | World | Ask the player | Ask the owning player to roll, or let the GM roll automatically |
| Stop movement when a trap fires | World | Off | Stop the token at the trap instead of letting it finish its move |
| Seconds to wait for a player's saving throw | World | 60 | The GM sees "waiting for …" meanwhile; after this, the GM's client rolls |
| Teleporting sets off traps | World | Off | Off: tokens that teleport (Displace or Blink movement, or a teleport Region) skip floor traps, like a *misty step*. On: they set them off like walking |
| Walls block spotting traps | World | On | A character has to see part of a trap to notice it (passive check, Search or Study), so a wall or closed door in the way hides it |
| Who sets off traps | World | Player characters only | Which creatures set a trap off by walking in, starting their turn in it or interacting with it. GM triggers, chains and `api.trigger` always work |
| When a character spots a trap | World | Ask me first | **Ask me first**: only the GM is told, with buttons to show the trap to that player, to everyone, or keep it hidden. Or show it straight away to whoever spotted it, or to everyone |
| Trap damage | World | GM applies | **GM applies**: the result card shows what each creature takes, with an Apply button per creature and Apply to all. **Automatic**: damage and conditions go on as soon as the saves are in |
| Trap buttons on the map | Client (GM) | On | Small buttons beside each trap: show or hide it, switch it off, on or reset it, set it off, and edit it |
| Trap sound and flash | Client | On | Built-in feedback. The flash is skipped when the system asks for reduced motion |

## API

`game.modules.get("trapwright").api`, available after the `trapwright.ready` hook:

| Call | What it does |
|---|---|
| `listPresets()` | Every registered preset, with the pack it came from |
| `registerPresets(packName, presets)` | Add presets (validated) |
| `placeTrap(scene, presetId, { x, y, w, h, level, visible })` | Place a trap (GM). `visible: true` places it revealed to everyone instead of hidden |
| `listTraps(scene)` | Trap behaviors on a scene |
| `trigger(trapOrUuid, { token \| tokenId })` | Set off a trap as if the token did (active GM) |
| `setState(trapOrUuid, "arm" \| "disarm" \| "reveal" \| "hide" \| "reset")` | Change a trap's state (active GM) |
| `registerFxProvider({ id, priority, available(), play(context) })` | Add an effects player |

Hooks: `trapwright.ready(api)`, `trapwright.fired(behavior, targets)` (active GM, as the trap goes off, before saves),
`trapwright.triggered(behavior, results)` (after saves and damage), `trapwright.stateChanged(behavior, state)`,
`trapwright.feedback(behavior, options)` (every client, before the built-in sound and flash; set `options.sound = null`
after playing your own sound).

## Known limits

- D&D 5e only. Other systems are not supported yet.
- Attack-roll traps roll once per target against Armour Class (natural 20 is a critical hit that doubles the damage
  dice; natural 1 misses). A target that is missed does not make the trap's saving throw.
- Player Interact, Search and Study requests are answered with the same kind of reply whether or not a trap is there,
  so the buttons never give a hidden trap away.
- The SRD's Rolling Stone is not included; it moves like a creature and is planned for Premium.
- Animations need Sequencer and JB2A installed in the world. The free JB2A library has no darts, so Poisoned
  Darts uses an arrow.
- Door traps fire when a player opens a door; doors opened by the GM do not set them off.
- A "first creature" trap fires once when a group moves onto it together; the other tokens walk through.

## A trap didn't go off?

- **It already fired.** Most traps fire once, then stay *spent* (grey marker; the result card says so). Reset it from
  the Scene Traps panel. Darts, the statue and Slick Floor rearm by themselves on the next combat turn, but not
  outside combat.
- **It is an "interact" trap** (Sarcophagus Lid, Cursed Gold, False Door, Poisoned Needle): walking over it does
  nothing. Stand next to it and press **Interact** on the Token HUD.
- **The token started inside it.** Traps go off when a token *enters*. Move out and back in.
- **The token teleported** (Displace/Blink movement or a teleport Region) and *Teleporting sets off traps* is off.
- **It is waiting for a save.** The GM sees "Trap sprung: waiting for …"; damage is applied when the player rolls,
  or when the wait runs out and the GM's client rolls.
- **No animation:** Sequencer and JB2A (Free or Patreon) must be enabled in the world. The GM is told once per session
  if they are not.

## Development

```bash
npm test            # unit tests (Node 20+, no dependencies to install)
npm run package     # dist/module.zip + dist/module.json for a GitHub release
```

To install on a test server without copying files:

```bash
npm run package -- --base-url http://<this-computer>:8765
python3 -m http.server 8765 --directory dist
```

Then, as a Gamemaster: *Manage Modules → Install Module → Manifest URL* → `http://<this-computer>:8765/module.json`.

## Project layout

| Path | What |
|---|---|
| `src/main.mjs` | Entry point: registers the trap behavior |
| `src/core/` | Trap lifecycle, level scaling, effect calculations, and preset validation |
| `src/systems/dnd5e.mjs` | Native D&D 5e document calls for rolls, damage, and conditions |
| `src/config.mjs` | Constants (no Foundry globals, so it can be imported in Node) |
| `src/region/trap-behavior.mjs` | The data stored on each trap, and the Region events it listens for |
| `lang/en.json` | English text |
| `test/` | Unit tests (`node --test`) with a small stand-in for Foundry's globals |
| `scripts/package.mjs` | Builds the release zip |

## Credits

See [CREDITS.md](CREDITS.md) (also in-game from the palette's Credits button). Seven trap presets use material
from SRD 5.2.1 by Wizards of the Coast LLC, used under CC-BY-4.0.
