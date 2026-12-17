/**
 * SELF-CHECK LINES — open the game with `?test=1` and it prints one line per feature it checked:
 *
 *   pass boot
 *   pass swap-tiles
 *   fail level-complete
 *
 * WHY IT IS IN THE SCAFFOLD. A screenshot that "looks fine" says nothing about whether a feature works; a review
 * that judged a game without exercising it passed broken games. The line FORMAT is the frame: a verifier reads
 * `pass <name>` / `fail <name>` from the console without knowing the game. WHICH features to check is the game's
 * job — call `selfCheck` where each feature can prove itself (see knowledge pattern `gamelabs-self-check`).
 *
 * Without `?test=1` it does nothing and costs nothing, so it is safe to leave in a shipped build.
 * A check that throws prints `fail <name>`; it never takes the game down.
 */
export function selfCheckEnabled(): boolean {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get('test') === '1';
  } catch {
    return false;
  }
}

/** Print `pass <name>` or `fail <name>` when the page was opened with `?test=1`. `name` is one word: no spaces. */
export function selfCheck(name: string, check: boolean | (() => boolean)): void {
  if (!selfCheckEnabled()) return;
  let ok = false;
  try {
    ok = typeof check === 'function' ? check() : check;
  } catch {
    ok = false;
  }
  console.log(`${ok ? 'pass' : 'fail'} ${name.trim().replace(/\s+/g, '-')}`);
}
