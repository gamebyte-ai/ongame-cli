/** Analytics v2 seam: delegates to the existing SDK without creating a game identity.
 * Calls are safe when the SDK is absent or throws. Keep labels and metadata to short
 * game codes, numbers and booleans; never send player text, names, URLs or positions.
 */

type Meta = Record<string, string | number | boolean>;
type LevelMeta = Meta & { level_id?: string; difficulty?: string };
type LevelResult = 'complete' | 'fail' | 'quit';
export type Consent = 'granted' | 'denied' | 'unknown';

type FirebaseLog = (name: string, params: Record<string, string | number>) => void;
let firebaseLog: FirebaseLog | undefined;
let deniedFallback = false;

export function setFirebaseAnalytics(logEvent?: FirebaseLog): void {
  firebaseLog = logEvent;
}

function mirror(name: string, meta?: Record<string, unknown>): void {
  if (!firebaseLog || consent() === 'denied') return;
  try {
    const params: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(meta ?? {})) {
      if (typeof value === 'boolean') params[key] = Number(value);
      else if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) params[key] = value;
    }
    const event = name.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 40);
    void Promise.resolve(firebaseLog(event, params)).catch(() => {});
  } catch { /* Optional reporting must not interrupt play. */ }
}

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
  const allow = analytics === true;
  deniedFallback = !allow;
  try {
    const g = globalThis as { __ongameConsent?: false };
    if (allow) delete g.__ongameConsent;
    const h = handle();
    if (h) h.setConsent?.(allow);
    else if (!allow) g.__ongameConsent = false;
  } catch {
    /* analytics must never break the game */
  }
}

/**
 * Read the player's answer for Settings: denied means off, granted means on, unknown means no answer.
 * Read again when Settings opens/renders and after a toggle; this is not a subscription or collection status.
 * A running SDK owns the answer when readable; otherwise a pre-start or last known denial stays denied.
 */
export function consent(): Consent {
  try {
    const answer = handle()?.consent?.();
    if (answer) {
      deniedFallback = answer === 'denied';
      return answer;
    }
  } catch {
    /* fall back to last known denial */
  }
  try {
    if ((globalThis as { __ongameConsent?: false }).__ongameConsent === false) return 'denied';
  } catch {
    /* analytics must never break the game */
  }
  return deniedFallback ? 'denied' : 'unknown';
}

/** Call from settings to start a new random analytics identity. Purchases and the consent answer stay unchanged. */
export function resetId(): void {
  safely(undefined, (h) => h.resetId?.());
}

/** Call when a screen becomes visible: 'menu', 'game', 'shop', 'settings', 'level_select'. Time per screen comes from this. */
export function screen(screenId: string): void {
  safely(undefined, (h) => h.screen?.(screenId));
  mirror('screen_view', { screen: screenId });
}

/** Report a control activation through the SDK tap method when available. */
export function tap(controlId: string, meta?: Meta): void {
  safely(undefined, (h) => h.tap?.(controlId, meta));
  if (firebaseLog) mirror('ui_tap', { ...meta, control: controlId });
}

/**
 * Call when a level actually begins play — after the intro/transition, not when it is selected in a menu. Returns
 * the attempt id: keep it, and pass it to `levelEnd`. A retry is a new attempt, so call this again on every retry.
 * If the page closes with the attempt still open, the SDK sends `level_abandoned` for it by itself; do not send a quit
 * on page close yourself. Returns '' when telemetry is absent.
 */
export function levelStart(level: number, meta?: LevelMeta): string {
  if (!Number.isFinite(level)) return ''; // a non-numeric level is dropped downstream anyway — do not pretend it was sent
  const attempt = safely('', (h) => h.levelStart?.(level, meta));
  if (firebaseLog && attempt) mirror('level_start', { ...meta, level });
  return attempt;
}

/**
 * Call when the attempt ends. 'complete' only on a genuine WIN, 'fail' on a loss (out of moves, out of time, died),
 * 'quit' when the player leaves it on purpose (back to the menu, restart). Counting a fail or a quit as a completion
 * hides the difficulty spike the funnel exists to find. Useful extras: `score`, `stars`, `moves` on a win;
 * `reason` and `progress` (0..1) on a fail or a quit.
 */
export function levelEnd(attemptId: string, result: LevelResult, meta?: Meta): void {
  safely(undefined, (h) => h.levelEnd?.(attemptId, result, meta));
  mirror('level_' + result, meta);
}

/** Soft currency moved: `economy('earn', 'coins', 50, 'level_reward')`, `economy('spend', 'coins', 20, 'booster')`. */
export function economy(kind: 'earn' | 'spend', currency: string, amount: number, source: string): void {
  safely(undefined, (h) => h.economy?.(kind, currency, amount, source));
  mirror('economy', { kind, currency, amount, source });
}

/** A tutorial step was shown (`done` false) or completed (`done` true). Where new players drop out comes from this. */
export function tutorial(stepId: string, done?: boolean): void {
  safely(undefined, (h) => h.tutorial?.(stepId, done));
  mirror('tutorial_step', { step: stepId, done: !!done });
}

/**
 * A game-specific event, sent as `design:<name>`. At most 8 meta keys, each a number, a boolean or a short code.
 * Prefer the calls above when one fits: only they join to attempts, screens and players across every game.
 */
export function track(name: string, meta?: Meta): void {
  if (!name) return;
  const event = name.startsWith('design:') ? name : `design:${name}`;
  safely(undefined, (h) => h.track(event, meta));
  mirror(event, meta);
}

// Legacy calls forward the original level event names to the existing SDK.

function emit(name: string, level: number, extra?: Record<string, unknown>): void {
  if (!Number.isFinite(level)) return;
  safely(undefined, (h) => h.track(name, { ...extra, level }));
  if (firebaseLog) mirror(name, { ...extra, level });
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
