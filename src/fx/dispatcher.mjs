/**
 * Effect dispatch, kept apart from trap resolution. Providers (the Premium add-on, the optional
 * Sequencer integration) run on the active GM after a trap resolves. A provider returns true when it
 * played something, false to decline. Failures are logged and never affect the trap.
 */
export function createFxDispatcher({ onError = console.error } = {}) {
  const providers = [];

  function register(provider) {
    if ( typeof provider?.play !== "function" || typeof provider.id !== "string" || !provider.id ) {
      throw new TypeError("An effects provider needs an id and a play(context) function.");
    }
    if ( providers.some(existing => existing.id === provider.id) ) {
      throw new Error(`Duplicate effects provider: ${provider.id}`);
    }
    providers.push(provider);
    providers.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }

  /** Try providers by priority until one plays. Returns the id of the provider that played, if any. */
  async function play(context) {
    for ( const provider of providers ) {
      try {
        if ( provider.available && !provider.available() ) continue;
        if ( await provider.play(context) === true ) return provider.id;
      } catch ( error ) {
        onError(error);
      }
    }
    return null;
  }

  return { register, play, get ids() { return providers.map(provider => provider.id); } };
}
