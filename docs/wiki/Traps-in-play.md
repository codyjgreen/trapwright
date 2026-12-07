# Traps in play

## Finding traps

Every trap starts **hidden**. Players find it in two ways:

- **Without trying:** when a token comes close, its passive Perception is checked against the trap. If it's high enough, the character has spotted it. A wall or closed door between them hides the trap (see **Walls block spotting traps** in [Settings](Settings)).
- **By looking:** the Token HUD (right-click a token) has **Search for traps** (Perception) and **Study for traps** (Investigation) buttons.

What happens next depends on **When a character spots a trap** in [Settings](Settings):

- **Ask me first** (default): only the GM is told, in a private chat card such as "Nyx spotted Hidden Pit. Passive Investigation 16 vs DC 15". Its buttons show the trap to that player, show it to everyone, or keep it hidden for now. You can decide later, too.
- **Show it to whoever spotted it:** the trap is shown straight away, only to the players who found it.
- **Show it to everyone:** the whole table sees it at once.

![A private card for the GM: "Zanna spotted Hidden Pit. Passive Investigation 15 vs DC 15", with buttons to show it to that player, show it to everyone, or keep it hidden](images/sighting-card.png)

The GM can always show or hide a trap from [Scene Traps](Scene-Traps-and-the-trap-editor) or with the eye button beside it on the map.

The buttons give the same kind of answer whether or not a trap is there, so pressing them never gives a hidden trap away.

## What sets a trap off

Each trap has one of these triggers:

- **A creature enters** the trap's area. This is the most common.
- **A creature starts its turn** inside it.
- **A creature opens or uses something**, such as a chest, lid or door. Walking over these traps does nothing. The player stands next to the object and presses **Interact** on the Token HUD.
- **The GM triggers it** by hand, from Scene Traps or the bolt button beside the trap on the map.

A trap that covers a door goes off when a player opens that door. Doors opened by the GM don't set it off.

By default only player characters set traps off. Set **Who sets off traps** to **Every creature** if monsters should spring them too.

## Buttons on the map

The GM sees a small column of buttons beside each trap:

- **Eye:** show the trap to everyone, or hide it again. It's lit when players can see it.
- **Power:** switch the trap off, arm it again, or reset it after it has gone off.
- **Bolt:** set it off on the selected token (or on everyone in the area).
- **Pencil:** open the trap editor.

![The buttons beside a hidden pit, with the tooltip "Players can't see Hidden Pit. Click to show it to everyone."](images/map-buttons.png)

Hover a button for what it will do. Turn them off with **Trap buttons on the map** in [Settings](Settings).

## What happens when it goes off

1. A short sound and a flash, plus an animation if Sequencer and JB2A are enabled.
2. If the trap makes an attack, it rolls against each target's Armour Class. A natural 20 is a critical hit and a natural 1 misses.
3. Each target makes the saving throw. By default the player is asked to roll it, and the GM sees "Trap sprung: waiting for …". If the player doesn't roll in time, the GM's client rolls for them (see [Settings](Settings)).
4. The GM gets a private chat card with one line per creature: the save, and what it takes, such as "takes 7 bludgeoning before resistances". It also says when nobody was caught.
5. With **Trap damage** set to **GM applies** (default), nothing changes until you press **Apply** on a line, or **Apply to all**. Applied lines are marked. With **Automatic**, damage and conditions such as Poisoned for 1 hour go on as soon as the saves are in.

| Before you press Apply | After |
|---|---|
| ![Result card: Aoth failed a Dexterity save and takes 25 fire before resistances, with an Apply button](images/result-card.png) | ![The same card after Apply, marked Applied](images/result-applied.png) |

**Who gets hit:** some traps hit only the creature that set them off. Area traps hit everyone inside, and shaped traps (like the Fire-Casting Statue's cone) hit only the tokens in the shape.

## Disarming

When a player has found a trap, a **Disarm trap** button appears on their Token HUD when they're next to it. Depending on the trap, it:

- rolls the right skill or tool check, or
- asks the GM to confirm the player uses the right item, such as an iron spike.

Some traps go off if the check fails badly.

## After it fires

- Most traps fire once and become **spent** (shown in grey). Reset them from Scene Traps to use them again.
- Some, such as Poisoned Darts, the Fire-Casting Statue and Slick Floor, rearm by themselves at the start of the next combat turn. Outside combat, reset them by hand.

## When no GM is online

If a creature walks into a trap while no GM is connected, Trapwright notes it in a GM-only chat message. When a GM is back, the trap goes off if the creature is still standing in it. If it has left, the GM is told so they can decide what happens.
