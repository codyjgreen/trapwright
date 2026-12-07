/**
 * Which GM buttons a trap shows on the map, and what each one says. No Foundry globals, so the
 * decisions can be tested in Node; map-buttons.mjs draws them and runs the actions.
 */

const PREFIX = "TRAPWRIGHT.MapButtons";

/**
 * @param {string} name                  The trap's name.
 * @param {object} trap                  The trap behavior's system data.
 * @param {object} helpers
 * @param {(key: string, data?: object) => string} helpers.format  i18n format/localize.
 * @param {(userIds: string[]) => string[]} helpers.names          Player names for user IDs.
 * @returns {{action: string, operation?: string, icon: string, tooltip: string, active?: boolean, disabled?: boolean}[]}
 */
export function mapButtons(name, trap, { format, names }) {
  const busy = trap.state === "triggered";

  // Eye: who can see the trap, and one click to change it.
  let visibility;
  if ( trap.revealedAll ) {
    visibility = { operation: "hide", active: true, tooltip: format(`${PREFIX}.Visible.Tooltip`, { name }) };
  } else if ( trap.revealedTo?.length ) {
    visibility = {
      operation: "reveal", active: true,
      tooltip: format(`${PREFIX}.SeenBy.Tooltip`, { name, names: names(trap.revealedTo).join(", ") })
    };
  } else {
    visibility = { operation: "reveal", active: false, tooltip: format(`${PREFIX}.Hidden.Tooltip`, { name }) };
  }

  // Power: switch an armed trap off, arm a disarmed one, reset a spent one.
  const power = trap.state === "disarmed" ? "arm" : trap.state === "spent" ? "reset" : "disarm";

  // Set off: a single-target trap needs the GM's selected token; an area trap hits whoever is in it.
  const area = trap.effectArea?.mode && trap.effectArea.mode !== "triggerer";

  return [
    { action: "visibility", icon: visibility.active ? "fa-solid fa-eye" : "fa-solid fa-eye-slash", ...visibility, disabled: busy },
    {
      action: "power", operation: power, disabled: busy,
      icon: power === "arm" ? "fa-solid fa-power-off" : power === "reset" ? "fa-solid fa-rotate-left" : "fa-solid fa-ban",
      tooltip: format(`${PREFIX}.Power.${power}`, { name })
    },
    {
      action: "trigger", icon: "fa-solid fa-bolt", disabled: busy || trap.state === "disarmed" || trap.state === "spent",
      tooltip: format(`${PREFIX}.Trigger.${area ? "area" : "token"}`, { name })
    },
    { action: "edit", icon: "fa-solid fa-sliders", tooltip: format(`${PREFIX}.Edit`, { name }), disabled: false }
  ];
}
