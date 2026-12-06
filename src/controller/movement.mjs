/**
 * Hold a local move while the active GM decides whether the trap catches the token.
 * The request function resolves to the GM's movement decision or throws on transport failure.
 */
export async function handleTrapEntry({ token, movement, activeGM, request, onMissed, timeoutMs = 3000 }) {
  if ( !movement ) return;
  if ( !activeGM ) {
    onMissed?.("noGM");
    return;
  }

  const resume = token.pauseMovement();
  if ( !resume ) return;

  let timer;
  let decision;
  try {
    decision = await Promise.race([
      new Promise(resolve => { timer = setTimeout(() => resolve("timeout"), timeoutMs); }),
      request(activeGM)
    ]);
  } catch {
    decision = "error";
  } finally {
    clearTimeout(timer);
  }

  if ( decision === "stop" && token.stopMovement() ) return;
  await resume();
  if ( decision === "timeout" || decision === "error" ) onMissed?.(decision);
}
