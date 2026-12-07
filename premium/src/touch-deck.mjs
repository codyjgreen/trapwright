/** Touch Deck actions for traps. Touch Deck calls handler(params) on the GM client and sends back the result. */
export function createTouchDeckActions(api, {
  scene = () => globalThis.canvas?.scene,
  selectedTokenId = () => globalThis.canvas?.tokens?.controlled?.[0]?.id
} = {}) {
  const describe = behavior => ({
    uuid: behavior.uuid, name: behavior.name, region: behavior.region?.name,
    state: behavior.system.state, level: behavior.system.level, fires: behavior.system.fires,
    presetId: behavior.system.presetId
  });
  const need = (value, what) => {
    if ( value === undefined || value === null || value === "" ) {
      throw Object.assign(new Error(`Missing ${what}`), { code: "BAD_PARAMS" });
    }
    return value;
  };
  return {
    "trapwright.list": async () => ({ traps: api.listTraps(scene()).map(describe) }),
    "trapwright.setState": async params => ({
      changed: await api.setState(need(params.uuid, "uuid"), need(params.state, "state"))
    }),
    "trapwright.trigger": async params => {
      // Fall back to the token the GM has selected, so a key does not need a token id.
      const tokenId = params.tokenId || selectedTokenId();
      const outcome = await api.trigger(need(params.uuid, "uuid"), { tokenId });
      return { accepted: outcome.accepted === true };
    }
  };
}

/** Add the actions to an installed Touch Deck without overwriting its own. */
export function installTouchDeckActions(touchDeckApi, actions) {
  if ( !touchDeckApi?.actions || Object.isFrozen(touchDeckApi.actions) ) return false;
  for ( const [name, handler] of Object.entries(actions) ) {
    if ( !(name in touchDeckApi.actions) ) touchDeckApi.actions[name] = handler;
  }
  return true;
}
