/**
 * What each Scene Traps button will do to this trap, in words. Pure, so it can be tested in Node;
 * the panel passes dnd5e's own skill and tool names in.
 */

const identity = value => value;

/**
 * @param {object} trap  The trap's system data.
 * @param {object} options
 * @param {string} options.name       The trap's name.
 * @param {string} [options.tokenName]  The selected token, when there is one.
 * @param {object} [options.labels]   { skill, tool } name lookups.
 * @returns {Record<string, string>}  A tooltip per action.
 */
export function actionTooltips(trap, { name, tokenName, labels = {} } = {}) {
  const { skill = identity, tool = identity } = labels;
  const disarm = trap.disarm ?? { kind: "none" };
  let disarmText;
  if ( disarm.kind === "check" ) {
    const check = disarm.skill ? skill(disarm.skill) : disarm.tool ? tool(disarm.tool) : "ability";
    disarmText = `Disarm: ${check} DC ${disarm.dc}`;
    if ( disarm.failTriggers !== false ) disarmText += `. Failing by ${disarm.failBy ?? 5} or more sets it off`;
  } else if ( disarm.kind === "item" ) {
    disarmText = `Disarm: needs an item${disarm.hint ? `. ${disarm.hint}` : ""}`;
  } else if ( disarm.kind === "auto" ) disarmText = "Disarm: no check needed";
  else disarmText = "Disarm: nothing to do";

  return {
    pan: `Pan the map to ${name}`,
    reveal: trap.revealedAll ? `${name} is already revealed to everyone` : `Reveal ${name} to everyone`,
    hide: `Hide ${name} from players`,
    arm: `Arm ${name} so it can go off again`,
    disarm: disarmText,
    trigger: tokenName ? `Set off ${name} on ${tokenName}` : `Select a token, then set off ${name}`,
    reset: `Reset ${name}: re-arm it and clear its fire count`,
    edit: `Edit ${name}`
  };
}
