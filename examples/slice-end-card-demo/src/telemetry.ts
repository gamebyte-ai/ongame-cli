/**
 * Player analytics: screens, taps, level attempts and how they end, coins, tutorial steps.
 *
 * Why this file exists at all, rather than the game calling the analytics handle directly: that handle
 * (`globalThis.ongameTelemetry`) only appears if the finished game is deployed with telemetry wired in. During
 * development it is simply not there. So a game that called it directly could only be instrumented AFTER the
 * level lifecycle was already written — a separate pass, done last, over code that already worked. That pass is
 * the one that does not happen, and the measured consequence was months of shipped games reporting sessions and
 * retention with an entirely empty funnel: nobody could say which level players quit on.
 *
 * With this shim the call is available while the levels are being WRITTEN, costs nothing when telemetry is
 * absent, and starts reporting by itself once the game is deployed. Nothing to remember later.
 *
 * What the deployed SDK does with no call from here: session start and end, active time, engagement every 30 s
 * with the frame rate, uncaught errors, pausing while the page is hidden or an ad plays, and a `ui_tap` for every tap
 * on a Pixi object whose eventMode is `static` or `dynamic` — named by its `label` (once `watchTaps` has the Pixi
 * app). So give every button a `label` ('play', 'buy_coins'): an unlabelled one is counted as "unlabelled". Call `tap()` only for what Pixi cannot see
 * (DOM buttons, keys, swipes).
 *
 * THREE RULES, all load-bearing:
 *
 * 1. `level` must be a NUMBER. The aggregation reads it numerically and DROPS the event otherwise — silently,
 *    with no error anywhere. `"world-2"` or `"3"` looks fine in the console and produces no funnel at all. If
 *    levels are named, pass their index and carry the name as `level_id`.
 * 2. Never let this throw into gameplay. Analytics failing must never be something the player can see, so every
 *    call is wrapped; a broken emitter costs a data point, not a frame.
 * 3. Never pass typed text, positions, URLs or anything that names the player. Ids and labels are short codes
 *    ('shop', 'buy_coins'); values are numbers, booleans or short codes. The server drops keys it does not know.
 */

type Meta = Record<string, string | number | boolean>;
type LevelMeta = Meta & { level_id?: string; difficulty?: string };
type LevelResult = 'complete' | 'fail' | 'quit';
export type Consent = 'granted' | 'denied' | 'unknown';

/** The emitter the deploy step installs. Absent during development, and that is the normal case. */
interface TelemetryHandle {
  track: (name: string, meta?: Record<string, unknown>) => void;
  setConsent?: (analytics: boolean) => void;
  consent?: () => Consent;
  resetId?: () => void;
  screen?: (screenId: string) => void;
  tap?: (controlId: string, meta?: Meta) => void;
  levelStart?: (level: number, meta?: LevelMeta) => string;
  levelEnd?: (attemptId: string, result: LevelResult, meta?: Meta) => void;
  economy?: (kind: 'earn' | 'spend', currency: string, amount: number, source: string) => void;
  tutorial?: (stepId: string, done?: boolean) => void;
  watchPixi?: (app?: unknown) => void;
}

const handle = (): TelemetryHandle | undefined =>
  (globalThis as { ongameTelemetry?: TelemetryHandle }).ongameTelemetry;

/** Runs one call into the handle; analytics must never break the game. */
function safely<T>(fallback: T, call: (h: TelemetryHandle) => T | undefined): T {
  try {
    const h = handle();
    return h ? (call(h) ?? fallback) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Lets the SDK see taps on Pixi objects. `main.ts` calls it once with the HUD's Pixi application after
 * `initialize()`. It also publishes the app as `globalThis.__PIXI_APP__` (the name Pixi's devtools read), so an SDK
 * that starts later still finds it.
 */
export function watchTaps(pixiApp: unknown): void {
  try {
    if (!pixiApp) return;
    const g = globalThis as { __PIXI_APP__?: unknown };
    g.__PIXI_APP__ ??= pixiApp;
    handle()?.watchPixi?.(pixiApp);
  } catch {
    /* analytics must never break the game */
  }
}

/**
 * The player's answer to "may we measure play?". `false` stops collection, clears what waits, and sends nothing more.
 *
 * Apply a saved "off" at boot, before the first `await`. The deployed SDK starts after the game's module, and while it
 * starts it sends what an earlier visit could not deliver. Called before the SDK exists, `false` is kept in
 * `globalThis.__ongameConsent`, and the SDK takes it as the player's answer before it sends anything. `true` at that
 * point only withdraws that "no": it is not taken as a yes. Never write the SDK's own storage keys.
 */
export function setConsent(analytics: boolean): void {
  try {
    const h = handle();
    const g = globalThis as { __ongameConsent?: false };
    if (h) h.setConsent?.(analytics === true);
    else if (analytics === true) delete g.__ongameConsent;
    else g.__ongameConsent = false;
  } catch {
    /* analytics must never break the game */
  }
}

/**
 * Read the player's answer for Settings: denied means off, granted means on, unknown means no answer.
 * Read again when Settings opens/renders and after a toggle; this is not a subscription or collection status.
 * A running SDK owns the answer. Before it starts, only a pre-start false is an answer.
 */
export function consent(): Consent {
  try {
    const h = handle();
    if (h) return h.consent?.() ?? 'unknown';
    return (globalThis as { __ongameConsent?: false }).__ongameConsent === false ? 'denied' : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Call from settings to start a new random analytics identity. Purchases and the consent answer stay unchanged. */
export function resetId(): void {
  safely(undefined, (h) => h.resetId?.());
}

/** Call when a screen becomes visible: 'menu', 'game', 'shop', 'settings', 'level_select'. Time per screen comes from this. */
export function screen(screenId: string): void {
  safely(undefined, (h) => h.screen?.(screenId));
}

/** A control was activated that the Pixi hook cannot see: a DOM button, a key, a swipe. Pixi buttons are counted by themselves. */
export function tap(controlId: string, meta?: Meta): void {
  safely(undefined, (h) => h.tap?.(controlId, meta));
}

/**
 * Call when a level actually begins play — after the intro/transition, not when it is selected in a menu. Returns
 * the attempt id: keep it, and pass it to `levelEnd`. A retry is a new attempt, so call this again on every retry.
 * If the page closes with the attempt still open, the SDK sends `level_abandoned` for it by itself; do not send a quit
 * on page close yourself. Returns '' when telemetry is absent.
 */
export function levelStart(level: number, meta?: LevelMeta): string {
  if (!Number.isFinite(level)) return ''; // a non-numeric level is dropped downstream anyway — do not pretend it was sent
  return safely('', (h) => h.levelStart?.(level, meta));
}

/**
 * Call when the attempt ends. 'complete' only on a genuine WIN, 'fail' on a loss (out of moves, out of time, died),
 * 'quit' when the player leaves it on purpose (back to the menu, restart). Counting a fail or a quit as a completion
 * hides the difficulty spike the funnel exists to find. Useful extras: `score`, `stars`, `moves` on a win;
 * `reason` and `progress` (0..1) on a fail or a quit.
 */
export function levelEnd(attemptId: string, result: LevelResult, meta?: Meta): void {
  safely(undefined, (h) => h.levelEnd?.(attemptId, result, meta));
}

/** Soft currency moved: `economy('earn', 'coins', 50, 'level_reward')`, `economy('spend', 'coins', 20, 'booster')`. */
export function economy(kind: 'earn' | 'spend', currency: string, amount: number, source: string): void {
  safely(undefined, (h) => h.economy?.(kind, currency, amount, source));
}

/** A tutorial step was shown (`done` false) or completed (`done` true). Where new players drop out comes from this. */
export function tutorial(stepId: string, done?: boolean): void {
  safely(undefined, (h) => h.tutorial?.(stepId, done));
}

// ---- Named events the analysed shipped games all send. Each joins across every ongame game, so ----
// ---- prefer one of these over a `track()` design event when it fits. Values are short codes and numbers only. ----

function named(name: string, meta: Record<string, string | number | boolean | undefined>): void {
  const clean: Meta = {};
  for (const [k, v] of Object.entries(meta)) {
    // The server drops a string longer than 64 characters, key and all: cut it here so the key arrives.
    if (typeof v === 'string') clean[k] = v.slice(0, 64);
    else if (typeof v === 'number' ? Number.isFinite(v) : v !== undefined) clean[k] = v as number | boolean;
  }
  safely(undefined, (h) => h.track(name, clean));
}

/** A booster, hint or power-up was used: `booster('hammer', 'owned')`. `source` is how the player got it: owned, bought, ad, gift. */
export function booster(boosterId: string, source: 'owned' | 'bought' | 'ad' | 'gift', count = 1): void {
  named('booster', { booster: boosterId, source, count: Number.isFinite(count) && count >= 1 ? Math.round(count) : 1 });
}

/**
 * A reward was claimed: the daily gift, a wheel spin, a chest, a streak prize. `day` is the calendar or streak day
 * when there is one; `doubled` is true when the player watched an ad for x2. Pair it with `economy('earn', ...)` for
 * the coins themselves.
 */
export function rewardClaim(rewardId: string, amount: number, currency: string, extra?: { day?: number; doubled?: boolean }): void {
  named('reward_claim', { reward: rewardId, amount, currency, day: extra?.day, doubled: extra?.doubled });
}

/** An offer or popup the game put in front of the player, and what they did: 'shown', then 'accepted' or 'dismissed'. */
export function offer(offerId: string, action: 'shown' | 'accepted' | 'dismissed', placement?: string): void {
  named('offer', { offer: offerId, action, placement });
}

/**
 * A notification step. 'prompt' when the game asks for permission (`askNo` counts the asks), 'granted' / 'denied'
 * with the answer, 'scheduled' per reminder set, 'opened' when the game starts from one. `kind` is the reminder's
 * kind ('comeback', 'lives_full', 'daily_gift').
 */
export function notification(action: 'prompt' | 'granted' | 'denied' | 'scheduled' | 'opened', kind?: string, askNo?: number): void {
  named('notification', { action, kind, ask_no: askNo });
}

/** A setting changed: `setting('sound', false)`, `setting('haptics', true)`, `setting('language', 'de')`. */
export function setting(settingId: string, value: boolean | string | number): void {
  if (typeof value === 'number' && !Number.isFinite(value)) return; // a setting with no value says nothing
  named('setting', { setting: settingId, value });
}

/** A checkpoint inside a level was reached (a stage of a long level, a mini level). `progress` is 0..1. */
export function checkpoint(level: number, checkpointId: string, progress?: number): void {
  if (!Number.isFinite(level)) return;
  const p = progress === undefined || !Number.isFinite(progress) ? undefined : Math.min(1, Math.max(0, progress));
  named('level_checkpoint', { level, checkpoint: checkpointId, progress: p });
}

// Uncaught errors and the frame rate need no call: the deployed SDK sends `error` (class, file, line; never the
// message) and adds `fps` and `longFrames` to its engagement events by itself.

/**
 * A game-specific event, sent as `design:<name>`. At most 8 meta keys, each a number, a boolean or a short code.
 * Prefer the calls above when one fits: only they join to attempts, screens and players across every game.
 */
export function track(name: string, meta?: Meta): void {
  if (!name) return;
  safely(undefined, (h) => h.track(name.startsWith('design:') ? name : `design:${name}`, meta));
}

// ---- 1.x calls: still valid. The SDK turns them into attempts, so existing level code keeps working. ----

function emit(name: string, level: number, extra?: Record<string, unknown>): void {
  if (!Number.isFinite(level)) return;
  safely(undefined, (h) => h.track(name, { ...extra, level }));
}

/** 1.x: same as `levelStart(level, extra)`, without the attempt id. */
export function trackLevelStart(level: number, extra?: Record<string, unknown>): void {
  emit('level_start', level, extra);
}

/** 1.x: ends the attempt open for this level as a win (`levelEnd(current, 'complete')`). */
export function trackLevelComplete(level: number, extra?: Record<string, unknown>): void {
  emit('level_complete', level, extra);
}

/** 1.x: ends the attempt open for this level as a loss (`levelEnd(current, 'fail')`). */
export function trackLevelFail(level: number, extra?: Record<string, unknown>): void {
  emit('level_fail', level, extra);
}
