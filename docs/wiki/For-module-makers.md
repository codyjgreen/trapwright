# For module makers

Trapwright has a small API for other modules and macros:

```js
const api = game.modules.get("trapwright").api;
```

It's ready after the `trapwright.ready` hook, which runs a moment after Foundry's own `ready`.

## Calls

| Call | What it does |
|---|---|
| `listPresets()` | Every registered preset, with the pack it came from |
| `registerPresets(packName, presets)` | Adds presets. They're checked before they're added |
| `placeTrap(scene, presetId, { x, y, w, h, level })` | Places a trap. GM only |
| `listTraps(scene)` | The trap behaviours on a scene |
| `trigger(trapOrUuid, { token \| tokenId })` | Sets a trap off as if that token did. Active GM only |
| `setState(trapOrUuid, "arm" \| "disarm" \| "reveal" \| "hide" \| "reset")` | Changes a trap's state. Active GM only |
| `answerSighting(messageOrId, "finder" \| "all" \| "keep")` | Answers a "spotted a trap" card like its buttons do. Resolves to the choice, or null if it was already answered or the trap is gone. Active GM only |
| `applyDamage(messageOrId, index \| "all")` | Applies a result card's damage and conditions to one creature (its place on the card) or all still waiting. Resolves to the indexes applied. Active GM only |
| `registerFxProvider({ id, priority, available(), play(context) })` | Adds your own effects player |

Traps are Region behaviours of type `trapwright.trap`.

## Hooks

| Hook | When |
|---|---|
| `trapwright.ready(api)` | The API is ready |
| `trapwright.fired(behavior, targets)` | A trap is going off, before saves. Active GM only |
| `trapwright.triggered(behavior, results)` | After saves and damage |
| `trapwright.stateChanged(behavior, state)` | A trap's state changed |
| `trapwright.feedback(behavior, options)` | On every client, before the built-in sound and flash. Set `options.sound = null` if you play your own sound |

## Example

```js
Hooks.once("trapwright.ready", (api) => {
  const pit = api.listPresets().find((p) => p.name === "Hidden Pit");
  // Place a level-5 pit, 2 x 2 squares, at the top-left of the scene.
  api.placeTrap(canvas.scene, pit.id, { x: 0, y: 0, w: 2, h: 2, level: 5 });
});
```
