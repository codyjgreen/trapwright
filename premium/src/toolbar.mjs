/**
 * The Premium scene-control tools. Registered at module load, not from "trapwright.ready":
 * Foundry builds the scene controls from every hook registered so far, and the core announces
 * "trapwright.ready" only after its presets have loaded, which is too late for the first build.
 */

const TOOLS = Object.freeze([
  { name: "trapwrightGenerator", kind: "generator", title: "TRAPWRIGHT_PREMIUM.Generator.Title", icon: "fa-solid fa-dice" },
  { name: "trapwrightChest", kind: "chest", title: "TRAPWRIGHT_PREMIUM.Chest.Title", icon: "fa-solid fa-box-open" },
  { name: "trapwrightConstellation", kind: "constellation", title: "TRAPWRIGHT_PREMIUM.Constellation.Title", icon: "fa-solid fa-star" }
]);

export const TOOL_NAMES = Object.freeze(TOOLS.map(tool => tool.name));

/**
 * @param {object} options
 * @param {object} [options.hooks]    Defaults to the Foundry Hooks global.
 * @param {() => boolean} [options.isGM]
 * @param {object|(() => object|undefined)} options.api  The core API, or a getter for it.
 * @param {Record<string, (api: object) => void>} options.open  What each tool opens.
 */
export function installToolbar({ hooks = globalThis.Hooks, isGM = () => globalThis.game?.user?.isGM === true, api, open }) {
  hooks.on("getSceneControlButtons", controls => {
    if ( !isGM() || !controls.regions ) return;
    for ( const tool of TOOLS ) {
      controls.regions.tools[tool.name] = {
        name: tool.name,
        title: tool.title,
        icon: tool.icon,
        button: true,
        // The presets may still be loading when the GM presses a tool; do nothing until they are.
        onChange: () => {
          const current = typeof api === "function" ? api() : api;
          if ( current ) open[tool.kind]?.(current);
        }
      };
    }
  });
}
