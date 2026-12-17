import type { SliceEndCardDemoApp } from './SliceEndCardDemoApp';

/**
 * The read-only surface a headless verifier reads to answer "is this game actually running, and is
 * it running the build I think it is?".
 *
 * This exists because of one failure mode that dominates every other in a canvas game: nothing
 * throws. A texture that never bound, a screen that never mounted, a name-keyed lookup that matched
 * zero entries — none of them raise. The console stays clean, `tsc` stays clean, and the page shows
 * a plausible-looking frame with something missing from it. A screenshot cannot tell you which,
 * and neither can an exit code.
 *
 * So the rule this file exists to enforce: A DIAGNOSTIC MUST BE DERIVED FROM THE THING IT MEASURES,
 * never maintained alongside it. A hand-kept list of "assets we expect" drifts from the real
 * loading code within a week and then reports success about a set that no longer exists. Register
 * through `requestBinding` / `settleBinding` at the same call site that does the real work, and the
 * report cannot disagree with the game.
 */

export type BindingState = 'requested' | 'ok' | 'failed';

export interface GameDiagnostics {
  /** Set by main.ts's boot catch. `null` means boot completed — NOT that the game is correct. */
  readonly bootError: string | null;
  /** Stamped at build time. Distinguishes "my change did not work" from "I am looking at a stale page". */
  readonly buildStamp: string;
  /** Whatever the game calls its current phase. Free-form on purpose; a probe asserts on it. */
  state: string;
  level: number;
  score: number;
  /** True once the game has finished asking for every binding it intends to ask for. */
  readonly registrationComplete: boolean;
  /** True once every requested binding has resolved either way. */
  readonly bindingsSettled: boolean;
  readonly bindings: Readonly<Record<string, BindingState>>;
  readonly failedBindings: readonly string[];
  /**
   * Uncaught errors and unhandled rejections since load. A throw inside a frame callback stops the
   * loop that called it — the engine's loop and Pixi's tickers request the next frame AFTER running
   * their listeners — so the game freezes on its last frame with one console line and input that
   * does nothing. A screenshot of that looks fine. Nonzero after a run is a failed run.
   * A failed BOOT is not counted here — `main.ts` catches it into `bootError` — so read both.
   */
  readonly runtimeErrors: number;
  /** The most recent one, so a probe can say WHICH, not only that something threw. */
  readonly lastRuntimeError: string | null;
}

const bindings = new Map<string, BindingState>();
let registrationComplete = false;
let runtimeErrors = 0;
let lastRuntimeError: string | null = null;

function recordRuntimeError(reason: unknown): void {
  runtimeErrors++;
  lastRuntimeError = reason instanceof Error ? `${reason.message}\n${reason.stack ?? ''}` : String(reason);
}

/** Called at the moment the game asks for an asset — same call site as the real request. */
export function requestBinding(id: string): void {
  bindings.set(id, 'requested');
}

/** Called when that request resolves. `ok === false` is a FAILURE, not an absence. */
export function settleBinding(id: string, ok: boolean): void {
  bindings.set(id, ok ? 'ok' : 'failed');
}

/**
 * Called once the game has finished registering. Without this, "0 bindings, 0 failures" reads as a
 * pass — and it is the single most common way a verifier reports success about a game that never
 * started loading anything at all. An empty set is only meaningful once someone has declared the
 * set closed.
 */
export function completeRegistration(): void {
  registrationComplete = true;
}

export function installDiagnostics(_app: SliceEndCardDemoApp): GameDiagnostics {
  const surface: GameDiagnostics = {
    get bootError() {
      return (globalThis as { __bootError?: string }).__bootError ?? null;
    },
    get buildStamp() {
      return typeof __BUILD_STAMP__ === 'string' ? __BUILD_STAMP__ : 'unstamped';
    },
    state: 'boot',
    level: 0,
    score: 0,
    get registrationComplete() {
      return registrationComplete;
    },
    get bindingsSettled() {
      if (!registrationComplete) return false;
      for (const v of bindings.values()) if (v === 'requested') return false;
      return true;
    },
    get bindings() {
      return Object.fromEntries(bindings) as Record<string, BindingState>;
    },
    get failedBindings() {
      return [...bindings].filter(([, v]) => v === 'failed').map(([k]) => k);
    },
    get runtimeErrors() {
      return runtimeErrors;
    },
    get lastRuntimeError() {
      return lastRuntimeError;
    },
  };

  // Installed before `initialize()` like the rest of the surface, so an async callback that throws
  // during boot still counts. The boot promise itself is caught by `main.ts` into `bootError`.
  window.addEventListener('error', (e) => recordRuntimeError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => recordRuntimeError(e.reason));

  // One standard name. Every game publishing its own (`__cc`, `__art`, `__gameError`) means a probe
  // has to guess, and a probe that guesses wrong reports "no game" about a running one.
  (globalThis as { __game?: GameDiagnostics }).__game = surface;
  return surface;
}
