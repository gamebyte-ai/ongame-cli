/**
 * Samples each tab's idle in game time: the seconds the game passes to `icons.update`, which are what an idle loop
 * plays on. The page's own frames are not game time. On a loaded host the headless page drew 7-8 frames in 1.5 s and
 * the game capped each update at 0.1 s, so a 1.5 s wall-time sample saw 0.7-0.8 s of a 4 s idle loop at 7-8 points
 * (ongame board item i_okwwndow). A Home icon whose roof alone idles (peak 0.03) read 0.0102, 0.0145 and 0.0205 on
 * one build against a bar of 0.02.
 *
 * After each update it reads every tab's probe: the largest part offset from rest, measured as the phone check's
 * frame recorder does, and the largest idle strength. `seconds` sums the seconds passed and `updates` counts them.
 *
 * Self-contained, so the phone check can define it in the page: page.evaluate(`window.clockIdle = ${clockIdle}`).
 */
export function clockIdle(icons, ids) {
  const tabs = {};
  for (const id of ids) tabs[id] = { most: 0, idle: 0 };
  const clock = { seconds: 0, updates: 0, tabs };
  const own = Object.prototype.hasOwnProperty.call(icons, 'update'), update = icons.update;
  let on = true;
  icons.update = function (seconds, ...rest) {
    const result = update.call(this, seconds, ...rest);
    if (on) {
      clock.seconds += seconds;
      clock.updates++;
      for (const id of ids) {
        const p = icons.probe(id), tab = tabs[id];
        for (const q of Object.values(p.parts)) {
          const turn = Math.abs(q.rotation) % (2 * Math.PI);
          tab.most = Math.max(tab.most, Math.abs(q.x), Math.abs(q.y), Math.min(turn, 2 * Math.PI - turn), Math.abs(q.scaleX - 1), Math.abs(q.scaleY - 1));
        }
        tab.idle = Math.max(tab.idle, p.idle);
      }
    }
    return result;
  };
  /** Puts icons.update back as it was and returns the clock: { seconds, updates, tabs: { [id]: { most, idle } } }. */
  const stop = () => {
    on = false;
    if (own) icons.update = update; else delete icons.update;
    return clock;
  };
  return { clock, stop };
}

/** The stock idle loop's length in seconds (partRoles.ts IDLE_SECONDS). The phone check samples at least this much
 * game time, so every phase of the loop is seen. */
export const IDLE_LOOP_SECONDS = 4;

/** The phone check's rule for the selected tab: the sample covered one idle loop of game time, a part moved more than
 * 0.02 from rest, and the idle played at full strength. */
export const idleFits = (clock, id) =>
  clock.seconds >= IDLE_LOOP_SECONDS && clock.tabs[id].most > 0.02 && clock.tabs[id].idle === 1;
