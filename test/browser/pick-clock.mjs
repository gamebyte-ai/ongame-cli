/**
 * Times each tab's pick in game time: the seconds the game passes to `icons.update`, which are what a pick plays on.
 * The page's own frame times are not game time. A game may pass its engine's frame time, and a stalled host stretched
 * that to 0.25-0.27 s a frame (ongame board item i_booxfciu): those frames, each capped at 100 ms, counted 200 ms of a
 * 760 ms pick.
 *
 * The update that ends a pick counts too: the pick played for part of it. So a pick lasted more than `from` (the
 * seconds of the updates after which it was still playing) and at most `to` (with the update that ended it). `ended`
 * counts the updates that ended a pick: with none, the pick was still playing and `to` bounds nothing.
 *
 * Self-contained, so the phone check can define it in the page: page.evaluate(`window.clockPicks = ${clockPicks}`).
 */
export function clockPicks(icons, ids) {
  const picks = {};
  for (const id of ids) picks[id] = { from: 0, to: 0, updates: 0, ended: 0 };
  const own = Object.prototype.hasOwnProperty.call(icons, 'update'), update = icons.update;
  let on = true;
  icons.update = function (seconds, ...rest) {
    const was = on ? ids.map((id) => icons.probe(id).selecting) : [];
    const result = update.call(this, seconds, ...rest);
    if (on) {
      ids.forEach((id, i) => {
        const pick = picks[id], now = icons.probe(id).selecting;
        if (now) { pick.from += seconds; pick.to += seconds; pick.updates++; } else if (was[i]) { pick.to += seconds; pick.updates++; pick.ended++; }
      });
    }
    return result;
  };
  /** Puts icons.update back as it was and returns each tab's pick: { from, to } in seconds, the updates it spanned, and
   * how many of them ended a pick. */
  return () => {
    on = false;
    if (own) icons.update = update; else delete icons.update;
    return picks;
  };
}

/** The phone check's rule: the pick ended, and its range in game time meets 0.3-0.8 s. A pick timed with no update
 * through window.__menu.icons.update, or not yet ended, fails it. */
export const pickFits = (pick) => pick.ended > 0 && pick.to > 0.3 && pick.from < 0.8;
