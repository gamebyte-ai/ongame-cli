/**
 * THE RUNTIME DRIVE SURFACE — `window.__game`.
 *
 * WHY IT IS IN THE SCAFFOLD. Of the twelve production games built before this existed, ten had
 * independently written their own `window.__game` with `hitAreas`/`snapshot` — the need is not in
 * doubt. Eleven of the twelve had no way to advance the simulation by a known number of frames.
 * That is the part that matters and the part nobody had. Wall-clock sampling in a headless
 * capture does not measure the game: re-measured, `requestAnimationFrame` itself runs at a normal
 * ~60 fps on a trivial page, while a real build's engine loop advanced 16 frames in 800 ms — about
 * a THIRD of the rate its own `dt` math assumes. So anything temporal — an easing curve, a hit-stop,
 * a coin's arc, a score count-up — cannot be checked by sampling in real time. Sampling produces
 * numbers, they are just not the game's numbers, and the gap is not a constant you can divide out. Time control is what
 * makes a temporal claim a measurement instead of an argument.
 *
 * THIS IS A VERIFICATION SURFACE, NOT A GAMEPLAY FEATURE.
 *   · Nothing in the game may branch on it, read it, or depend on it existing.
 *   · It owns no state that gameplay can see. It reads through the game's own providers and it
 *     drives the clock. That is all.
 *   · It adds no randomness and no real-time accumulation, so a fixed `dt` in gives a deterministic
 *     frame out — as deterministic as the game's own update already is, no more and no less.
 *
 * WHAT IS GENERIC AND WHAT IS NOT. `pause`/`resume`/`step` need no knowledge of any game, so the
 * scaffold provides them. `snapshot`, `hitAreas` and `reset` cannot be written without knowing what
 * the game's state and controls ARE, so the scaffold provides NONE of them — it only defines the
 * slots and attaches whatever the game passes. A game that passes nothing still gets working time
 * control. `layout` is the exception: a PixiJS HUD's text, controls and draw order can be read off
 * the stage without knowing the game, so `src/layoutProbe.ts` ships a default one and `main.ts`
 * passes it. A game may pass its own instead.
 */

/** A control's hit rectangle in VIEWPORT CSS PIXELS — the coordinates a real tap uses. */
export interface HitArea {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * One labelled box on screen, in VIEWPORT CSS PIXELS, for the play gate's `layout_fits` check (cli/src/play-gate.ts
 * `layoutFindings`). It plays the game as a phone at 360x640 and 390x844 and, after every step, fails a build where
 * text or a control leaves the screen's safe area, a text runs past the box it is laid on, a box or text drawn later
 * overlaps a text, or a phone control is under 44x44 px. Two games shipped exactly those faults (a pad over a loss
 * title; a chapter heading past its row and off the screen edge) with a clean result check.
 */
export interface LayoutBox {
  id: string;
  /** `text`: read by the player. `control`: touched by the player (its hit area). `box`: anything else drawn. */
  kind: 'text' | 'control' | 'box';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Draw order: higher is drawn later, on top. */
  z: number;
  /** For a text: the `id` of the box it is laid on and must stay inside (its row, plate or button). */
  inside?: string;
}

/**
 * The clock handle. Implemented by the app subclass, because the members a frame is made of
 * (`onStep`, `world`) are `protected` on `GamelabsApp` and are only legal to touch from inside it.
 */
export interface FrameDriver {
  /**
   * Advance EXACTLY ONE frame at a FIXED `dt`, doing the same work the engine's own rAF tick does,
   * in the same order. Any divergence here makes every stepped measurement a measurement of
   * something else, so it is worth keeping this next to the engine's loop when the engine changes.
   */
  advanceFrame(dtSeconds: number): void;
  /** Start the engine's rAF loop. */
  startLoop(): void;
  /** Stop the engine's rAF loop. */
  stopLoop(): void;
}

/** Everything game-specific. All optional; the scaffold ships no implementation of any of them. */
export interface GameProviders {
  /** Live gameplay state, read on every call. JSON-serialisable, so a driver can diff it. */
  snapshot?: () => unknown;
  /** Computed on read, never cached, in viewport CSS px. */
  hitAreas?: () => HitArea[];
  /** Return the game to a FIXED start state — the precondition for a determinism check. */
  reset?: () => void;
  /** Computed on read: every text, control and drawn box on screen now, in viewport CSS px. */
  layout?: () => LayoutBox[];
}

export interface DriveSurface {
  /** Stop the rAF loop. Idempotent. */
  pause(): void;
  /** Hand the clock back to the rAF loop. Idempotent. */
  resume(): void;
  readonly paused: boolean;
  /**
   * Advance `frames` frames of exactly `dtSeconds` each and return how many were advanced.
   *
   * Stepping TAKES CONTROL OF THE CLOCK: if the loop is running this pauses it first and leaves it
   * paused, so stepped frames are never interleaved with real ones. Call `resume()` to give the
   * clock back. This is deliberate — a mixed sequence looks like a valid measurement and is not.
   */
  step(dtSeconds?: number, frames?: number): number;
  /** Frames advanced by `step` since load. Lets a driver assert that N frames means N. */
  readonly frames: number;
  /** Seconds of simulated time advanced by `step` since load. */
  readonly elapsed: number;
  /**
   * False until the app says initialization finished. A boot that hangs then reads as
   * `ready === false` instead of as a missing global, which is indistinguishable from a script
   * that never ran — an earlier game paid for this distinction the hard way.
   */
  readonly ready: boolean;
  /** Present only if the game supplied it. */
  snapshot?: () => unknown;
  hitAreas?: () => HitArea[];
  reset?: () => void;
  layout?: () => LayoutBox[];
}

declare global {
  interface Window {
    __game?: Record<string, unknown>;
  }
}

/**
 * Installs the surface on `window.__game`, MERGING into whatever is already there rather than
 * replacing it. Ten games already publish their own members under this name; a retrofit must not
 * take any of them away, so existing keys win over the ones defined here.
 */
/** What `installTestHook` hands back to the app: the surface plus the one control only it may call. */
export interface DriveSurfaceHandle extends DriveSurface {
  /**
   * Called by the app once `initialize()` has resolved. Flips `ready` AND starts the loop — the
   * surface owns loop start on purpose, so that a `pause()` issued during boot is honoured instead
   * of being overwritten by an unconditional `mainLoop()` a moment later. Replaces the app's own
   * `mainLoop()` call.
   */
  markReady(): void;
}

export function installTestHook(driver: FrameDriver, providers: GameProviders = {}): DriveSurfaceHandle {
  let paused = false;
  let ready = false;
  let frames = 0;
  let elapsed = 0;

  const surface: DriveSurfaceHandle = {
    get ready(): boolean {
      return ready;
    },
    markReady(): void {
      ready = true;
      if (!paused) driver.startLoop();
    },
    pause(): void {
      if (paused) return;
      driver.stopLoop();
      paused = true;
    },
    resume(): void {
      if (!paused) return;
      paused = false;
      // Only hand the clock back if the app is actually up. The surface is published BEFORE
      // `initialize()` resolves, so a verifier that pauses and resumes during boot would otherwise
      // start the loop against a half-initialized app — and `markReady()` is supposed to own loop
      // start. Clearing `paused` here is enough: `markReady()` starts the loop when it arrives.
      if (ready) driver.startLoop();
    },
    get paused(): boolean {
      return paused;
    },
    step(dtSeconds = 1 / 60, count = 1): number {
      if (!paused) surface.pause();
      const n = Math.max(0, Math.floor(count));
      for (let i = 0; i < n; i++) {
        driver.advanceFrame(dtSeconds);
        frames++;
        elapsed += dtSeconds;
      }
      return n;
    },
    get frames(): number {
      return frames;
    },
    get elapsed(): number {
      return elapsed;
    },
  };

  if (providers.snapshot) surface.snapshot = providers.snapshot;
  if (providers.hitAreas) surface.hitAreas = providers.hitAreas;
  if (providers.reset) surface.reset = providers.reset;
  if (providers.layout) surface.layout = providers.layout;

  // GROW THE EXISTING OBJECT IN PLACE rather than replacing the global. Games publish `__game` in
  // shapes we do not control: `window.__game = {...}`, or
  // `Object.defineProperty(window, '__game', { value })` — where BOTH `writable` and `configurable`
  // default to false. Against that shape an assignment throws (strict mode) and a redefine throws
  // too, and because the surface is installed during boot either one kills the game outright. So we
  // touch the global only when there is nothing there yet; when a surface already exists we add the
  // missing members to THAT object, which also keeps its identity for anything already holding it.
  const existing = window.__game;
  const target: Record<string, unknown> =
    existing !== null && typeof existing === 'object' ? (existing as Record<string, unknown>) : {};

  for (const key of Object.keys(surface) as Array<keyof DriveSurfaceHandle>) {
    if (key === 'markReady') continue; // the app's control, not an observation — never published
    if (key in target) continue; // never clobber a game's own member
    try {
      Object.defineProperty(target, key, {
        get: () => surface[key],
        enumerable: true,
        configurable: true,
      });
    } catch {
      // A frozen/sealed surface. Degrade to no time control rather than taking the boot down with
      // us: the game is the product, this is an instrument.
      break;
    }
  }

  if (target !== existing) {
    try {
      Object.defineProperty(window, '__game', {
        value: target,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    } catch {
      // Nothing was there when we looked, yet the define failed. Never fatal.
    }
  }
  return surface;
}
