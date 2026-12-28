// ongame:dev-panel
/**
 * Standard in-game DEV testing panel for web games: a small draggable DEV tab on the left edge
 * that opens a collapsible sheet of shortcuts — jump to any level or scene, win or lose the round,
 * adjust game speed, top up coins/boosters/lives, run game-specific actions, and reset tutorial or
 * save — so testers reach any state without playing through earlier levels.
 *
 * DOM, not Pixi/Three, on purpose: it sits above every canvas, needs no layout in design space,
 * and no game screen has to know it exists. Everything goes through {@link DevHooks}; it never
 * touches the game's own save directly.
 *
 * Enabled in dev and web preview builds; strip it completely from store builds by gating its
 * dynamic import behind `if (import.meta.env.MODE !== "store")`.
 */

/** Snapshot of game state shown in the panel. */
export interface DevPanelState {
  level: number;
  coins?: number;
  lives?: number;
  maxLives?: number;
  phase?: string;
  testMode?: boolean;
}

/** One button inside a custom section. Return a string to display it in the status line. */
export interface DevAction {
  label: string;
  onClick: () => string | void;
  pressed?: boolean;
  tone?: 'default' | 'go' | 'bad';
}

/** Game-specific collapsible section rendered inside the sheet. */
export interface DevSection {
  key: string;
  title: string;
  note?: string;
  rows: DevAction[][];
}

/** Hooks the game wires into the panel. Only `state()` is required; omitted hooks hide their controls. */
export interface DevHooks {
  state(): DevPanelState;
  /** Named chapters, worlds or packs and the level each opens at. */
  scenes?(): { name: string; level: number }[];
  /** Jump to a 1-based level/stage; return false (with nothing changed) when unavailable right now. */
  setLevel?(level: number): boolean;
  /** Win the active round through the game's real win path; return false if not in play. */
  winRound?(): boolean;
  /** Lose/fail the active round through the game's real fail path; return false if not in play. */
  loseRound?(): boolean;
  /** Toggle test / god mode (e.g. infinite energy, unlimited moves). */
  setTestMode?(on: boolean): void;
  /** Current game time scale (1 = normal). Provide together with `setSpeed` to show the speed slider. */
  speed?(): number;
  setSpeed?(speed: number): void;
  addCoins?(amount: number): void;
  addBoosters?(amount: number): void;
  setLives?(lives: number): void;
  resetTutorial?(): void;
  skipTutorial?(): void;
  /** Wipe this browser's game save and restart fresh. Guarded by a two-tap confirmation. */
  resetSave?(): void;
  /** Extra game-specific sections (obstacle tests, upgrades, chests, board tools, etc.). */
  sections?(): DevSection[];
  /** Optional custom status line at the bottom of the sheet. */
  status?(): string;
}

/** Optional configuration for labels, storage isolation and defaults. */
export interface DevPanelOptions {
  /** Prefix for localStorage keys (kept separate from the game's own save). Default: `"ongame"`. */
  storagePrefix?: string;
  /** Label for the level/stage counter. Default: `"Level"`. */
  levelLabel?: string;
  /** Fixed speed stops on the speed slider. Default: `[0.25, 0.5, 1, 2, 4, 5, 7]`. */
  speeds?: readonly number[];
  /** Coins added per tap of the coins button. Default: `1000`. */
  coinStep?: number;
  /** Boosters added per tap of the boosters button. Default: `5`. */
  boosterStep?: number;
  /** Confirmation window in ms for the two-tap Wipe Save button. Default: `3000`. */
  wipeConfirmMs?: number;
  /** Section keys open on first use. Default: `["level"]` so nothing scrolls off-screen on phones. */
  defaultOpen?: readonly string[];
  /** Close the sheet automatically after a successful Win or Lose tap. Default: `false`. */
  closeOnRoundAction?: boolean;
}

const DEFAULT_SPEEDS = [0.25, 0.5, 1, 2, 4, 5, 7] as const;
/** Pointer travel in CSS px before a press counts as a drag rather than a tap. */
const DRAG_SLOP = 6;
const STOP_EVENTS = [
  'pointerdown',
  'pointerup',
  'pointermove',
  'mousedown',
  'mouseup',
  'click',
  'touchstart',
  'touchend',
  'wheel',
  'keydown',
  'keyup',
] as const;
const PASSIVE_EVENTS = new Set<string>(['touchstart', 'touchend', 'wheel']);
const stopProp = (e: Event): void => {
  e.stopPropagation();
};

const CSS = `
.dev-toggle {
  position: absolute; z-index: 20; left: 0; top: calc(var(--safe-top, 0px) + 24%);
  padding: 6px 9px 5px 7px; border: 0; border-radius: 0 12px 12px 0;
  background: rgba(14, 22, 56, 0.76); color: #ffd84a; cursor: pointer;
  font: 800 13px/1 system-ui, -apple-system, sans-serif; letter-spacing: 0.08em;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  touch-action: none; user-select: none; -webkit-user-select: none;
}
.dev-toggle.dev-free { border-radius: 12px; }
.dev-toggle[aria-expanded="true"] { background: #ffd84a; color: #0e1638; }
.dev-sheet {
  position: absolute; z-index: 21; left: 12px; right: 12px; top: calc(var(--safe-top, 0px) + 24% + 36px);
  max-width: 400px; max-height: calc(76% - 48px - var(--safe-bottom, 0px));
  overflow-y: auto; touch-action: pan-y; box-sizing: border-box;
  padding: 14px 14px 16px; border-radius: 18px;
  background: rgba(14, 22, 56, 0.94); color: #fff; border: 2px solid rgba(255, 216, 74, 0.55);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
  font: 600 14px/1.3 system-ui, -apple-system, sans-serif;
  display: flex; flex-direction: column; gap: 12px;
}
.dev-sheet[hidden] { display: none; }
.dev-sheet h3 {
  margin: 0 0 6px; font: 800 12px/1 system-ui, -apple-system, sans-serif; letter-spacing: 0.1em;
  text-transform: uppercase; color: #ffd84a; cursor: pointer;
  user-select: none; -webkit-user-select: none;
}
.dev-sheet section.dev-shut h3 { margin: 0; color: #9fb1ff; }
.dev-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.dev-row + .dev-row { margin-top: 6px; }
.dev-sheet .dev-scenes button { flex-basis: 28%; }
.dev-sheet button, .dev-sheet input {
  flex: 1 1 0; min-width: 44px; padding: 8px 6px 6px; border: 0; border-radius: 10px;
  background: #2b4bb8; color: #fff; cursor: pointer;
  font: 800 13px/1 system-ui, -apple-system, sans-serif;
  box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.3);
}
.dev-sheet input {
  background: #fff; color: #0e1638; text-align: center; cursor: text; min-width: 60px;
}
.dev-sheet button[aria-pressed="true"] { background: #3fbf3a; }
.dev-sheet button.dev-go { background: #ff8a1f; }
.dev-sheet button.dev-bad { background: #d8344a; }
.dev-sheet button:active { transform: translateY(1px); box-shadow: none; }
.dev-note { color: #a9bfff; font-size: 12px; min-height: 1.3em; }
.dev-sheet input.dev-slider {
  flex: 1 1 auto; padding: 0; min-width: 0; background: transparent;
  box-shadow: none; accent-color: #ffd84a; cursor: pointer; height: 28px;
}
.dev-speed {
  min-width: 48px; text-align: right; font: 800 16px/1 system-ui, -apple-system, sans-serif;
  color: #ffd84a; font-variant-numeric: tabular-nums;
}
.dev-ticks {
  flex: 1 1 auto; display: flex; justify-content: space-between;
  margin-right: 54px; color: #a9bfff; font-size: 11px;
}
`;

function readJson<T>(key: string): T | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or blocked storage: keep working for this session.
  }
}

function defaultStatus(state: DevPanelState, levelLabel: string): string {
  const parts = [`${levelLabel} ${String(state.level)}`];
  if (typeof state.coins === 'number') parts.push(`${String(state.coins)} coins`);
  if (typeof state.lives === 'number') {
    parts.push(
      typeof state.maxLives === 'number'
        ? `${String(state.lives)}/${String(state.maxLives)} lives`
        : `${String(state.lives)} lives`,
    );
  }
  if (state.phase) parts.push(state.phase);
  return parts.join(' · ');
}

function toneClass(tone?: DevAction['tone']): string | undefined {
  if (tone === 'go') return 'dev-go';
  if (tone === 'bad') return 'dev-bad';
  return undefined;
}

/** Mounts the draggable DEV toggle and collapsible sheet into `host`; returns an unmount function. */
export function mountDevPanel(hooks: DevHooks, host: HTMLElement, options: DevPanelOptions = {}): () => void {
  if (new URLSearchParams(window.location.search).get('ongameplus') === '1') return () => {};
  const prefix = options.storagePrefix ?? 'ongame';
  const levelLabel = options.levelLabel ?? 'Level';
  const speeds = options.speeds && options.speeds.length > 0 ? options.speeds : DEFAULT_SPEEDS;
  const coinStep = options.coinStep ?? 1000;
  const boosterStep = options.boosterStep ?? 5;
  const wipeConfirmMs = options.wipeConfirmMs ?? 3000;
  const closeOnRound = options.closeOnRoundAction ?? false;
  const posKey = `${prefix}.dev.pos`;
  const sectionsKey = `${prefix}.dev.sections`;

  const style = document.createElement('style');
  style.setAttribute('data-ongame-dev-panel', 'style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'dev-toggle';
  toggle.textContent = 'DEV';
  toggle.setAttribute('lang', 'en');
  toggle.setAttribute('data-ongame-dev-panel', 'toggle');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', 'Toggle dev panel');

  const sheet = document.createElement('div');
  sheet.className = 'dev-sheet';
  sheet.setAttribute('lang', 'en');
  sheet.setAttribute('data-ongame-dev-panel', 'sheet');
  sheet.hidden = true;

  // Taps and keys on the panel belong to the panel: games often listen on window or canvas.
  for (const el of [toggle, sheet]) {
    for (const type of STOP_EVENTS) {
      el.addEventListener(type, stopProp, PASSIVE_EVENTS.has(type) ? { passive: true } : undefined);
    }
  }

  const savedOpen = readJson<unknown>(sectionsKey);
  const openSections = new Set<string>(
    Array.isArray(savedOpen)
      ? savedOpen.filter((k): k is string => typeof k === 'string')
      : (options.defaultOpen ?? ['level']),
  );

  let note = '';
  let wipeTimer: ReturnType<typeof setTimeout> | null = null;

  const clearWipeTimer = (): void => {
    if (wipeTimer !== null) {
      clearTimeout(wipeTimer);
      wipeTimer = null;
    }
  };

  const say = (ok: boolean, done: string, why = 'Unavailable in this screen'): void => {
    note = ok ? done : why;
  };

  const makeButton = (
    label: string,
    onClick: () => void,
    pressed?: boolean,
    cls?: string,
  ): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
    if (cls) b.className = cls;
    b.addEventListener('click', () => {
      onClick();
      if (!sheet.hidden) render();
    });
    return b;
  };

  const makeRow = (...children: HTMLElement[]): HTMLElement => {
    const r = document.createElement('div');
    r.className = 'dev-row';
    r.append(...children);
    return r;
  };

  const makeSection = (key: string, title: string, buildBody: () => HTMLElement[]): HTMLElement => {
    const s = document.createElement('section');
    s.setAttribute('data-dev-section', key);
    const isOpen = openSections.has(key);
    const h = document.createElement('h3');
    h.textContent = `${isOpen ? '▾' : '▸'} ${title}`;
    h.addEventListener('click', () => {
      if (openSections.has(key)) openSections.delete(key);
      else openSections.add(key);
      writeJson(sectionsKey, [...openSections]);
      render();
    });
    s.append(h);
    if (isOpen) s.append(...buildBody());
    else s.classList.add('dev-shut');
    return s;
  };

  const goTo = (level: number): void => {
    if (!hooks.setLevel) return;
    if (!Number.isFinite(level)) {
      note = `Enter a valid ${levelLabel.toLowerCase()} number`;
      return;
    }
    const n = Math.max(1, Math.floor(level));
    say(hooks.setLevel(n), `${levelLabel} ${String(n)} ready`);
  };

  function close(): void {
    sheet.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }

  const makeRoundButton = (
    label: string,
    run: () => boolean,
    done: string,
    cls: string,
  ): HTMLButtonElement =>
    makeButton(
      label,
      () => {
        const ok = run();
        say(ok, done, 'Available during play');
        if (ok && closeOnRound) close();
      },
      undefined,
      cls,
    );

  function render(): void {
    const s = hooks.state();
    const parts: HTMLElement[] = [];

    // Primary Level / Round section (open by default so core controls fit without scrolling).
    const scenes = hooks.scenes?.() ?? [];
    if (scenes.length > 0 || hooks.setLevel || hooks.winRound || hooks.loseRound || hooks.setTestMode) {
      parts.push(
        makeSection('level', `${levelLabel} — ${String(s.level)}`, () => {
          const levelRows: HTMLElement[] = [];
          if (scenes.length > 0) {
            const activeLevel = scenes.reduce(
              (best, sc) => (sc.level <= s.level && sc.level > best ? sc.level : best),
              0,
            );
            const scenesRow = makeRow(
              ...scenes.map((sc) => makeButton(sc.name, () => goTo(sc.level), sc.level === activeLevel)),
            );
            scenesRow.classList.add('dev-scenes');
            levelRows.push(scenesRow);
          }
          if (hooks.setLevel) {
            const input = document.createElement('input');
            input.type = 'number';
            input.min = '1';
            input.inputMode = 'numeric';
            input.value = String(s.level);
            input.setAttribute('aria-label', `${levelLabel} number`);
            input.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                goTo(Number(input.value));
                render();
              }
            });
            levelRows.push(
              makeRow(
                makeButton('−10', () => goTo(s.level - 10)),
                makeButton('−1', () => goTo(s.level - 1)),
                input,
                makeButton('Go', () => goTo(Number(input.value)), undefined, 'dev-go'),
                makeButton('+1', () => goTo(s.level + 1)),
                makeButton('+10', () => goTo(s.level + 10)),
              ),
            );
          }
          const roundBtns: HTMLElement[] = [];
          if (hooks.winRound) {
            roundBtns.push(makeRoundButton('Win', () => hooks.winRound!(), 'Round won', 'dev-go'));
          }
          if (hooks.loseRound) {
            roundBtns.push(makeRoundButton('Lose', () => hooks.loseRound!(), 'Round lost', 'dev-bad'));
          }
          if (hooks.setTestMode) {
            roundBtns.push(
              makeButton(
                'Test Mode',
                () => {
                  const next = !s.testMode;
                  hooks.setTestMode?.(next);
                  note = next ? 'Test mode ON' : 'Test mode OFF';
                },
                Boolean(s.testMode),
              ),
            );
          }
          if (roundBtns.length > 0) levelRows.push(makeRow(...roundBtns));
          return levelRows;
        }),
      );
    }

    // Optional Speed slider section.
    if (hooks.speed && hooks.setSpeed) {
      parts.push(
        makeSection('speed', 'Speed', () => {
          const cur = hooks.speed!();
          let near = 0;
          for (let i = 1; i < speeds.length; i++) {
            if (Math.abs(speeds[i]! - cur) < Math.abs(speeds[near]! - cur)) near = i;
          }
          const slider = document.createElement('input');
          slider.type = 'range';
          slider.className = 'dev-slider';
          slider.min = '0';
          slider.max = String(speeds.length - 1);
          slider.step = '1';
          slider.value = String(near);
          slider.setAttribute('aria-label', 'Game speed');
          const speedReadout = document.createElement('span');
          speedReadout.className = 'dev-speed';
          speedReadout.textContent = `x${String(speeds[near])}`;
          slider.addEventListener('input', () => {
            const val = speeds[Number(slider.value)] ?? 1;
            hooks.setSpeed?.(val);
            speedReadout.textContent = `x${String(val)}`;
          });
          const ticks = document.createElement('div');
          ticks.className = 'dev-ticks';
          for (const n of speeds) {
            const tick = document.createElement('span');
            tick.textContent = String(n);
            ticks.append(tick);
          }
          return [makeRow(slider, speedReadout), makeRow(ticks)];
        }),
      );
    }

    // Optional Resources section.
    if (hooks.addCoins || hooks.addBoosters || hooks.setLives) {
      parts.push(
        makeSection('resources', 'Resources', () => {
          const resourceRows: HTMLElement[] = [];
          const walletBtns: HTMLElement[] = [];
          if (hooks.addCoins) {
            walletBtns.push(
              makeButton(`+${String(coinStep)} Coins`, () => {
                hooks.addCoins?.(coinStep);
                note = `+${String(coinStep)} coins`;
              }),
            );
          }
          if (hooks.addBoosters) {
            walletBtns.push(
              makeButton(`+${String(boosterStep)} Boosters`, () => {
                hooks.addBoosters?.(boosterStep);
                note = `+${String(boosterStep)} boosters`;
              }),
            );
          }
          if (walletBtns.length > 0) resourceRows.push(makeRow(...walletBtns));
          if (hooks.setLives) {
            const maxLives = s.maxLives ?? 5;
            resourceRows.push(
              makeRow(
                makeButton(
                  'Full Lives',
                  () => {
                    hooks.setLives?.(maxLives);
                    note = `Lives set to ${String(maxLives)}`;
                  },
                  typeof s.lives === 'number' ? s.lives >= maxLives : undefined,
                ),
                makeButton(
                  '0 Lives',
                  () => {
                    hooks.setLives?.(0);
                    note = 'Lives set to 0';
                  },
                  typeof s.lives === 'number' ? s.lives === 0 : undefined,
                  'dev-bad',
                ),
              ),
            );
          }
          return resourceRows;
        }),
      );
    }

    // Game-specific custom sections.
    if (hooks.sections) {
      for (const sec of hooks.sections()) {
        parts.push(
          makeSection(sec.key, sec.title, () => {
            const body: HTMLElement[] = [];
            if (sec.note) {
              const line = document.createElement('div');
              line.className = 'dev-note';
              line.textContent = sec.note;
              body.push(line);
            }
            for (const actions of sec.rows) {
              body.push(
                makeRow(
                  ...actions.map((act) =>
                    makeButton(
                      act.label,
                      () => {
                        const msg = act.onClick();
                        if (typeof msg === 'string') note = msg;
                      },
                      act.pressed,
                      toneClass(act.tone),
                    ),
                  ),
                ),
              );
            }
            return body;
          }),
        );
      }
    }

    // Optional Reset section with two-tap confirmation on Wipe Save.
    if (hooks.resetTutorial || hooks.skipTutorial || hooks.resetSave) {
      parts.push(
        makeSection('reset', 'Reset', () => {
          const resetBtns: HTMLElement[] = [];
          if (hooks.resetTutorial) {
            resetBtns.push(
              makeButton('Reset Tutorial', () => {
                hooks.resetTutorial?.();
                note = 'Tutorial reset';
              }),
            );
          }
          if (hooks.skipTutorial) {
            resetBtns.push(
              makeButton('Skip Tutorial', () => {
                hooks.skipTutorial?.();
                note = 'Tutorial skipped';
              }),
            );
          }
          if (hooks.resetSave) {
            resetBtns.push(
              makeButton(
                wipeTimer !== null ? 'Confirm? Tap again' : 'Wipe Save',
                () => {
                  if (wipeTimer !== null) {
                    clearWipeTimer();
                    hooks.resetSave?.();
                    return;
                  }
                  note = 'Tap Wipe Save again to erase all progress';
                  wipeTimer = setTimeout(() => {
                    wipeTimer = null;
                    if (!sheet.hidden) render();
                  }, wipeConfirmMs);
                },
                undefined,
                'dev-bad',
              ),
            );
          }
          return [makeRow(...resetBtns)];
        }),
      );
    }

    const status = document.createElement('div');
    status.className = 'dev-note';
    status.textContent = note || hooks.status?.() || defaultStatus(s, levelLabel);
    parts.push(status);

    sheet.replaceChildren(...parts);
    note = '';
  }

  // Draggable DEV button with fractional position persistence and smart sheet placement.
  const pos = { x: 0, y: 0.24 };
  const savedPos = readJson<{ x?: unknown; y?: unknown }>(posKey);
  if (savedPos && typeof savedPos.x === 'number' && Number.isFinite(savedPos.x)
      && typeof savedPos.y === 'number' && Number.isFinite(savedPos.y)) {
    pos.x = savedPos.x;
    pos.y = savedPos.y;
  }

  type PlaceGeom = { hostW: number; hostH: number; toggleW: number; toggleH: number };

  const place = (fx: number, fy: number, geom?: PlaceGeom): void => {
    const hostW = geom ? geom.hostW : host.clientWidth;
    const hostH = geom ? geom.hostH : host.clientHeight;
    if (hostW <= 0 || hostH <= 0) return;
    const toggleW = geom ? geom.toggleW : toggle.offsetWidth;
    const toggleH = geom ? geom.toggleH : toggle.offsetHeight;
    const maxX = Math.max(0, hostW - toggleW);
    const maxY = Math.max(0, hostH - toggleH);
    const x = Math.max(0, Math.min(maxX, fx * hostW));
    const y = Math.max(0, Math.min(maxY, fy * hostH));
    toggle.style.left = `${String(Math.round(x))}px`;
    toggle.style.top = `${String(Math.round(y))}px`;
    toggle.classList.toggle('dev-free', x > 0);
    if (sheet.hidden) return;

    const top = y + toggleH + 8;
    const roomBelow = Math.max(0, hostH - top - 12);
    const roomAbove = Math.max(0, y - 16);
    if (roomBelow >= 260 || roomBelow >= roomAbove) {
      sheet.style.top = `${String(Math.round(top))}px`;
      sheet.style.bottom = 'auto';
      sheet.style.maxHeight = `${String(Math.round(roomBelow))}px`;
    } else {
      sheet.style.top = 'auto';
      sheet.style.bottom = `${String(Math.round(hostH - y + 8))}px`;
      sheet.style.maxHeight = `${String(Math.round(roomAbove))}px`;
    }
  };

  type DragState = PlaceGeom & {
    id: number;
    dx: number;
    dy: number;
    sx: number;
    sy: number;
    hostLeft: number;
    hostTop: number;
    moved: boolean;
  };
  let drag: DragState | null = null;
  let dragged = false;

  toggle.addEventListener('pointerdown', (e) => {
    const r = toggle.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    drag = {
      id: e.pointerId,
      dx: e.clientX - r.left,
      dy: e.clientY - r.top,
      sx: e.clientX,
      sy: e.clientY,
      hostLeft: h.left,
      hostTop: h.top,
      hostW: h.width,
      hostH: h.height,
      toggleW: toggle.offsetWidth,
      toggleH: toggle.offsetHeight,
      moved: false,
    };
    toggle.setPointerCapture?.(e.pointerId);
  });
  toggle.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < DRAG_SLOP) return;
    drag.moved = true;
    if (drag.hostW <= 0 || drag.hostH <= 0) return;
    pos.x = Math.max(0, Math.min(1, (e.clientX - drag.dx - drag.hostLeft) / drag.hostW));
    pos.y = Math.max(0, Math.min(1, (e.clientY - drag.dy - drag.hostTop) / drag.hostH));
    place(pos.x, pos.y, drag);
  });
  const endDrag = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id) return;
    dragged = drag.moved;
    drag = null;
    if (dragged) writeJson(posKey, pos);
  };
  toggle.addEventListener('pointerup', endDrag);
  toggle.addEventListener('pointercancel', endDrag);

  toggle.addEventListener('click', () => {
    if (dragged) {
      dragged = false;
      return;
    }
    if (sheet.hidden) {
      render();
      sheet.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      place(pos.x, pos.y);
    } else {
      close();
    }
  });

  const onResize = (): void => place(pos.x, pos.y);
  if (typeof window !== 'undefined') window.addEventListener('resize', onResize);

  host.append(toggle, sheet);
  place(pos.x, pos.y);

  return () => {
    clearWipeTimer();
    if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
    toggle.remove();
    sheet.remove();
    style.remove();
  };
}
