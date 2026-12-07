/**
 * Trapwright Premium entry point. Everything is registered through the free core's public API.
 * @module trapwright-premium/main
 */
import { MAX_CHAIN_DEPTH, dueSteps, normalizeLinks, planChain } from "./chains.mjs";
import { playLocalShake, playLocalSound } from "./fx-curated.mjs";
import { createCuratedProvider, createLocalPlayer, FX_MESSAGE } from "./local-fx.mjs";
import { createChestHandler } from "./chests.mjs";
import { createFxMasterPlayer, FXMASTER_TYPE, removeLeftoverParticles } from "./fxmaster.mjs";
import { handleOpenRequest, openChestDialog, placeChest, renderChestButton } from "./chests-ui.mjs";
import { openConstellation } from "./constellation-ui.mjs";
import { openGenerator } from "./generator-ui.mjs";
import { createPlateHandler, MODULE_ID, PUZZLE_TYPE, PuzzlePlateBehaviorType, relockPuzzles, setPlateHandler } from "./puzzle.mjs";
import { createTouchDeckActions, installTouchDeckActions } from "./touch-deck.mjs";
import { installToolbar } from "./toolbar.mjs";

const TRAP_TYPE = "trapwright.trap";
const isActiveGM = () => game.users.activeGM?.isSelf === true;

// The scene controls are built from every hook registered so far, so this has to be registered
// now rather than from "trapwright.ready" (which the core fires after its presets have loaded).
let coreApi;
installToolbar({
  api: () => coreApi,
  open: {
    generator: api => openGenerator(api),
    chest: api => openChestDialog(api),
    constellation: api => openConstellation(api)
  }
});

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "fxmaster", {
    name: "TRAPWRIGHT_PREMIUM.Settings.FxMaster.Name",
    hint: "TRAPWRIGHT_PREMIUM.Settings.FxMaster.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  CONFIG.RegionBehavior.dataModels[PUZZLE_TYPE] = PuzzlePlateBehaviorType;
  CONFIG.RegionBehavior.typeIcons[PUZZLE_TYPE] = "fa-solid fa-puzzle-piece";
});

Hooks.once("trapwright.ready", api => {
  coreApi = api;
  // FX Master particles in the trap area, added on the active GM as the trap goes off.
  const fxmasterActive = () => game.modules.get("fxmaster")?.active === true
    && !!CONFIG.RegionBehavior.dataModels[FXMASTER_TYPE] && game.settings.get(MODULE_ID, "fxmaster");
  const playParticles = createFxMasterPlayer({ isActive: fxmasterActive, onError: error => console.error("Trapwright Premium FX Master", error) });
  Hooks.on("trapwright.fired", behavior => { if ( isActiveGM() ) void playParticles(behavior); });
  if ( isActiveGM() && fxmasterActive() ) {
    removeLeftoverParticles(game.scenes).catch(error => console.error("Trapwright Premium FX Master", error));
  }

  registerPacks(api).catch(error => console.error("Trapwright Premium packs", error));

  const sequencerActive = () => game.modules.get("sequencer")?.active === true && !!globalThis.Sequencer?.Database;
  const reducedMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  // Every client plays the animation for itself from its own Sequencer database, so a GM with
  // JB2A Patreon can no longer make Free-database players show "Invalid Asset".
  const playLocally = createLocalPlayer({
    exists: key => globalThis.Sequencer.Database.entryExists(key),
    sequence: () => new globalThis.Sequence(),
    reducedMotion
  });
  game.socket.on(`module.${MODULE_ID}`, message => {
    if ( message?.type !== FX_MESSAGE || !sequencerActive() ) return;
    playLocally(message).catch(error => console.error("Trapwright Premium animation", error));
  });
  api.registerFxProvider(createCuratedProvider({
    isActive: sequencerActive,
    broadcast: message => {
      game.socket.emit(`module.${MODULE_ID}`, message);
      // Foundry's module socket only reaches other clients, so the GM plays its own copy too.
      if ( sequencerActive() ) playLocally(message).catch(error => console.error("Trapwright Premium animation", error));
    }
  }));
  // PSFX sounds replace the built-in sound on each client that has the trap's sound available.
  Hooks.on("trapwright.feedback", (behavior, feedback) => {
    if ( !feedback.sound || !sequencerActive() ) return;
    try {
      const played = playLocalSound(behavior.system.presetId, {
        exists: key => globalThis.Sequencer.Database.entryExists(key),
        sequence: () => new globalThis.Sequence()
      });
      if ( played ) feedback.sound = null;
    } catch ( error ) {
      console.error("Trapwright Premium sound", error);
    }
  });
  // Every client shakes its own screen, so each player's reduced-motion preference is respected.
  Hooks.on("trapwright.stateChanged", (behavior, state) => {
    if ( state !== "triggered" || !sequencerActive() ) return;
    try {
      playLocalShake(behavior.system.presetId, {
        exists: key => globalThis.Sequencer.Database.entryExists(key),
        sequence: () => new globalThis.Sequence(),
        reducedMotion: reducedMotion() || !game.settings.get("trapwright", "feedback")
      });
    } catch ( error ) {
      console.error("Trapwright Premium shake", error);
    }
  });

  setPlateHandler(createPlateHandler({
    isActiveGM, api,
    notify: (outcome, { group }) => ChatMessage.implementation.create({
      content: game.i18n.format(`TRAPWRIGHT_PREMIUM.Puzzle.Outcome.${outcome}`, { group }),
      whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id)
    })
  }));

  installChains(api);
  Hooks.on("trapwright.stateChanged", (behavior, state) => {
    if ( isActiveGM() ) relockPuzzles(behavior, state).catch(error => console.error("Trapwright Premium puzzle", error));
  });

  const openChest = createChestHandler({
    isActiveGM, api, moduleId: MODULE_ID, resolve: uuid => fromUuid(uuid),
    notify: (outcome, { token }) => ChatMessage.implementation.create({
      content: game.i18n.format(`TRAPWRIGHT_PREMIUM.Chest.Outcome.${outcome}`, { name: foundry.utils.escapeHTML(token.name) }),
      // The chest's trap is hidden, so what happened to it is for the GM only.
      whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id)
    })
  });
  Hooks.on("createChatMessage", (message, _options, userId) => {
    handleOpenRequest(message, userId, openChest).catch(error => console.error("Trapwright Premium chest", error));
  });
  Hooks.on("renderTokenHUD", renderChestButton);
  game.modules.get(MODULE_ID).api = Object.freeze({
    placeChest: (scene, options) => placeChest(api, scene, options)
  });

  const touchDeck = game.modules.get("foundry-touch-deck");
  if ( touchDeck?.active ) installTouchDeckActions(touchDeck.api, createTouchDeckActions(api));

  ui.controls?.render();
});

/**
 * A chain target's label. Several traps share a preset name, and the Region and behavior names are
 * usually the same, so "Slick Floor · Slick Floor" told the GM nothing (QA); the square it sits on does.
 */
function trapLabel(behavior, scene) {
  const name = behavior.region.name === behavior.name ? behavior.region.name : `${behavior.region.name} · ${behavior.name}`;
  const size = scene?.grid?.size;
  const bounds = behavior.region.bounds;
  if ( !size || !bounds ) return name;
  return `${name} (${game.i18n.format("TRAPWRIGHT_PREMIUM.Chain.At", {
    column: Math.round(bounds.x / size) + 1, row: Math.round(bounds.y / size) + 1
  })})`;
}

/* -------------------------------------------- */
/*  Trap packs                                  */
/* -------------------------------------------- */

/** Monthly packs are data only: a folder of presets listed in its index.json. */
export const PACKS = Object.freeze([{ folder: "sun-king", name: "Tomb of the Sun King" }]);

async function registerPacks(api) {
  const load = async path => {
    const response = await fetch(foundry.utils.getRoute(`modules/${MODULE_ID}/packs/${path}`));
    if ( !response.ok ) throw new Error(`Unable to load ${path} (${response.status}).`);
    return response.json();
  };
  for ( const { folder, name } of PACKS ) {
    const files = await load(`${folder}/index.json`);
    api.registerPresets(name, await Promise.all(files.map(file => load(`${folder}/${file}`))));
  }
}

/* -------------------------------------------- */
/*  Chained traps                               */
/* -------------------------------------------- */

function installChains(api) {
  // The chain that led to each firing, so a loop A → B → A stops.
  const paths = new Map();

  async function fire(step, token) {
    if ( !isActiveGM() ) return;
    const target = await fromUuid(step.uuid);
    const scene = target?.parent?.parent;
    const actorToken = token?.parent === scene ? token : scene?.tokens.find(candidate => candidate.actor);
    if ( target?.type !== TRAP_TYPE || !actorToken ) return;
    paths.set(target.uuid, step.path);
    try {
      await api.trigger(target, { token: actorToken });
    } catch ( error ) {
      console.error("Trapwright Premium chain", error);
    } finally {
      paths.delete(target.uuid);
    }
  }

  Hooks.on("trapwright.triggered", async (behavior, results) => {
    if ( !isActiveGM() ) return;
    const links = normalizeLinks(behavior.getFlag(MODULE_ID, "chain"));
    if ( !links.length ) return;
    const scene = behavior.parent.parent;
    const combat = game.combat?.started && game.combat.scene?.id === scene.id ? game.combat : null;
    const path = [...(paths.get(behavior.uuid) ?? []), behavior.uuid];
    const { now, later } = planChain(links, { combat, path });
    const token = results.find(result => result.token)?.token;
    if ( later.length ) {
      const pending = scene.getFlag(MODULE_ID, "pendingChains") ?? [];
      await scene.setFlag(MODULE_ID, "pendingChains",
        [...pending, ...later.map(step => ({ ...step, tokenUuid: token?.uuid ?? "" }))]);
    }
    for ( const step of now ) await fire(step, token);
  });

  Hooks.on("updateCombat", async (combat, changes) => {
    if ( !isActiveGM() || !("round" in changes) || !combat.scene ) return;
    const scene = combat.scene;
    const pending = scene.getFlag(MODULE_ID, "pendingChains") ?? [];
    if ( !pending.length ) return;
    const { due, waiting } = dueSteps(pending, { combatId: combat.id, round: combat.round });
    if ( !due.length ) return;
    await scene.setFlag(MODULE_ID, "pendingChains", waiting);
    for ( const step of due ) {
      if ( step.path.length >= MAX_CHAIN_DEPTH ) continue;
      await fire(step, step.tokenUuid ? await fromUuid(step.tokenUuid) : null);
    }
  });

  // A "Chain" section in the core trap editor: pick the traps this one sets off.
  Hooks.on("renderTrapEditor", (app, element) => {
    const root = element instanceof HTMLElement ? element : element?.[0];
    const tab = root?.querySelector('section.tab[data-tab="reset"]');
    if ( !tab || tab.querySelector(".trapwright-premium-chain") ) return;
    const behavior = app.behavior;
    const scene = behavior.parent.parent;
    const others = scene.regions.contents.flatMap(region => region.behaviors.contents)
      .filter(candidate => candidate.type === TRAP_TYPE && candidate !== behavior);
    const links = normalizeLinks(behavior.getFlag(MODULE_ID, "chain"));
    const { escapeHTML } = foundry.utils;
    const rows = [...links, { uuid: "", delay: 0 }].map((link, index) => {
      const options = [`<option value="">${escapeHTML(game.i18n.localize("TRAPWRIGHT_PREMIUM.Chain.None"))}</option>`,
        ...others.map(other => `<option value="${escapeHTML(other.uuid)}" ${other.uuid === link.uuid ? "selected" : ""}>`
          + `${escapeHTML(trapLabel(other, scene))}</option>`)].join("");
      const name = `flags.${MODULE_ID}.chain.${index}`;
      return `<div class="form-group"><label>${escapeHTML(game.i18n.localize("TRAPWRIGHT_PREMIUM.Chain.Target"))}</label>
        <div class="form-fields"><select name="${name}.uuid">${options}</select>
        <input type="number" name="${name}.delay" min="0" step="1" value="${link.delay}"
          aria-label="${escapeHTML(game.i18n.localize("TRAPWRIGHT_PREMIUM.Chain.Delay"))}"></div></div>`;
    }).join("");
    const fieldset = document.createElement("fieldset");
    fieldset.className = "trapwright-premium-chain";
    fieldset.innerHTML = `<legend>${escapeHTML(game.i18n.localize("TRAPWRIGHT_PREMIUM.Chain.Legend"))}</legend>${rows}
      <p class="hint">${escapeHTML(game.i18n.localize("TRAPWRIGHT_PREMIUM.Chain.Hint"))}</p>`;
    tab.append(fieldset);
  });

  // Store the editor's chain rows as a clean array.
  Hooks.on("preUpdateRegionBehavior", (behavior, changes) => {
    const raw = changes.flags?.[MODULE_ID]?.chain;
    if ( behavior.type !== TRAP_TYPE || raw === undefined ) return;
    // Arrays replace the stored value outright, so removed rows disappear.
    changes.flags[MODULE_ID].chain = normalizeLinks(raw);
  });
}
