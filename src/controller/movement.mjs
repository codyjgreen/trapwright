/**
 * Hold a local move while the active GM decides whether the trap catches the token.
 * The request function resolves to the GM's movement decision or throws on transport failure.
 */
/**
 * Put a token that was halted mid-move back on the grid. Foundry stops the animation wherever it
 * was, which left tokens a pixel inside the trap's edge (QA: y=1949 instead of 1900).
 * @returns {Promise<boolean>}  Whether the token was moved.
 */
export async function snapStoppedToken(token) {
  const grid = token?.parent?.grid?.size;
  if ( !Number.isFinite(grid) || grid <= 0 || !Number.isFinite(token.x) || !Number.isFinite(token.y) ) return false;
  const x = Math.round(token.x / grid) * grid;
  const y = Math.round(token.y / grid) * grid;
  if ( x === token.x && y === token.y ) return false;
  await token.update({ x, y });
  return true;
}

export async function handleTrapEntry({ token, movement, activeGM, request, onMissed, timeoutMs = 3000 }) {
  if ( !movement ) return;
  if ( !activeGM ) {
    onMissed?.("noGM");
    return;
  }

  const resume = token.pauseMovement();
  if ( !resume ) {
    // Instant moves such as teleports cannot be paused. Still ask the GM so the trap fires.
    try {
      await request(activeGM);
    } catch {
      onMissed?.("error");
    }
    return;
  }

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

  if ( decision === "stop" && token.stopMovement() ) {
    try {
      await snapStoppedToken(token);
    } catch ( error ) {
      // A failed snap must never strand the token: the trap has already fired.
      onMissed?.("snapFailed");
    }
    return;
  }
  await resume();
  if ( decision === "timeout" || decision === "error" ) onMissed?.(decision);
}
