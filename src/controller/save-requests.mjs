/**
 * Ask one active owner per character through dnd5e's native request card.
 * Read the resulting ChatMessage's system-assigned request ID and author.
 */
export function createSaveRequests({ isActiveGM, mode, timeoutMs, findOwner, createRequest, rollSave, onError }) {
  const byActor = new Map();
  const pending = new Map();

  async function ask(actor, ability, dc) {
    if ( !isActiveGM() ) return;
    const owner = mode() === "ask" ? findOwner(actor) : undefined;
    if ( owner ) {
      let card;
      try {
        card = await createRequest(actor, owner, ability, dc);
        if ( card && isActiveGM() ) {
          const total = await new Promise(resolve => {
            const finish = value => {
              clearTimeout(timer);
              pending.delete(card.id);
              resolve(value);
            };
            const timer = setTimeout(finish, timeoutMs());
            pending.set(card.id, { actorUuid: actor.uuid, ownerId: owner.id, finish });
          });
          if ( Number.isFinite(total) && isActiveGM() ) return total;
        }
      } catch ( error ) {
        onError(error);
      }
      // Remove an expired request so it cannot be mistaken for a current save.
      try {
        if ( card && isActiveGM() ) await card.delete();
      } catch ( error ) {
        onError(error);
      }
    }
    if ( isActiveGM() ) return rollSave(actor, ability, dc);
  }

  return {
    async request(actor, ability, dc) {
      const previous = byActor.get(actor.uuid) ?? Promise.resolve();
      const current = previous.catch(onError).then(() => ask(actor, ability, dc));
      byActor.set(actor.uuid, current);
      try {
        return await current;
      } finally {
        if ( byActor.get(actor.uuid) === current ) byActor.delete(actor.uuid);
      }
    },
    accept(message, userId) {
      if ( !isActiveGM() ) return;
      const result = message.getFlag("dnd5e", "requestResult");
      const request = pending.get(result?.requestId);
      if ( !request || result.actorUuid !== request.actorUuid ) return;
      if ( userId !== request.ownerId || message.author?.id !== request.ownerId ) return;
      const total = message.rolls?.[0]?.total;
      if ( Number.isFinite(total) ) request.finish(total);
    }
  };
}
