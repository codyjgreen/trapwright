const PREFIX = "TRAPWRIGHT.Chat";

export function createSaveCard(actor, owner, ability, dc) {
  return ChatMessage.implementation.create({
    type: "request",
    content: game.i18n.localize(`${PREFIX}.SavePrompt`),
    whisper: [owner.id],
    system: {
      handler: "save",
      button: { icon: "fa-solid fa-dice-d20", label: `${PREFIX}.RollSave` },
      data: { ability, target: dc },
      targets: [{ actor: actor.uuid, user: owner.id }]
    }
  });
}

/** Whisper outcome details so hidden trap names and rolls do not appear in public chat. */
export function postTrapResult(behavior, results) {
  const { escapeHTML } = foundry.utils;
  const name = escapeHTML(behavior.name);
  const rows = results.map(({ token, status, saveTotal, effect, attack, damageCancelled }) => {
    const details = [game.i18n.localize(`${PREFIX}.Status.${status}`)];
    if ( attack ) {
      const outcome = attack.critical ? "Critical" : attack.hit ? "Hit" : "Miss";
      details.push(game.i18n.format(`${PREFIX}.Attack`, {
        total: attack.total, ac: attack.ac ?? "?", outcome: game.i18n.localize(`${PREFIX}.Attack${outcome}`)
      }));
    }
    if ( Number.isFinite(saveTotal) ) details.push(game.i18n.format(`${PREFIX}.SaveTotal`, { total: saveTotal }));
    if ( effect?.parts.length ) {
      const rolled = effect.parts.map(({ value, type }) => [value, type].filter(Boolean).join(" ")).join(", ");
      details.push(game.i18n.format(`${PREFIX}.RolledDamage`, { rolled, multiplier: effect.multiplier }));
    }
    if ( damageCancelled ) details.push(game.i18n.localize(`${PREFIX}.DamageCancelled`));
    return `<li><strong>${escapeHTML(token.name)}</strong> — ${escapeHTML(details.join(" · "))}</li>`;
  });
  const body = rows.length ? `<ul>${rows.join("")}</ul>` : `<p>${escapeHTML(game.i18n.localize(`${PREFIX}.NoTargets`))}</p>`;
  // A trap that will not rearm by itself says so, so a second walk-over that does nothing is not a surprise.
  const { state, reset, fires } = behavior.system ?? {};
  const outOfCharges = reset?.maxFires > 0 && fires >= reset.maxFires;
  let note = "";
  if ( state === "spent" ) {
    const key = reset?.kind === "nextTurn" && !outOfCharges ? "RearmsNextTurn" : "Spent";
    note = `<p><em>${escapeHTML(game.i18n.localize(`${PREFIX}.${key}`))}</em></p>`;
  }
  return ChatMessage.implementation.create({
    content: `<h3>${name}</h3>${body}${note}`,
    whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id)
  });
}

export function postTrapNotice(behavior, token, recipients) {
  const text = game.i18n.format(`${PREFIX}.TrapNoticed`, {
    token: token.name, trap: behavior.name
  });
  return ChatMessage.implementation.create({
    content: `<p>${foundry.utils.escapeHTML(text)}</p>`,
    whisper: recipients
  });
}

export async function postTrapActionOutcome({ user, token, status, totals = [] }) {
  let text = game.i18n.localize(`TRAPWRIGHT.Actions.Result.${status}`);
  // Show the player their own roll, but never the trap's DC.
  const label = skill => skill === "tool" ? game.i18n.localize("TRAPWRIGHT.Actions.ToolCheck")
    : CONFIG.DND5E?.skills?.[skill]?.label ?? CONFIG.DND5E?.abilities?.[skill]?.label ?? skill;
  const rolls = totals.map(({ skill, total }) => `${label(skill)} ${total}`);
  if ( rolls.length ) text = `${text} ${game.i18n.format("TRAPWRIGHT.Actions.YouRolled", { rolls: rolls.join(", ") })}`;
  await ChatMessage.implementation.create({
    content: `<p>${foundry.utils.escapeHTML(text)}</p>`,
    speaker: ChatMessage.implementation.getSpeaker({ token }),
    whisper: [user.id]
  });
}

export function confirmItemDisarm({ token, behavior }) {
  const text = game.i18n.format("TRAPWRIGHT.Actions.ConfirmItem", {
    token: token.name, trap: behavior.name, hint: behavior.system.disarm.hint
  });
  return foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("TRAPWRIGHT.Actions.disarm") },
    content: `<p>${foundry.utils.escapeHTML(text)}</p>`,
    rejectClose: false
  });
}
