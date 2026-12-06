/**
 * Debug logging. Turn it on in the browser console with `CONFIG.debug.trapwright = true`.
 * @module trapwright/debug
 */

import { MODULE_ID } from "./config.mjs";

/**
 * Log a debug message when debug logging is switched on.
 * @param {...*} args  Anything to log.
 */
export function debug(...args) {
  if ( !globalThis.CONFIG?.debug?.[MODULE_ID] ) return;
  console.debug(`${MODULE_ID} |`, ...args);
}
