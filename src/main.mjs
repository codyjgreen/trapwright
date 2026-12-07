/**
 * Trapwright entry point.
 * @module trapwright/main
 */

import { initializePresetAPI } from "./api.mjs";
import { TrapPalette } from "./ui/palette.mjs";
import { MODULE_ID, TRAP_ICON, TRAP_TYPE } from "./config.mjs";
import { handleTrapActionRequest, sendTrapAction } from "./controller/action-requests.mjs";
import { createTrapActions } from "./controller/trap-actions.mjs";
import { installTrapMarkers } from "./ui/markers.mjs";
import { SceneTraps } from "./ui/scene-traps.mjs";
import { debounce } from "./ui/debounce.mjs";
import { renderTrapActions } from "./ui/token-hud.mjs";
import { findAreaTargets, tokenInsideTrap } from "./controller/area-targets.mjs";
import { createDoorTriggers } from "./controller/door-triggers.mjs";
import { createPassiveDetection } from "./controller/detection.mjs";
import { createSightChecker } from "./controller/sight.mjs";
import { canSetOffTrap, TRIGGER_WHO_MODES } from "./core/trigger-who.mjs";
import { revealTrapRegion } from "./controller/visibility.mjs";
import { createRegionEventHandler } from "./controller/foundry-events.mjs";
import { createSaveRequests } from "./controller/save-requests.mjs";
import { createTrapRelay } from "./controller/socket.mjs";
import { MISSED_KEY, missedTriggerMessage, planCatchUp, unhandledMissed } from "./controller/missed.mjs";
import { createTrapController } from "./controller/trap-controller.mjs";
import { installMapButtons } from "./ui/map-buttons.mjs";
import { debug } from "./debug.mjs";
import { createFxDispatcher } from "./fx/dispatcher.mjs";
import { DEFAULT_SOUND, playTrapFeedback } from "./fx/feedback.mjs";
import { createSequencerProvider } from "./fx/sequencer.mjs";
import { dnd5eAdapter } from "./systems/dnd5e.mjs";
import { setTrapEventHandler, TrapRegionBehaviorType } from "./region/trap-behavior.mjs";

import {
  confirmItemDisarm, createSaveCard, postTrapActionOutcome, postTrapNotice, postTrapResult, postTrapSighting, renderDamageCard, renderSighting
} from "./ui/chat-cards.mjs";
import { answerSightingCard, applyDamageCard } from "./ui/card-answers.mjs";

let sceneTraps;
let palette;
let mapButtons;

Hooks.on("getSceneControlButtons", controls => {
  if ( !game.user.isGM || !controls.regions ) return;
  controls.regions.tools.trapwrightPalette = {
    name: "trapwrightPalette",
    title: "TRAPWRIGHT.Palette.Title",
    icon: "fa-solid fa-square-plus",
    button: true,
    onChange: () => palette?.render({ force: true })
  };
  controls.regions.tools.trapwrightSceneTraps = {
    name: "trapwrightSceneTraps",
    title: "TRAPWRIGHT.SceneTraps.Title",
    icon: TRAP_ICON,
    button: true,
    onChange: () => sceneTraps?.render({ force: true })
  };
});

Hooks.once("init", () => {
  CONFIG.debug[MODULE_ID] ??= false;
  game.settings.register(MODULE_ID, "stopMovement", {
    name: "TRAPWRIGHT.Settings.StopMovement.Name",
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register(MODULE_ID, "teleportTriggers", {
    name: "TRAPWRIGHT.Settings.TeleportTriggers.Name",
    hint: "TRAPWRIGHT.Settings.TeleportTriggers.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });
  game.settings.register(MODULE_ID, "wallsBlockSpotting", {
    name: "TRAPWRIGHT.Settings.WallsBlockSpotting.Name",
    hint: "TRAPWRIGHT.Settings.WallsBlockSpotting.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MODULE_ID, "triggerWho", {
    name: "TRAPWRIGHT.Settings.TriggerWho.Name",
    hint: "TRAPWRIGHT.Settings.TriggerWho.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      [TRIGGER_WHO_MODES.PLAYERS]: "TRAPWRIGHT.Settings.TriggerWho.players",
      [TRIGGER_WHO_MODES.ALL]: "TRAPWRIGHT.Settings.TriggerWho.all"
    },
    default: TRIGGER_WHO_MODES.PLAYERS
  });

  game.settings.register(MODULE_ID, "rollMode", {
    name: "TRAPWRIGHT.Settings.RollMode.Name",
    scope: "world",
    config: true,
    type: String,
    choices: { ask: "TRAPWRIGHT.Settings.RollMode.Ask", auto: "TRAPWRIGHT.Settings.RollMode.Auto" },
    default: "ask"
  });
  game.settings.register(MODULE_ID, "noticeMode", {
    name: "TRAPWRIGHT.Settings.NoticeMode.Name",
    hint: "TRAPWRIGHT.Settings.NoticeMode.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      ask: "TRAPWRIGHT.Settings.NoticeMode.ask",
      finder: "TRAPWRIGHT.Settings.NoticeMode.finder",
      everyone: "TRAPWRIGHT.Settings.NoticeMode.everyone"
    },
    default: "ask"
  });
  game.settings.register(MODULE_ID, "damageMode", {
    name: "TRAPWRIGHT.Settings.DamageMode.Name",
    hint: "TRAPWRIGHT.Settings.DamageMode.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: { gm: "TRAPWRIGHT.Settings.DamageMode.gm", auto: "TRAPWRIGHT.Settings.DamageMode.auto" },
    default: "gm"
  });
  game.settings.register(MODULE_ID, "mapButtons", {
    name: "TRAPWRIGHT.Settings.MapButtons.Name",
    hint: "TRAPWRIGHT.Settings.MapButtons.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => mapButtons?.refresh()
  });
  game.settings.register(MODULE_ID, "feedback", {
    name: "TRAPWRIGHT.Settings.Feedback.Name",
    hint: "TRAPWRIGHT.Settings.Feedback.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MODULE_ID, "saveTimeout", {
    name: "TRAPWRIGHT.Settings.SaveTimeout.Name",
    scope: "world",
    config: true,
    type: Number,
    range: { min: 5, max: 120, step: 5 },
    default: 60
  });

  // module.json declares documentTypes.RegionBehavior.trap, which makes this the type "trapwright.trap".
  CONFIG.RegionBehavior.dataModels[TRAP_TYPE] = TrapRegionBehaviorType;
  CONFIG.RegionBehavior.typeIcons[TRAP_TYPE] = TRAP_ICON;
});

Hooks.once("ready", () => {
  if ( game.system.id !== "dnd5e" ) return;
  const fx = createFxDispatcher({ onError: error => console.error("Trapwright effects", error) });
  fx.register(createSequencerProvider({
    isActive: () => game.modules.get("sequencer")?.active === true && !!globalThis.Sequencer?.Database,
    exists: key => globalThis.Sequencer.Database.entryExists(key),
    sequence: () => new globalThis.Sequence()
  }));
  const services = {};
  // Tell the GM once per session when traps cannot animate in this world.
  let warnedFx = false;
  const warnIfNoAnimations = () => {
    if ( warnedFx || !game.user.isGM ) return;
    warnedFx = true;
    const sequencer = game.modules.get("sequencer")?.active;
    const jb2a = ["JB2A_DnD5e", "jb2a_patreon"].some(id => game.modules.get(id)?.active);
    if ( !sequencer || !jb2a ) ui.notifications.info(game.i18n.localize("TRAPWRIGHT.Notify.NoAnimations"));
  };
  initializePresetAPI({ fx, services }).then(registry => {
    palette = new TrapPalette(registry);
    Hooks.callAll("trapwright.ready", game.modules.get(MODULE_ID).api);
  }).catch(error => console.error("Trapwright preset loading", error));
  const activeGM = () => game.users.activeGM;
  const isActiveGM = () => activeGM()?.isSelf === true;
  const relay = createTrapRelay({
    socket: game.socket,
    getUserId: () => game.user.id,
    getActiveGMId: () => activeGM()?.id
  });
  const saves = createSaveRequests({
    isActiveGM,
    mode: () => game.settings.get(MODULE_ID, "rollMode"),
    timeoutMs: () => game.settings.get(MODULE_ID, "saveTimeout") * 1000,
    findOwner: actor => actor.type === "character"
      ? game.users.find(user => user.active && !user.isGM && actor.testUserPermission(user, "OWNER"))
      : undefined,
    createRequest: (actor, owner, ability, dc) => {
      // The GM sees why the trap has not finished yet.
      ui.notifications.info(game.i18n.format("TRAPWRIGHT.Notify.WaitingSave", { actor: actor.name, user: owner.name }));
      return createSaveCard(actor, owner, ability, dc);
    },
    rollSave: dnd5eAdapter.rollSave,
    onError: error => console.error("Trapwright save request", error)
  });
  Hooks.on("createChatMessage", (message, _options, userId) => saves.accept(message, userId));
  const controller = createTrapController({
    isActiveGM,
    adapter: dnd5eAdapter,
    requestSave: saves.request,
    revealRegion: revealTrapRegion,
    onNotice: postTrapNotice,
    onSighting: postTrapSighting,
    noticeMode: () => game.settings.get(MODULE_ID, "noticeMode"),
    damageMode: () => game.settings.get(MODULE_ID, "damageMode"),
    findAreaTargets,
    onFired: (behavior, trap, targets) => {
      warnIfNoAnimations();
      void fx.play({ behavior, trap, preset: palette?.registry.get(trap.presetId), targets });
      Hooks.callAll("trapwright.fired", behavior, targets);
    }
  });
  const onTrapResult = async (behavior, results) => {
    await postTrapResult(behavior, results);
    Hooks.callAll("trapwright.triggered", behavior, results);
  };
  // A trigger no GM could resolve is recorded in a GM-only chat message and caught up later.
  const recordMissed = (reason, behavior, token) => {
    if ( !behavior || !token?.actor ) return;
    const gmIds = game.users.filter(user => user.isGM).map(user => user.id);
    const record = missedTriggerMessage({ behavior, token, reason, gmIds });
    record.content = `<p>${foundry.utils.escapeHTML(game.i18n.localize("TRAPWRIGHT.Notify.MissedTrigger"))}</p>`;
    ChatMessage.implementation.create(record).catch(error => console.error("Trapwright missed trigger", error));
    ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.Notify.MissedTrigger"));
  };
  const catchUp = async () => {
    if ( !isActiveGM() ) return;
    const records = unhandledMissed(game.messages.contents);
    if ( !records.length ) return;
    const plan = planCatchUp(records, {
      findBehavior: uuid => fromUuidSync(uuid) ?? null,
      findToken: uuid => fromUuidSync(uuid) ?? null,
      isInside: (behavior, token) => tokenInsideTrap(behavior, token),
      canTrigger: behavior => ["hidden", "revealed"].includes(behavior.system?.state)
    });
    const handled = record => record.message.update({ [`flags.${MODULE_ID}.${MISSED_KEY}.handled`]: true }).catch(() => {});
    for ( const { record, reason } of plan.report ) {
      await handled(record);
      const token = fromUuidSync(record.token);
      const behavior = fromUuidSync(record.behavior);
      if ( reason === "gone" || !token || !behavior ) continue;
      ui.notifications.warn(game.i18n.format("TRAPWRIGHT.Notify.CatchUpMissed", { token: token.name, trap: behavior.name }));
    }
    for ( const { record, behavior, token } of plan.fire ) {
      await handled(record);
      ui.notifications.info(game.i18n.format("TRAPWRIGHT.Notify.CatchUpFired", { token: token.name, trap: behavior.name }));
      await services.trigger({ behavior, token });
    }
  };
  Hooks.on("createChatMessage", message => { if ( message.flags?.[MODULE_ID]?.[MISSED_KEY] ) void catchUp(); });
  Hooks.on("userConnected", () => { void catchUp(); });
  // Every client plays the built-in feedback when a trap goes off.
  Hooks.on("updateRegionBehavior", (behavior, changes) => {
    if ( behavior.type !== TRAP_TYPE || !changes.system?.state ) return;
    Hooks.callAll("trapwright.stateChanged", behavior, changes.system.state);
    if ( changes.system.state !== "triggered" ) return;
    if ( !game.settings.get(MODULE_ID, "feedback") ) return;
    const preset = palette?.registry.get(behavior.system.presetId);
    // Add-ons may replace the sound (set it to null after playing their own) or skip the flash.
    const feedback = { sound: preset?.sound ?? DEFAULT_SOUND, flash: true };
    Hooks.callAll("trapwright.feedback", behavior, feedback);
    playTrapFeedback(behavior, feedback);
  });
  sceneTraps = new SceneTraps(controller, onTrapResult, () => palette?.registry);
  services.manage = (behavior, action) => controller.manage(behavior, action);
  services.trigger = async ({ behavior, token }) => {
    // A chain or a puzzle plate sets off a trap the triggering token is not standing in. Aim such
    // a trap at whoever is in its own area (which may be nobody) instead of at the creature that
    // set off the first one, wherever it has wandered to.
    const outcome = await controller.trigger({
      behavior, token: tokenInsideTrap(behavior, token) ? token : null, event: { type: "gm.trigger" }
    });
    if ( outcome.accepted ) await onTrapResult(behavior, outcome.results);
    return outcome;
  };
  // One render for a burst of changes: "Reveal all" on 151 traps used to re-render 151 times.
  const refreshList = debounce(() => { if ( sceneTraps.rendered ) void sceneTraps.render(); }, 100);
  Hooks.on("canvasReady", refreshList);
  Hooks.on("updateRegionBehavior", behavior => { if ( behavior.type === TRAP_TYPE ) refreshList(); });
  // The list also went stale when a trap was added, deleted or pasted (QA).
  for ( const hook of ["createRegion", "deleteRegion", "createRegionBehavior", "deleteRegionBehavior"] ) {
    Hooks.on(hook, () => refreshList());
  }
  installTrapMarkers();
  mapButtons = installMapButtons({
    controller, postResult: onTrapResult, getRegistry: () => palette?.registry, isActiveGM
  });
  // Walls block spotting when the world setting is on; a missing wall backend never hides a trap.
  const seesTrap = createSightChecker();
  const canSee = (origin, region) => !game.settings.get(MODULE_ID, "wallsBlockSpotting") || seesTrap(origin, region);
  const canTriggerToken = token => canSetOffTrap(token, game.settings.get(MODULE_ID, "triggerWho"));
  const executeTrapAction = createTrapActions({
    isActiveGM, adapter: dnd5eAdapter, controller,
    confirmItem: confirmItemDisarm, onOutcome: postTrapActionOutcome, onResult: onTrapResult, canSee, canTriggerToken,
    noticeMode: () => game.settings.get(MODULE_ID, "noticeMode")
  });
  // "GM applies": damage and conditions go on when the GM presses Apply on the result card.
  const applyTargets = async (targets, indexes) => {
    if ( !isActiveGM() ) {
      ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.SceneTraps.ActiveGM"));
      return [];
    }
    const done = [];
    for ( const index of indexes ) {
      const target = targets[index];
      const actor = target && fromUuidSync(target.actor);
      if ( actor && await controller.applyEffect(actor, target.effect) ) done.push(index);
    }
    return done;
  };
  // "Ask me first": the GM answers a sighting from its chat card.
  const answerSighting = async (data, choice) => {
    if ( choice === "keep" ) return true;
    if ( !isActiveGM() ) {
      ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.SceneTraps.ActiveGM"));
      return false;
    }
    const behavior = fromUuidSync(data.behavior);
    const token = fromUuidSync(data.token);
    const shown = behavior && await controller.show(behavior, choice === "all" ? "all" : data.userIds, {
      token, userIds: data.userIds
    });
    if ( !shown ) ui.notifications.warn(game.i18n.localize("TRAPWRIGHT.Sighting.Gone"));
    return Boolean(shown);
  };
  Hooks.on("renderChatMessageHTML", (message, html) => renderDamageCard(message, html, applyTargets));
  Hooks.on("renderChatMessageHTML", (message, html) => renderSighting(message, html, answerSighting));
  // The same answers for the API (another module answering a card for the GM).
  services.answerSighting = (message, choice) => answerSightingCard(message, choice, answerSighting);
  services.applyDamage = (message, which) => applyDamageCard(message, which, applyTargets);
  Hooks.on("createChatMessage", (message, _options, userId) => {
    handleTrapActionRequest(message, userId, executeTrapAction)
      .catch(error => console.error("Trapwright action request", error));
  });
  Hooks.on("renderTokenHUD", (app, html) => renderTrapActions(app, html, sendTrapAction));

  const detectNearby = createPassiveDetection({
    isActiveGM,
    adapter: dnd5eAdapter,
    getOwners: actor => game.users.filter(user => !user.isGM && actor.testUserPermission(user, "OWNER")),
    controller, canSee
  });
  const pendingDetection = new WeakMap();
  Hooks.on("updateToken", (token, changes, _options, userId) => {
    if ( !isActiveGM() || !["x", "y", "elevation", "level"].some(key => Object.hasOwn(changes, key)) ) return;

    const pending = pendingDetection.get(token);
    if ( pending ) {
      Object.assign(pending, changes);
      return;
    }
    const position = { ...changes };
    pendingDetection.set(token, position);
    queueMicrotask(() => {
      pendingDetection.delete(token);
      // During split moves Foundry reports the new waypoint in the hook while the
      // token document can still expose its animation origin.
      const byGM = game.users.get(userId)?.isGM === true;
      detectNearby(token, position, { byGM }).catch(error => console.error("Trapwright passive detection", error));
    });
  });
  const onWallUpdate = createDoorTriggers({
    isActiveGM, controller, onResult: onTrapResult,
    getUser: id => game.users.get(id),
    openState: CONST.WALL_DOOR_STATES.OPEN,
    canTriggerToken
  });
  Hooks.on("updateWall", (wall, changes, _options, userId) => {
    onWallUpdate(wall, changes, userId).catch(error => console.error("Trapwright door trap", error));
  });
  setTrapEventHandler(createRegionEventHandler({
    relay, controller, activeGM, isActiveGM,
    combatFor: token => game.combat?.scene?.id === token.parent?.id ? game.combat : undefined,
    stopsMovement: () => game.settings.get(MODULE_ID, "stopMovement"),
    teleportTriggers: () => game.settings.get(MODULE_ID, "teleportTriggers"),
    canTriggerToken,
    onResult: onTrapResult,
    onMissed: (reason, behavior, token) => {
      debug("missed trigger", { reason, behavior: behavior?.uuid, token: token?.uuid });
      // Only a miss no GM could answer is recorded; a teleport the world ignores is not one.
      if ( reason === "noGM" || reason === "timeout" || reason === "error" ) recordMissed(reason, behavior, token);
    }
  }));
  void catchUp();
});
