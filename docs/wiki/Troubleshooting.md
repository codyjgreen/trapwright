# Troubleshooting

## A trap didn't go off

- **It already fired.** Most traps fire once and then stay *spent* (grey). The chat card says so. Reset it from Scene Traps.
- **It rearms in combat only.** Darts, the statue and Slick Floor rearm on the next combat turn, but not outside combat. Reset them by hand.
- **It's an "interact" trap**, such as Poisoned Needle. Walking over it does nothing. Stand next to it and press **Interact** on the Token HUD.
- **The token started inside it.** Traps go off when a token *enters*. Move out and back in.
- **The token teleported** and *Teleporting sets off traps* is off. See [Settings](Settings).
- **The token is flying** and the trap has **Ignore flying creatures** turned on.
- **The GM opened the door.** Door traps only go off when a player opens the door.
- **Several tokens moved on together** onto a "first creature" trap. It fires once, for the first one, and the rest walk through.
- **It's waiting for a save.** The GM sees "Trap sprung: waiting for …". Damage is applied when the player rolls, or when the wait runs out and the GM's client rolls.
- **No GM was online.** See [Traps in play](Traps-in-play#when-no-gm-is-online).

## No animation

Sequencer and JB2A (free or Patreon) must both be enabled in the world. Without them, traps still work with the built-in sound and flash.

The free JB2A library has no darts, so Poisoned Darts shows an arrow instead.

## Players see "Invalid Asset"

Update to Trapwright and Trapwright Premium 0.1.2 or later. Each player now plays the animation from their own JB2A pack.

## Still stuck?

[Open an issue](https://github.com/codyjgreen/trapwright/issues). Say what the trap was, what you expected and what happened, and include your Foundry, D&D 5e and Trapwright versions.
