# Traps in play

## Finding traps

Every trap starts **hidden**. Players find it in two ways:

- **Without trying:** when a token comes close, its passive Perception is checked against the trap. If it's high enough, the player is told they notice the trap.
- **By looking:** the Token HUD (right-click a token) has **Search for traps** (Perception) and **Study for traps** (Investigation) buttons.

A found trap is shown only to the players who found it. The GM can show it to everyone from [Scene Traps](Scene-Traps-and-the-trap-editor).

The buttons give the same kind of answer whether or not a trap is there, so pressing them never gives a hidden trap away.

## What sets a trap off

Each trap has one of these triggers:

- **A creature enters** the trap's area. This is the most common.
- **A creature starts its turn** inside it.
- **A creature opens or uses something**, such as a chest, lid or door. Walking over these traps does nothing. The player stands next to the object and presses **Interact** on the Token HUD.
- **The GM triggers it** by hand.

A trap that covers a door goes off when a player opens that door. Doors opened by the GM don't set it off.

## What happens when it goes off

1. A short sound and a flash, plus an animation if Sequencer and JB2A are enabled.
2. If the trap makes an attack, it rolls against each target's Armour Class. A natural 20 is a critical hit and a natural 1 misses.
3. Each target makes the saving throw. By default the player is asked to roll it, and the GM sees "Trap sprung: waiting for …". If the player doesn't roll in time, the GM's client rolls for them (see [Settings](Settings)).
4. Damage and conditions, such as Poisoned for 1 hour, are applied.
5. The GM gets a private chat card listing everyone caught, their saves and their damage. It also says when nobody was caught.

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
