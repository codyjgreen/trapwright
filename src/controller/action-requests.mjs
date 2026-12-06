import { MODULE_ID } from "../config.mjs";

const FLAG = "actionRequest";
const PREFIX = "TRAPWRIGHT.Actions";

export async function sendTrapAction(token, action, behaviorUuid) {
  const gm = game.users.activeGM;
  if ( !gm ) {
    ui.notifications.warn(game.i18n.localize(`${PREFIX}.NoGM`));
    return;
  }
  // Foundry supplies the author of the created document to the receiving GM.
  return ChatMessage.implementation.create({
    content: game.i18n.localize(`${PREFIX}.Requested`),
    whisper: [gm.id],
    flags: { [MODULE_ID]: { [FLAG]: { tokenUuid: token.uuid, action, behaviorUuid } } }
  });
}

export async function handleTrapActionRequest(message, userId, execute) {
  if ( !game.users.activeGM?.isSelf || message.author?.id !== userId ) return;
  const request = message.getFlag(MODULE_ID, FLAG);
  if ( !request || typeof request.tokenUuid !== "string"
    || !/^Scene\.[a-zA-Z0-9]+\.Token\.[a-zA-Z0-9]+$/.test(request.tokenUuid) ) return;
  const token = await fromUuid(request.tokenUuid);
  const user = game.users.get(userId);
  if ( !token || !user || token.parent.id !== user.viewedScene ) return;
  await execute({ token, user, action: request.action, behaviorUuid: request.behaviorUuid });
}
