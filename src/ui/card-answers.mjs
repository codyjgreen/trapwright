// What the buttons on the GM's sighting and damage cards do, shared by the chat buttons and the API
// (so another module, such as Touch Deck, answers a card exactly as a click would).

export const SIGHTING_FLAG = "sighting";
export const DAMAGE_FLAG = "damage";
export const SIGHTING_CHOICES = Object.freeze(["finder", "all", "keep"]);

/**
 * Answer a sighting card: "finder" shows the trap to whoever spotted it, "all" to everyone, "keep"
 * keeps it hidden. `answer(data, choice)` does the work and says whether it did. A card that was
 * already answered is left alone. Resolves to the choice, or null if nothing changed.
 */
export async function answerSightingCard(message, choice, answer) {
  const data = message?.getFlag?.("trapwright", SIGHTING_FLAG);
  if ( !data || data.answer || !SIGHTING_CHOICES.includes(choice) ) return null;
  if ( !await answer(data, choice) ) return null;
  await message.update({ [`flags.trapwright.${SIGHTING_FLAG}.answer`]: choice });
  return choice;
}

/**
 * Apply the damage and conditions on a result card, for one creature (its index) or "all" of them.
 * Creatures already applied are skipped. `apply(targets, indexes)` resolves to the indexes it applied.
 * Resolves to those indexes.
 */
export async function applyDamageCard(message, which, apply) {
  const data = message?.getFlag?.("trapwright", DAMAGE_FLAG);
  if ( !data?.targets?.length ) return [];
  const open = data.targets.map((target, index) => (target.applied ? -1 : index)).filter(index => index >= 0);
  const indexes = which === "all" ? open : open.filter(index => index === Number(which));
  if ( !indexes.length ) return [];
  const done = await apply(data.targets, indexes);
  if ( done.length ) {
    await message.update({ [`flags.trapwright.${DAMAGE_FLAG}.targets`]: data.targets.map((target, index) =>
      (done.includes(index) ? { ...target, applied: true } : target)) });
  }
  return done;
}
