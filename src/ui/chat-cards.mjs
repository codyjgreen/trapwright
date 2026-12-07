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

export const DAMAGE_FLAG = "damage";

const statusName = id => {
  const status = CONFIG.statusEffects?.find(effect => effect.id === id);
  return status ? game.i18n.localize(status.name ?? status.label ?? id) : id;
};

/** One line per creature: how the attack and save went, and what it takes. */
function describeResult(trap, { status, saveTotal, effect, attack, damageCancelled }) {
  const details = [];
  if ( status !== "resolved" ) details.push(game.i18n.localize(`${PREFIX}.Status.${status}`));
  if ( attack ) {
    const outcome = attack.critical ? "Critical" : attack.hit ? "Hit" : "Miss";
    details.push(game.i18n.format(`${PREFIX}.Attack`, {
      total: attack.total, ac: attack.ac ?? "?", outcome: game.i18n.localize(`${PREFIX}.Attack${outcome}`)
    }));
  }
  if ( Number.isFinite(saveTotal) && trap?.save?.ability ) {
    const ability = CONFIG.DND5E?.abilities?.[trap.save.ability]?.label ?? trap.save.ability;
    const passed = saveTotal >= trap.save.dc;
    details.push(game.i18n.format(`${PREFIX}.SaveLine`, {
      ability, total: saveTotal, dc: trap.save.dc,
      outcome: game.i18n.localize(`${PREFIX}.${passed ? "SaveSuccess" : "SaveFailure"}`)
    }));
  }
  if ( effect?.parts.length && effect.multiplier > 0 ) {
    const amount = effect.parts.map(({ value, type }) => `${Math.floor(value * effect.multiplier)} ${type ?? ""}`.trim()).join(" + ");
    details.push(game.i18n.format(`${PREFIX}.Takes`, { amount }));
  } else if ( status === "resolved" && effect ) {
    details.push(game.i18n.localize(`${PREFIX}.NoDamage`));
  }
  if ( effect?.conditions?.length ) details.push(effect.conditions.map(c => statusName(c.statusId)).join(", "));
  if ( damageCancelled ) details.push(game.i18n.localize(`${PREFIX}.DamageCancelled`));
  return details.join(" · ");
}

/** Whisper outcome details so hidden trap names and rolls do not appear in public chat. */
export function postTrapResult(behavior, results) {
  const { escapeHTML } = foundry.utils;
  const name = escapeHTML(behavior.name);
  const trap = behavior.system;
  const targets = [];
  const rows = results.map(result => {
    const details = escapeHTML(describeResult(trap, result));
    let apply = "";
    if ( result.pending && result.token?.actor ) {
      const index = targets.length;
      targets.push({ actor: result.token.actor.uuid, name: result.token.name, effect: result.effect, applied: false });
      apply = `<button type="button" class="trapwright-apply" data-trapwright-apply="${index}">${escapeHTML(game.i18n.localize(`${PREFIX}.Apply`))}</button>`;
    }
    return `<li><span><strong>${escapeHTML(result.token.name)}</strong> — ${details}</span>${apply}</li>`;
  });
  const body = rows.length ? `<ul class="trapwright-results">${rows.join("")}</ul>` : `<p>${escapeHTML(game.i18n.localize(`${PREFIX}.NoTargets`))}</p>`;
  const applyAll = targets.length > 1
    ? `<button type="button" class="trapwright-apply-all" data-trapwright-apply="all"><i class="fa-solid fa-heart-crack" inert></i> ${escapeHTML(game.i18n.localize(`${PREFIX}.ApplyAll`))}</button>`
    : "";
  // A trap that will not rearm by itself says so, so a second walk-over that does nothing is not a surprise.
  const { state, reset, fires } = behavior.system ?? {};
  const outOfCharges = reset?.maxFires > 0 && fires >= reset.maxFires;
  let note = "";
  if ( state === "spent" ) {
    const key = reset?.kind === "nextTurn" && !outOfCharges ? "RearmsNextTurn" : "Spent";
    note = `<p><em>${escapeHTML(game.i18n.localize(`${PREFIX}.${key}`))}</em></p>`;
  }
  return ChatMessage.implementation.create({
    content: `<div class="trapwright-result"><h3>${name}</h3>${body}${applyAll}${note}</div>`,
    whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id),
    flags: targets.length ? { trapwright: { [DAMAGE_FLAG]: { targets } } } : {}
  });
}

/** Wire the Apply buttons for GMs, and mark targets whose damage was applied. */
export function renderDamageCard(message, html, apply) {
  const data = message.getFlag("trapwright", DAMAGE_FLAG);
  if ( !data?.targets?.length ) return;
  const label = game.i18n.localize(`${PREFIX}.Applied`);
  data.targets.forEach((target, index) => {
    if ( !target.applied ) return;
    const button = html.querySelector(`[data-trapwright-apply="${index}"]`);
    if ( !button ) return;
    const tag = document.createElement("span");
    tag.className = "trapwright-applied";
    tag.textContent = label;
    button.replaceWith(tag);
  });
  if ( data.targets.every(target => target.applied) ) html.querySelector(".trapwright-apply-all")?.remove();
  if ( !game.user.isGM ) {
    for ( const button of html.querySelectorAll("[data-trapwright-apply]") ) button.remove();
    return;
  }
  html.querySelector(".trapwright-result")?.addEventListener("click", async event => {
    const button = event.target.closest("[data-trapwright-apply]");
    if ( !button ) return;
    const which = button.dataset.trapwrightApply;
    const indexes = which === "all" ? data.targets.map((target, index) => (target.applied ? -1 : index)).filter(i => i >= 0)
      : [Number(which)];
    button.disabled = true;
    try {
      const done = await apply(data.targets, indexes);
      if ( done.length ) {
        await message.update({ [`flags.trapwright.${DAMAGE_FLAG}.targets`]: data.targets.map((target, index) =>
          (done.includes(index) ? { ...target, applied: true } : target)) });
      } else button.disabled = false;
    } catch ( error ) {
      console.error("Trapwright apply damage", error);
      button.disabled = false;
    }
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

export const SIGHTING_FLAG = "sighting";

/** How a character spotted a trap, for the GM: "Passive Perception 16 vs DC 14". */
export function describeSighting(detect, event) {
  const skill = CONFIG.DND5E?.skills?.[detect?.skill]?.label ?? detect?.skill ?? "";
  const key = event?.type === "search" ? "Search" : "Passive";
  return game.i18n.format(`TRAPWRIGHT.Sighting.${key}`, { skill, total: event?.total ?? "?", dc: detect?.dc ?? "?" });
}

/**
 * "Ask me first": tell only the GMs that a character spotted a trap, with buttons to show it to
 * that player, to everyone, or to nobody yet. The answer is stored on the message (see renderSighting).
 */
export function postTrapSighting(behavior, token, userIds, event) {
  const { escapeHTML } = foundry.utils;
  const names = userIds.map(id => game.users.get(id)?.name).filter(Boolean).join(", ");
  const spotted = game.i18n.format("TRAPWRIGHT.Sighting.Spotted", { token: token.name, trap: behavior.name });
  ui.notifications?.info(spotted);
  const button = (choice, label, icon) =>
    `<button type="button" data-trapwright-sighting="${choice}"><i class="${icon}" inert></i> ${escapeHTML(label)}</button>`;
  const content = `<div class="trapwright-sighting">
    <p><strong>${escapeHTML(spotted)}</strong><br>${escapeHTML(describeSighting(behavior.system.detect, event))}</p>
    <p class="trapwright-sighting-note">${escapeHTML(game.i18n.localize("TRAPWRIGHT.Sighting.Waiting"))}</p>
    <div class="trapwright-sighting-actions">
      ${button("finder", game.i18n.format("TRAPWRIGHT.Sighting.ShowTo", { names }), "fa-solid fa-user")}
      ${button("all", game.i18n.localize("TRAPWRIGHT.Sighting.ShowAll"), "fa-solid fa-users")}
      ${button("keep", game.i18n.localize("TRAPWRIGHT.Sighting.Keep"), "fa-solid fa-eye-slash")}
    </div>
  </div>`;
  return ChatMessage.implementation.create({
    content,
    whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id),
    flags: { trapwright: { [SIGHTING_FLAG]: { behavior: behavior.uuid, token: token.uuid, userIds, names, answer: null } } }
  });
}

/** Wire the sighting buttons for GMs, or replace them with the GM's answer once given. */
export function renderSighting(message, html, answer) {
  const data = message.getFlag("trapwright", SIGHTING_FLAG);
  if ( !data ) return;
  const actions = html.querySelector(".trapwright-sighting-actions");
  if ( !actions ) return;
  const note = html.querySelector(".trapwright-sighting-note");
  if ( data.answer ) {
    const text = game.i18n.format(`TRAPWRIGHT.Sighting.Done.${data.answer}`, { names: data.names ?? "" });
    if ( note ) note.textContent = text;
    actions.remove();
    return;
  }
  if ( !game.user.isGM ) {
    actions.remove();
    return;
  }
  actions.addEventListener("click", async event => {
    const choice = event.target.closest("[data-trapwright-sighting]")?.dataset.trapwrightSighting;
    if ( !choice ) return;
    for ( const button of actions.querySelectorAll("button") ) button.disabled = true;
    try {
      const done = await answer(data, choice);
      if ( done ) await message.update({ [`flags.trapwright.${SIGHTING_FLAG}.answer`]: choice });
      else for ( const button of actions.querySelectorAll("button") ) button.disabled = false;
    } catch ( error ) {
      console.error("Trapwright sighting", error);
      for ( const button of actions.querySelectorAll("button") ) button.disabled = false;
    }
  });
}
