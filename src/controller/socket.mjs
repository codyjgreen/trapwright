import { MODULE_ID } from "../config.mjs";

export const TRAP_CHANNEL = `module.${MODULE_ID}`;
const TIMEOUT = 3000;
const MAX_PENDING = 128;

/**
 * Route movement decisions. A socket request only matches a Region event
 * independently observed by the GM, so a request cannot start a trap on its own.
 */
export function createTrapRelay({ socket, getUserId, getActiveGMId, timeoutMs = TIMEOUT, onError = console.error }) {
  const observed = new Map();
  const requests = new Map();
  const waiting = new Map();

  function remove(map, key) {
    const entry = map.get(key);
    if ( entry ) clearTimeout(entry.timer);
    map.delete(key);
    return entry;
  }

  function remember(map, key, entry, onExpire) {
    if ( map.has(key) || map.size >= MAX_PENDING ) return false;
    entry.timer = setTimeout(() => {
      map.delete(key);
      onExpire?.();
    }, timeoutMs);
    map.set(key, entry);
    return true;
  }

  function send(message) {
    // Foundry's module socket sends to other clients. Deliver locally for GM moves.
    socket.emit(TRAP_CHANNEL, message);
    receive(message);
  }

  function match(key) {
    const event = observed.get(key);
    const requestKey = JSON.stringify([key, event?.mover]);
    const request = requests.get(requestKey);
    if ( !event || !request || request.mover !== event.mover || getUserId() !== getActiveGMId() ) return;
    remove(observed, key);
    remove(requests, requestKey);
    let replied = false;
    const reply = action => {
      if ( replied || getUserId() !== getActiveGMId() ) return;
      replied = true;
      send({ type: "decision", key, mover: request.mover, gm: getUserId(), action });
    };
    Promise.resolve().then(() => event.resolve(reply)).then(() => reply("resume"), error => {
      reply("resume");
      onError(error);
    });
  }

  function receive(message) {
    if ( !message || typeof message.key !== "string" || message.key.length > 512 ) return;
    const { type, key, mover, gm, action } = message;
    if ( !gm || gm !== getActiveGMId() ) return;
    if ( type === "entry" && gm === getUserId() && typeof mover === "string" ) {
      const requestKey = JSON.stringify([key, mover]);
      if ( remember(requests, requestKey, { mover }) ) match(key);
    }
    if ( type === "decision" && mover === getUserId() && (action === "stop" || action === "resume") ) {
      const pending = waiting.get(key);
      if ( pending?.gm === gm ) remove(waiting, key).resolve(action);
    }
  }

  socket.on(TRAP_CHANNEL, receive);
  return {
    observe(key, mover, resolve) {
      if ( getUserId() !== getActiveGMId() ) return;
      if ( remember(observed, key, { mover, resolve }) ) match(key);
    },
    request(key, gm) {
      return new Promise((resolve, reject) => {
        if ( !remember(waiting, key, { gm, resolve }, () => resolve("timeout")) ) {
          resolve("resume");
          return;
        }
        try {
          send({ type: "entry", key, mover: getUserId(), gm });
        } catch ( error ) {
          remove(waiting, key);
          reject(error);
        }
      });
    }
  };
}
