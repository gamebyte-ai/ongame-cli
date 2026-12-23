// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** The kit's popup and Settings, measured from Cube Land's popups.
 *
 * - One popup card: a royal body with a darker header band, the title in the band (arched on Settings),
 *   the close button on the top-right corner (half of it hangs over the frame, unclipped), over a navy scrim at 98%.
 * - Opening fades the whole popup in while the card slides up; taps are blocked until it settles.
 *   Cube Land keeps the tween in code, so its 0.25 s OutQuad here is inferred.
 * - Settings: generous 70 px full-row tap targets with 96x48 ON/OFF pill switches (112x56 hitArea) for
 *   Music, Sound, and Vibration (when the game has it). Each switch is saved independently; the knob slides
 *   in 0.15 s with an ease-out (measured). Supports lobby mode (optional Support/Privacy) and in-game mode
 *   (glossy Continue + Quit buttons, or Continue + Retry while the lobby is closed), plus `createStudioSettingsModule` for plug-and-play sound & save wiring.
 * Call update(dt) every frame while a popup is on screen, and resize on every layout change.
 */
import * as PIXI from 'pixi.js';
import {
  STUDIO_COPY, StudioButton, easeOutCubic, easeOutQuad, fit, fitText,
  paintStudioPopupFrame, resolveStudioTheme, studioCloseButton, studioStarNode, studioText,
  type StudioCloseStyle, type StudioThemeId,
} from './studioKitTheme.js';

const OPEN_SECONDS = 0.25, CLOSE_SECONDS = 0.18, SLIDE_PX = 60; // inferred: Cube Land keeps the tween in code
const CLOSE_STYLE: Record<StudioCloseStyle, { radius: number; insetX: number; insetY: number }> = {
  standard: { radius: 22, insetX: 11, insetY: 8 },
  subtle: { radius: 16, insetX: 24, insetY: 24 },
};
const RATE_STAR_DELAY = 0.16; // starts as the popup settles into view
const RATE_STAR_STEP = 0.12;  // 'tik tik tik' sequential cadence from star 1 to star 5
const RATE_STAR_POP = 0.24;   // per-star fill, pop overshoot, and sparkle glint duration

export interface StudioPopupOptions {
  /** Height of the game's content area under the header, in px. */
  contentHeight: number;
  /** Card width cap in px (default 352). */
  maxWidth?: number;
  /** False hides the corner close button (for a popup the player must answer). */
  closable?: boolean;
  /** 'standard' (default) uses the overhanging raspberry close disc; 'subtle' uses a low-contrast top-right ×
   *  for conversion popups (Rate Us, rewarded offers, refills) so the primary CTA remains the sole focal action. */
  closeStyle?: StudioCloseStyle;
  /** True arches the title glyphs gently across the header band (Cube Land SETTINGS ribbon). */
  curvedTitle?: boolean;
  /** Optional starter theme override ('royal-blue-gold' | 'bead-bay'); defaults to active studio theme. */
  theme?: StudioThemeId;
}

/** Builds an arched single-line header title centred on (0, 0) using studioText per glyph. */
function buildCurvedTitle(title: string, size: number, theme?: StudioThemeId): PIXI.Container {
  const wrap = new PIXI.Container();
  const chars = [...title];
  if (chars.length <= 1) {
    wrap.addChild(studioText(title, size, undefined, theme));
    return wrap;
  }
  const glyphs = chars.map((ch) => studioText(ch, size, undefined, theme));
  const spacing = Math.round(size * 0.16);
  const widths = glyphs.map((g, i) => (chars[i] === ' ' ? size * 0.32 : Math.max(size * 0.42, g.width)));
  const totalW = widths.reduce((a, b) => a + b, 0) + spacing * (glyphs.length - 1);
  const arcDepth = Math.min(10, Math.max(4, size * 0.22));
  const maxAngle = 0.14;
  let cursor = -totalW / 2;
  glyphs.forEach((g, i) => {
    const cx = cursor + widths[i] / 2;
    const norm = totalW > 0 ? cx / (totalW / 2) : 0; // -1 .. +1
    g.position.set(cx, arcDepth * norm * norm - arcDepth * 0.35);
    g.rotation = norm * maxAngle;
    wrap.addChild(g);
    cursor += widths[i] + spacing;
  });
  return wrap;
}

/** A kit popup. Add the game's content to `content`: its (0, 0) is the top centre of the content area, and the
 *  area is `contentWidth` wide. `open()` shows it; the close button and `close()` hide it and call `onClose`. */
export class StudioPopup extends PIXI.Container {
  public onClose: () => void = () => {};
  public readonly content = new PIXI.Container();
  protected readonly panel = new PIXI.Container();
  private readonly scrim = new PIXI.Graphics();
  private readonly frame = new PIXI.Graphics();
  private readonly titleNode: PIXI.Container;
  private readonly closeButton?: PIXI.Graphics;
  private phase: 'opening' | 'open' | 'closing' | 'closed' = 'closed';
  private t = 0;
  private panelY = 0;
  private cardW = 300;
  private contentH: number;
  private lastW = 0;
  private lastH = 0;

  protected readonly themeId?: StudioThemeId;
  private readonly opts: StudioPopupOptions;

  public constructor(title: string, opts: StudioPopupOptions) {
    super();
    this.opts = opts;
    this.themeId = opts.theme;
    this.contentH = opts.contentHeight;
    this.label = `studio-popup-${title}`;
    this.titleNode = opts.curvedTitle ? buildCurvedTitle(title, 34, opts.theme) : studioText(title, 34, undefined, opts.theme);
    this.scrim.eventMode = 'static'; // swallows taps on the screen behind
    this.panel.addChild(this.frame, this.titleNode, this.content);
    if (opts.closable !== false) {
      const style: StudioCloseStyle = opts.closeStyle ?? 'standard';
      this.closeButton = studioCloseButton(CLOSE_STYLE[style].radius, () => this.close(), opts.theme, style);
      this.panel.addChild(this.closeButton);
    }
    this.addChild(this.scrim, this.panel);
    this.visible = false;
  }

  public get isOpen(): boolean { return this.phase === 'opening' || this.phase === 'open'; }
  public get contentWidth(): number { return this.cardW - 36; }

  protected setContentHeight(height: number): void {
    this.contentH = height;
    if (this.lastW > 0 && this.lastH > 0) this.resize(this.lastW, this.lastH);
  }

  public open(): void {
    if (this.isOpen) return;
    this.phase = 'opening';
    this.t = 0;
    this.visible = true;
    this.panel.eventMode = 'none';
    this.update(0);
  }

  /** Closes with the fade out, then calls onClose. The Android back key should call this too. */
  public close(): void {
    if (!this.isOpen) return;
    this.phase = 'closing';
    this.t = 0;
    this.panel.eventMode = 'none';
  }

  public update(dt: number): void {
    if (this.phase === 'opening') {
      this.t = Math.min(1, this.t + dt / OPEN_SECONDS);
      const k = easeOutQuad(this.t);
      this.alpha = k;
      this.panel.y = this.panelY + SLIDE_PX * (1 - k);
      if (this.t === 1) { this.phase = 'open'; this.panel.eventMode = 'passive'; }
    } else if (this.phase === 'closing') {
      this.t = Math.min(1, this.t + dt / CLOSE_SECONDS);
      this.alpha = 1 - this.t;
      if (this.t === 1) {
        this.phase = 'closed';
        this.visible = false;
        this.onClose();
      }
    }
  }

  public resize(width: number, height: number): void {
    this.lastW = width;
    this.lastH = height;
    const spec = resolveStudioTheme(this.themeId);
    const w = this.cardW = Math.min(this.opts.maxWidth ?? 352, width - 32);
    const headerH = Math.round(w * 0.25), pad = Math.round(w * 0.07);
    const h = headerH + pad + this.contentH + pad;
    const x = (width - w) / 2, y = Math.max(24, (height - h) / 2);
    this.scrim.clear().rect(0, 0, width, height).fill(spec.scrim.popup);
    paintStudioPopupFrame(this.frame, x, 0, w, h, headerH, spec.id);
    this.frame.hitArea = new PIXI.Rectangle(x, 0, w, h);
    this.titleNode.position.set(width / 2, headerH / 2 + 2);
    fitText(this.titleNode, w - 124);
    this.content.position.set(width / 2, headerH + pad);
    const cs = CLOSE_STYLE[this.opts.closeStyle ?? 'standard'];
    this.closeButton?.position.set(x + w - cs.insetX, cs.insetY);
    this.panelY = y;
    if (this.phase !== 'opening') this.panel.y = y;
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onClose = () => {};
    super.destroy(options ?? { children: true });
  }
}

/** The knob's slide time in seconds (measured). */
const KNOB_SECONDS = 0.15;

/** A Cube Land pill switch (96x48 visual, 112x56 hitArea): green track with "ON" when on,
 *  navy with "OFF" when off; the knob slides in 0.15 s with ease-out. */
export class StudioToggle extends PIXI.Container {
  public onChange: (on: boolean) => void = () => {};
  private readonly track = new PIXI.Graphics();
  private readonly knob = new PIXI.Graphics();
  private readonly onText: PIXI.Text;
  private readonly offText: PIXI.Text;
  private readonly themeId?: StudioThemeId;
  private checked: boolean;
  private pos: number;
  public static readonly W = 96;
  public static readonly H = 48;

  public constructor(checked: boolean, theme?: StudioThemeId) {
    super();
    this.checked = checked;
    this.themeId = theme;
    const spec = resolveStudioTheme(theme);
    this.onText = studioText(STUDIO_COPY.on, 16, undefined, spec.id);
    this.offText = studioText(STUDIO_COPY.off, 16, undefined, spec.id);
    const { W, H } = StudioToggle;
    this.pos = checked ? 1 : 0;
    const knobR = H / 2 - 4;
    this.knob
      .circle(0, 2, knobR).fill({ color: spec.palette.outline, alpha: 0.35 })
      .circle(0, 0, knobR).fill(0xfffaf0).stroke({ width: 2.5, color: spec.palette.outline })
      .circle(0, -4, knobR * 0.42).fill({ color: 0xffffff, alpha: 0.75 });
    this.onText.x = -W / 4 + 4;
    this.offText.x = W / 4 - 4;
    this.addChild(this.track, this.onText, this.offText, this.knob);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.hitArea = new PIXI.Rectangle(-W / 2 - 8, -H / 2 - 4, W + 16, H + 8);
    this.on('pointertap', (e: PIXI.FederatedPointerEvent) => {
      e.stopPropagation();
      this.set(!this.checked, true);
    });
    this.paint();
  }

  public get value(): boolean { return this.checked; }

  public set(on: boolean, fromTap = false): void {
    if (on === this.checked) return;
    this.checked = on;
    this.paint();
    if (fromTap) this.onChange(on);
  }

  public update(dt: number): void {
    const goal = this.checked ? 1 : 0;
    if (this.pos === goal) return;
    this.pos = goal > this.pos ? Math.min(goal, this.pos + dt / KNOB_SECONDS) : Math.max(goal, this.pos - dt / KNOB_SECONDS);
    this.placeKnob();
  }

  private paint(): void {
    const { W, H } = StudioToggle;
    const p = resolveStudioTheme(this.themeId).palette;
    this.track.clear()
      .roundRect(-W / 2, -H / 2, W, H, H / 2).fill(this.checked ? p.green : p.navy)
      .stroke({ width: 3, color: this.checked ? p.greenDeep : p.outline })
      .roundRect(-W / 2 + 6, -H / 2 + 4, W - 12, H * 0.34, H * 0.2).fill({ color: 0xffffff, alpha: this.checked ? 0.22 : 0.1 });
    this.onText.visible = this.checked;
    this.offText.visible = !this.checked;
    this.placeKnob();
  }

  private placeKnob(): void {
    const reach = StudioToggle.W / 2 - StudioToggle.H / 2 + 2;
    const k = this.checked ? easeOutCubic(this.pos) : 1 - easeOutCubic(1 - this.pos);
    this.knob.x = -reach + 2 * reach * k;
  }
}

export type StudioSettingKey = 'music' | 'sound' | 'vibration';
/** 'ingame-no-lobby' is a level played before the lobby opens: Retry replaces Quit, so nothing leads to Home. */
export type StudioSettingsMode = 'lobby' | 'ingame' | 'ingame-no-lobby';

export interface StudioSettingsValues {
  music: boolean;
  sound: boolean;
  /** Leave out on a game or platform with no vibration: the row is not shown. */
  vibration?: boolean;
}

export interface StudioSettingsOptions {
  /** 'lobby' (default) omits Quit and shows optional Support/Privacy; 'ingame' shows Continue + Quit;
   *  'ingame-no-lobby' shows Continue + Retry with Support/Privacy below (there is no lobby to reach them from). */
  mode?: StudioSettingsMode;
  /** Optional version footer string (e.g. 'v1.0.0'). */
  version?: string;
  /** Arched curved SETTINGS header text (default true). */
  curvedHeader?: boolean;
  /** Show built-in crisp vector icons when a game icon is not supplied (default true). */
  showDefaultIcons?: boolean;
  /** Show a Support button in 'lobby' and 'ingame-no-lobby' modes (auto-shown if onSupport is provided). */
  showSupport?: boolean;
  /** Show a Privacy button in 'lobby' and 'ingame-no-lobby' modes (auto-shown if onPrivacy is provided). */
  showPrivacy?: boolean;
  /** Optional starter theme override ('royal-blue-gold' | 'bead-bay'); defaults to active studio theme. */
  theme?: StudioThemeId;
  onContinue?: () => void;
  onQuit?: () => void;
  /** 'ingame-no-lobby': restart the level at once, with no confirmation and no life spent. */
  onRetry?: () => void;
  onSupport?: () => void;
  onPrivacy?: () => void;
}

const ROW_H = 70;
const ACTIONS_H = 66;
const FOOTER_H = 26;

function drawDefaultSettingIcon(key: StudioSettingKey, theme?: StudioThemeId): PIXI.Graphics {
  const g = new PIXI.Graphics();
  const spec = resolveStudioTheme(theme);
  const p = spec.palette;
  const accent = spec.popup.iconAccent;
  const stroke = { width: 2.5, color: p.outline, join: 'round' as const, cap: 'round' as const };
  if (key === 'music') {
    g.circle(-7, 8, 5.5).fill(p.gold).stroke(stroke)
      .circle(7, 5, 5.5).fill(p.gold).stroke(stroke)
      .moveTo(-2, 7).lineTo(-2, -10).lineTo(12, -13).lineTo(12, 4).stroke({ width: 3.5, color: p.gold, join: 'round', cap: 'round' });
  } else if (key === 'sound') {
    g.poly([-12, -5, -5, -5, 3, -12, 3, 12, -5, 5, -12, 5]).fill(p.gold).stroke(stroke)
      .arc(4, 0, 7, -0.75, 0.75).stroke({ width: 2.5, color: accent, cap: 'round' })
      .arc(4, 0, 12, -0.75, 0.75).stroke({ width: 2.5, color: accent, cap: 'round' });
  } else {
    g.roundRect(-7, -12, 14, 24, 3).fill(p.gold).stroke(stroke)
      .roundRect(-4.5, -8, 9, 14, 1.5).fill(p.navy)
      .moveTo(-12, -7).lineTo(-14, 0).lineTo(-12, 7).stroke({ width: 2.5, color: accent, cap: 'round', join: 'round' })
      .moveTo(12, -7).lineTo(14, 0).lineTo(12, 7).stroke({ width: 2.5, color: accent, cap: 'round', join: 'round' });
  }
  return g;
}

/** Cube Land Settings modal: generous 70 px full-row tap targets, 96x48 ON/OFF pill switches,
 *  curved SETTINGS header, built-in icon fallbacks, and Continue/Quit or Continue/Retry in a level.
 *  `onChange(key, on)` fires per switch; music off never mutes sound. */
export class StudioSettings extends StudioPopup {
  public onChange: (key: StudioSettingKey, on: boolean) => void = () => {};
  public onContinue: () => void;
  public onQuit: () => void;
  public onRetry: () => void;
  public onSupport: () => void;
  public onPrivacy: () => void;

  private readonly rows: {
    key: StudioSettingKey;
    hit: PIXI.Container;
    caption: PIXI.Text;
    toggle: StudioToggle;
    icon?: PIXI.Container;
  }[] = [];
  private readonly lines = new PIXI.Graphics();
  private readonly ingameActions = new PIXI.Container();
  private readonly continueBtn: StudioButton;
  private readonly quitBtn: StudioButton;
  private readonly retryBtn: StudioButton;
  private readonly lobbyActions = new PIXI.Container();
  private readonly supportBtn?: StudioButton;
  private readonly privacyBtn?: StudioButton;
  private readonly footer?: PIXI.Text;
  private mode: StudioSettingsMode;

  public constructor(
    values: StudioSettingsValues,
    icons: Partial<Record<StudioSettingKey, PIXI.Container>> = {},
    versionOrOptions?: string | StudioSettingsOptions,
  ) {
    const opts: StudioSettingsOptions = typeof versionOrOptions === 'string'
      ? { version: versionOrOptions }
      : (versionOrOptions ?? {});
    const keys: StudioSettingKey[] = values.vibration === undefined ? ['music', 'sound'] : ['music', 'sound', 'vibration'];
    const mode: StudioSettingsMode = opts.mode ?? 'lobby';
    const hasSupport = Boolean(opts.showSupport || opts.onSupport);
    const hasPrivacy = Boolean(opts.showPrivacy || opts.onPrivacy);

    super(STUDIO_COPY.settings, {
      contentHeight: 0, // set by layoutForMode() once the rows and buttons exist
      curvedTitle: opts.curvedHeader !== false,
      theme: opts.theme,
    });
    const spec = resolveStudioTheme(opts.theme);
    this.mode = mode;
    this.onContinue = opts.onContinue ?? (() => this.close());
    this.onQuit = opts.onQuit ?? (() => {});
    this.onRetry = opts.onRetry ?? (() => {});
    this.onSupport = opts.onSupport ?? (() => {});
    this.onPrivacy = opts.onPrivacy ?? (() => {});

    this.content.addChild(this.lines);
    const showDefaultIcons = opts.showDefaultIcons !== false;
    for (const key of keys) {
      const hit = new PIXI.Container();
      hit.label = `setting-row-${key}`;
      hit.eventMode = 'static';
      hit.cursor = 'pointer';
      const toggle = new StudioToggle(values[key] ?? false, opts.theme);
      toggle.onChange = (on) => this.onChange(key, on);
      hit.on('pointertap', () => toggle.set(!toggle.value, true));
      const caption = studioText(STUDIO_COPY[key], 24, undefined, opts.theme);
      caption.anchor.set(0, 0.5);
      const icon = icons[key] ?? (showDefaultIcons ? drawDefaultSettingIcon(key, opts.theme) : undefined);
      if (icon) hit.addChild(icon);
      hit.addChild(caption, toggle);
      this.content.addChild(hit);
      this.rows.push({ key, hit, caption, toggle, icon });
    }

    this.continueBtn = new StudioButton(STUDIO_COPY.continue, 'green', { width: 146, height: 52 }, undefined, { breathe: true, theme: opts.theme });
    this.continueBtn.onPress = () => this.onContinue();
    this.quitBtn = new StudioButton(STUDIO_COPY.quit, 'red', { width: 120, height: 52 }, undefined, { theme: opts.theme });
    this.quitBtn.onPress = () => this.onQuit();
    this.retryBtn = new StudioButton(STUDIO_COPY.retry, 'red', { width: 120, height: 52 }, undefined, { theme: opts.theme });
    this.retryBtn.onPress = () => this.onRetry();
    this.ingameActions.addChild(this.continueBtn, this.quitBtn, this.retryBtn);
    this.content.addChild(this.ingameActions);

    if (hasSupport) {
      this.supportBtn = new StudioButton(STUDIO_COPY.support, 'blue', { width: 132, height: 46 }, undefined, { theme: opts.theme });
      this.supportBtn.onPress = () => this.onSupport();
      this.lobbyActions.addChild(this.supportBtn);
    }
    if (hasPrivacy) {
      this.privacyBtn = new StudioButton(STUDIO_COPY.privacy, 'blue', { width: 132, height: 46 }, undefined, { theme: opts.theme });
      this.privacyBtn.onPress = () => this.onPrivacy();
      this.lobbyActions.addChild(this.privacyBtn);
    }
    this.content.addChild(this.lobbyActions);

    if (opts.version) {
      this.footer = studioText(opts.version, 14, spec.popup.footerText, opts.theme);
      this.content.addChild(this.footer);
    }
    this.layoutForMode();
  }

  /** Switches between 'lobby' (no Quit), 'ingame' (Continue + Quit) and 'ingame-no-lobby' (Continue + Retry). */
  public setMode(mode: StudioSettingsMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.layoutForMode();
  }

  /** Sets a switch without firing onChange, e.g. after loading saved settings. */
  public setValue(key: StudioSettingKey, on: boolean): void { this.rows.find((r) => r.key === key)?.toggle.set(on); }

  /** Shows the mode's buttons, then sizes the panel to the rows that are visible. */
  private layoutForMode(): void {
    const isIngame = this.mode !== 'lobby';
    this.ingameActions.visible = isIngame;
    this.continueBtn.setBreathe(isIngame);
    this.quitBtn.visible = this.mode === 'ingame';
    this.retryBtn.visible = this.mode === 'ingame-no-lobby';
    this.lobbyActions.visible = this.mode !== 'ingame' && Boolean(this.supportBtn || this.privacyBtn);
    this.setContentHeight(this.rows.length * ROW_H + this.actionRows * ACTIONS_H + (this.footer ? FOOTER_H : 0));
  }

  private get actionRows(): number { return Number(this.ingameActions.visible) + Number(this.lobbyActions.visible); }

  public override update(dt: number): void {
    super.update(dt);
    for (const row of this.rows) row.toggle.update(dt);
  }

  public override resize(width: number, height: number): void {
    super.resize(width, height);
    const cw = this.contentWidth;
    const half = cw / 2;
    this.lines.clear();
    this.rows.forEach((row, i) => {
      const y = i * ROW_H + ROW_H / 2;
      row.hit.position.set(0, y);
      row.hit.hitArea = new PIXI.Rectangle(-half, -ROW_H / 2, cw, ROW_H);
      let x = -half + 6;
      if (row.icon) {
        fit(row.icon, 32, 32);
        row.icon.position.set(x + 16, 0);
        x += 44;
      }
      row.caption.position.set(x, 0);
      row.toggle.position.set(half - StudioToggle.W / 2 - 4, 0);
      const maxLabelW = Math.max(60, (row.toggle.x - StudioToggle.W / 2 - 12) - x);
      fitText(row.caption, maxLabelW);
      if (i < this.rows.length - 1) this.lines.moveTo(-half, (i + 1) * ROW_H).lineTo(half, (i + 1) * ROW_H);
    });
    const spec = resolveStudioTheme(this.themeId);
    this.lines.stroke({ width: 2, color: spec.popup.rowDivider, alpha: spec.popup.rowDividerAlpha });

    const rowsBottom = this.rows.length * ROW_H;
    const gap = 12;
    const innerW = Math.max(120, cw - 16);
    const btnW = Math.max(76, Math.floor((innerW - gap) / 2));
    this.continueBtn.setWidth(btnW);
    for (const b of [this.quitBtn, this.retryBtn]) {
      b.setWidth(btnW);
      b.position.set((btnW + gap) / 2, 0);
    }
    this.continueBtn.position.set(-(btnW + gap) / 2, 0);
    this.ingameActions.position.set(0, rowsBottom + ACTIONS_H / 2 + 4);

    const lobbyButtons = [this.supportBtn, this.privacyBtn].filter((b): b is StudioButton => Boolean(b));
    if (lobbyButtons.length === 1) {
      lobbyButtons[0].setWidth(Math.min(200, innerW));
      lobbyButtons[0].position.set(0, 0);
    } else if (lobbyButtons.length === 2) {
      lobbyButtons[0].setWidth(btnW);
      lobbyButtons[1].setWidth(btnW);
      lobbyButtons[0].position.set(-(btnW + gap) / 2, 0);
      lobbyButtons[1].position.set((btnW + gap) / 2, 0);
    }
    this.lobbyActions.position.set(0, rowsBottom + (this.ingameActions.visible ? ACTIONS_H : 0) + ACTIONS_H / 2 + 4);

    this.footer?.position.set(0, rowsBottom + this.actionRows * ACTIONS_H + FOOTER_H / 2 + 4);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onChange = () => {};
    super.destroy(options);
  }
}

export interface StudioSettingsStore {
  load(): Partial<StudioSettingsValues> | null;
  save(values: StudioSettingsValues): void;
}

export interface StudioSettingsAudioPort {
  setMusicEnabled(on: boolean): void;
  setSoundEnabled(on: boolean): void;
  playClick?(): void;
}

export interface StudioSettingsSoundsConfig {
  musicUrl?: string;
  clickUrl?: string;
  sfxUrls?: Record<string, string>;
  musicVolume?: number;
  sfxVolume?: number;
}

export interface StudioSettingsHapticsPort {
  setEnabled(on: boolean): void;
  tap?(): void;
}

export interface StudioSettingsModuleOptions extends StudioSettingsOptions {
  /** Built-in sound URLs for zero-boilerplate audio wiring (independent music + SFX channels). */
  sounds?: StudioSettingsSoundsConfig;
  /** Custom audio service adapter (alternative to `sounds`). */
  audio?: StudioSettingsAudioPort;
  /** Optional haptics adapter. */
  haptics?: StudioSettingsHapticsPort;
  /** Custom persistence store (defaults to safe localStorage). */
  store?: StudioSettingsStore;
  /** LocalStorage key when using the default store (default 'ongame.settings.v1'). */
  storageKey?: string;
  /** Include the Vibration row (default true). Set false on platforms without haptics. */
  vibration?: boolean;
  /** Custom game-owned row icons (falls back to built-in vector icons). */
  icons?: Partial<Record<StudioSettingKey, PIXI.Container>>;
  /** Called whenever a toggle changes after persistence & audio sync. */
  onChange?: (key: StudioSettingKey, on: boolean, values: StudioSettingsValues) => void;
  onClose?: () => void;
}

export interface StudioSettingsModule {
  readonly view: StudioSettings;
  getValues(): StudioSettingsValues;
  setValue(key: StudioSettingKey, on: boolean): void;
  setMode(mode: StudioSettingsMode): void;
  open(mode?: StudioSettingsMode): void;
  close(): void;
  update(dt: number): void;
  resize(width: number, height: number): void;
  playSfx(name: string): void;
  startMusic(): void;
  stopMusic(): void;
  destroy(): void;
}

/** Safe localStorage store: swallows SecurityError/QuotaExceededError and corrupt JSON without crashing. */
export function localStorageStudioSettingsStore(storageKey = 'ongame.settings.v1'): StudioSettingsStore {
  return {
    load() {
      try {
        const raw = globalThis.localStorage?.getItem(storageKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object') return null;
        const obj = parsed as Record<string, unknown>;
        return {
          music: typeof obj.music === 'boolean' ? obj.music : undefined,
          sound: typeof obj.sound === 'boolean' ? obj.sound : undefined,
          vibration: typeof obj.vibration === 'boolean' ? obj.vibration : undefined,
        };
      } catch {
        return null;
      }
    },
    save(values: StudioSettingsValues) {
      try {
        globalThis.localStorage?.setItem(storageKey, JSON.stringify(values));
      } catch {
        // Ignore storage errors in private browsing or restricted iframes.
      }
    },
  };
}

function createUrlAudioDriver(cfg: StudioSettingsSoundsConfig): StudioSettingsAudioPort & {
  playSfx(name: string): void;
  startMusic(): void;
  stopMusic(): void;
  destroy(): void;
} {
  let musicOn = true;
  let soundOn = true;
  let musicWanted = false;
  let bgm: HTMLAudioElement | null = null;
  const musicVol = cfg.musicVolume ?? 0.6;
  const sfxVol = cfg.sfxVolume ?? 0.9;

  const ensureBgm = (): HTMLAudioElement | null => {
    if (!cfg.musicUrl || typeof Audio === 'undefined') return null;
    if (!bgm) {
      bgm = new Audio(cfg.musicUrl);
      bgm.loop = true;
      bgm.volume = musicVol;
    }
    return bgm;
  };

  const playUrl = (url: string | undefined): void => {
    if (!soundOn || !url || typeof Audio === 'undefined') return;
    try {
      const clip = new Audio(url);
      clip.volume = sfxVol;
      void clip.play().catch(() => {});
    } catch {
      // Ignore autoplay blocks until user gesture.
    }
  };

  return {
    setMusicEnabled(on: boolean) {
      musicOn = on;
      const el = bgm ?? (on && musicWanted ? ensureBgm() : null);
      if (!el) return;
      el.muted = !on;
      if (!on) {
        el.pause();
      } else if (musicWanted) {
        void el.play().catch(() => {});
      }
    },
    setSoundEnabled(on: boolean) {
      soundOn = on;
    },
    playClick() {
      playUrl(cfg.clickUrl ?? cfg.sfxUrls?.click);
    },
    playSfx(name: string) {
      playUrl(cfg.sfxUrls?.[name]);
    },
    startMusic() {
      musicWanted = true;
      const el = ensureBgm();
      if (!el) return;
      el.muted = !musicOn;
      if (musicOn) void el.play().catch(() => {});
    },
    stopMusic() {
      musicWanted = false;
      bgm?.pause();
    },
    destroy() {
      musicWanted = false;
      if (bgm) {
        bgm.pause();
        bgm.src = '';
        bgm = null;
      }
    },
  };
}

/** Plug-and-play Cube Land Settings module: loads saved state, syncs audio/haptics at boot before
 *  the modal opens, persists every toggle immediately, and exposes mode switching. */
export function createStudioSettingsModule(options: StudioSettingsModuleOptions = {}): StudioSettingsModule {
  const store = options.store ?? localStorageStudioSettingsStore(options.storageKey);
  const saved = store.load();
  const hasVibration = options.vibration !== false;
  const values: StudioSettingsValues = {
    music: saved?.music ?? true,
    sound: saved?.sound ?? true,
    ...(hasVibration ? { vibration: saved?.vibration ?? true } : {}),
  };

  const urlDriver = options.sounds ? createUrlAudioDriver(options.sounds) : null;
  const audio: StudioSettingsAudioPort | null = options.audio ?? urlDriver;
  const haptics = options.haptics ?? null;

  // Boot sync: apply persisted mute states before any music or SFX plays.
  audio?.setMusicEnabled(values.music);
  audio?.setSoundEnabled(values.sound);
  if (hasVibration) haptics?.setEnabled(values.vibration ?? true);

  const view = new StudioSettings(values, options.icons ?? {}, options);
  if (options.onClose) view.onClose = options.onClose;

  const applyAndSave = (key: StudioSettingKey, on: boolean, notifyFeedback: boolean): void => {
    if (key === 'music') {
      values.music = on;
      audio?.setMusicEnabled(on);
    } else if (key === 'sound') {
      values.sound = on;
      audio?.setSoundEnabled(on);
    } else if (hasVibration) {
      values.vibration = on;
      haptics?.setEnabled(on);
    }
    store.save({ ...values });
    if (notifyFeedback) {
      if (values.sound) audio?.playClick?.();
      if (values.vibration) haptics?.tap?.();
    }
    options.onChange?.(key, on, { ...values });
  };

  view.onChange = (key, on) => applyAndSave(key, on, true);

  return {
    view,
    getValues: () => ({ ...values }),
    setValue(key: StudioSettingKey, on: boolean) {
      view.setValue(key, on);
      applyAndSave(key, on, false);
    },
    setMode: (mode: StudioSettingsMode) => view.setMode(mode),
    open(mode?: StudioSettingsMode) {
      if (mode) view.setMode(mode);
      view.open();
    },
    close: () => view.close(),
    update: (dt: number) => view.update(dt),
    resize: (width: number, height: number) => view.resize(width, height),
    playSfx: (name: string) => urlDriver?.playSfx(name),
    startMusic: () => urlDriver?.startMusic(),
    stopMusic: () => urlDriver?.stopMusic(),
    destroy() {
      urlDriver?.destroy();
      view.destroy();
    },
  };
}

export interface StudioRateUsPopupOptions {
  /** Full popup title; defaults to `Enjoying ${gameName}?` or `STUDIO_COPY.rateUsPrompt`. */
  title?: string;
  /** Optional game name used when `title` is omitted (e.g. 'Cube Land' -> 'Enjoying Cube Land?'). */
  gameName?: string;
  /** Optional short prompt line between the 5 stars and the sole primary CTA. */
  subtitle?: string;
  /** Primary CTA label (default `STUDIO_COPY.rateUs` = 'Rate Us'). */
  ctaLabel?: string;
  /** Optional forged star texture for the 5-star row. Falls back to `drawStudioStarIcon`. */
  starTexture?: PIXI.Texture;
  /** Optional starter theme override ('royal-blue-gold' | 'bead-bay'). */
  theme?: StudioThemeId;
  /** Called once per star (1..5) as the sequential 1-to-5 fill + sparkle animation lights each star on open. */
  onStarStep?: (starNumber: number) => void;
  /** Called when the player taps the sole primary 'Rate Us' CTA. */
  onRate?: () => void;
  /** Called after the popup closes via the subtle top-right × or `close()`. */
  onClose?: () => void;
}

/** 5-star Rate Us popup built around behavioral UX conversion discipline:
 *  - Animates the 5 stars sequentially 1 -> 5 (step-by-step fill, pop, and sparkle glint) on open to motivate a 5-star rating.
 *  - One sole breathing green primary CTA ('Rate Us') — never a competing 'Not Now' / 'Later' button underneath.
 *  - Subtle top-right close ('×') button on the popup frame (plus Android back key via `close()`).
 *  Store builds should prefer the native OS review sheet (`template:store-review`); use this popup whenever
 *  a game renders a custom Rate Us dialog (for example web previews or explicit custom rating popups). */
export class StudioRateUsPopup extends StudioPopup {
  public onRate: () => void;
  public onStarStep?: (starNumber: number) => void;
  public readonly rateBtn: StudioButton;
  private readonly starsRow = new PIXI.Container();
  private readonly starNodes: PIXI.Container[] = [];
  private readonly starSparkles: PIXI.Graphics[] = [];
  private readonly starBaseScales: number[] = [1, 1, 1, 1, 1];
  private readonly subtitleText?: PIXI.Text;
  private starAnimElapsed = 0;
  private litStars = 0;
  private reducedMotion = false;

  public constructor(opts: StudioRateUsPopupOptions = {}) {
    const heading = opts.title ?? (opts.gameName ? `Enjoying ${opts.gameName}?` : STUDIO_COPY.rateUsPrompt);
    const hasSubtitle = Boolean(opts.subtitle);
    super(heading, {
      contentHeight: hasSubtitle ? 184 : 150,
      closeStyle: 'subtle',
      theme: opts.theme,
    });
    this.label = 'studio-rate-us-popup';
    this.onRate = opts.onRate ?? (() => {});
    this.onStarStep = opts.onStarStep;
    if (opts.onClose) this.onClose = opts.onClose;

    const spec = resolveStudioTheme(opts.theme);
    this.starsRow.label = 'rate-us-stars';
    for (let i = 0; i < 5; i += 1) {
      const slot = new PIXI.Container();
      slot.label = `rate-star-${i}`;
      const star = studioStarNode(44, opts.starTexture, opts.theme);
      const sparkle = new PIXI.Graphics()
        .star(0, 0, 4, 11, 3.5)
        .fill(spec.palette.goldShine);
      sparkle.label = `rate-star-sparkle-${i}`;
      sparkle.position.set(13, -13);
      sparkle.visible = false;
      slot.addChild(star, sparkle);
      this.starNodes.push(star);
      this.starSparkles.push(sparkle);
      this.starsRow.addChild(slot);
    }
    this.content.addChild(this.starsRow);

    if (opts.subtitle) {
      this.subtitleText = studioText(opts.subtitle, 18, undefined, opts.theme);
      this.content.addChild(this.subtitleText);
    }

    this.rateBtn = new StudioButton(
      opts.ctaLabel ?? STUDIO_COPY.rateUs,
      'green',
      { width: 224, height: 60 },
      undefined,
      { breathe: false, theme: opts.theme },
    );
    this.rateBtn.onPress = () => this.onRate();
    this.content.addChild(this.rateBtn);
  }

  /** Number of stars lit so far in the current open sequence (0..5). */
  public get litStarCount(): number { return this.litStars; }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (this.isOpen) {
      this.rateBtn.setBreathe(!reduced);
      if (reduced) {
        this.litStars = 5;
        this.applyStarMotion();
      }
    }
  }

  public override open(): void {
    if (this.isOpen) return;
    this.starAnimElapsed = 0;
    this.litStars = this.reducedMotion ? 5 : 0;
    this.applyStarMotion();
    this.rateBtn.setBreathe(!this.reducedMotion);
    super.open();
  }

  public override close(): void {
    if (!this.isOpen) return;
    this.rateBtn.setBreathe(false);
    super.close();
  }

  public override update(dt: number): void {
    super.update(dt);
    if (!this.isOpen || this.reducedMotion) return;
    this.starAnimElapsed += dt;
    this.applyStarMotion();
  }

  private applyStarMotion(): void {
    for (let i = 0; i < 5; i += 1) {
      const star = this.starNodes[i];
      const sparkle = this.starSparkles[i];
      const base = this.starBaseScales[i];
      if (this.reducedMotion) {
        star.alpha = 1;
        star.scale.set(base);
        sparkle.visible = false;
        continue;
      }
      const localT = this.starAnimElapsed - (RATE_STAR_DELAY + i * RATE_STAR_STEP);
      if (localT < 0) {
        star.alpha = 0.24;
        star.scale.set(base * 0.76);
        sparkle.visible = false;
        continue;
      }
      if (i >= this.litStars) {
        this.litStars = i + 1;
        this.onStarStep?.(i + 1);
      }
      const p = Math.min(1, localT / RATE_STAR_POP);
      star.alpha = 0.24 + 0.76 * Math.min(1, p * 2.5);
      const pop = p < 0.45
        ? 0.76 + 0.48 * easeOutQuad(p / 0.45)
        : 1.24 - 0.24 * easeOutCubic((p - 0.45) / 0.55);
      star.scale.set(base * pop);
      if (p < 1) {
        const wave = Math.sin(p * Math.PI);
        sparkle.visible = true;
        sparkle.alpha = wave;
        sparkle.scale.set(wave * 1.15);
        sparkle.rotation = p * 0.9;
      } else {
        sparkle.visible = false;
      }
    }
  }

  public override resize(width: number, height: number): void {
    super.resize(width, height);
    const cw = this.contentWidth;
    const starSlot = Math.min(46, Math.floor((cw - 16) / 5));
    const starSize = Math.max(28, starSlot - 6);
    const totalW = starSlot * 4;
    this.starsRow.children.forEach((slot, i) => {
      const star = this.starNodes[i];
      fit(star, starSize, starSize);
      this.starBaseScales[i] = star.scale.x;
      this.starSparkles[i].position.set(starSize * 0.34, -starSize * 0.34);
      const norm = (i - 2) / 2;
      slot.position.set(-totalW / 2 + i * starSlot, norm * norm * 6);
    });
    this.starsRow.position.set(0, 34);
    this.applyStarMotion();

    let ctaY = 112;
    if (this.subtitleText) {
      this.subtitleText.position.set(0, 82);
      fitText(this.subtitleText, cw - 20);
      ctaY = 144;
    }

    const btnW = Math.min(232, Math.max(168, cw - 36));
    this.rateBtn.setWidth(btnW);
    this.rateBtn.position.set(0, ctaY);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.rateBtn.setBreathe(false);
    this.onRate = () => {};
    this.onStarStep = undefined;
    super.destroy(options);
  }
}
