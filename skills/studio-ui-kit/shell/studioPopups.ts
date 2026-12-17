// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** The kit's popup and Settings, measured from Cube Land's popups.
 *
 * - One popup card: a royal body with a darker header band, the title in the band, the close button on the
 *   top-right corner (half of it hangs over the frame), over a navy scrim at 98%.
 * - Opening fades the whole popup in while the card slides up; taps are blocked until it settles.
 *   Cube Land keeps the tween in code, so its 0.25 s OutQuad here is inferred.
 * - Settings: one row per setting with its own pill switch (Music, Sound, and Vibration when the game has it).
 *   Each switch is saved on its own; the knob slides in 0.15 s with an ease-out (measured).
 * Call update(dt) every frame while a popup is on screen, and resize on every layout change.
 */
import * as PIXI from 'pixi.js';
import {
  STUDIO_COPY, STUDIO_KIT, STUDIO_SCRIM, easeOutCubic, easeOutQuad, fit, fitText, paintStudioPopupFrame, studioCloseButton, studioText,
} from './studioKitTheme.js';

const OPEN_SECONDS = 0.25, CLOSE_SECONDS = 0.18, SLIDE_PX = 60; // inferred: Cube Land keeps the tween in code

export interface StudioPopupOptions {
  /** Height of the game's content area under the header, in px. */
  contentHeight: number;
  /** Card width cap in px (default 340). */
  maxWidth?: number;
  /** False hides the corner close button (for a popup the player must answer). */
  closable?: boolean;
}

/** A kit popup. Add the game's content to `content`: its (0, 0) is the top centre of the content area, and the
 *  area is `contentWidth` wide. `open()` shows it; the close button and `close()` hide it and call `onClose`. */
export class StudioPopup extends PIXI.Container {
  public onClose: () => void = () => {};
  public readonly content = new PIXI.Container();
  protected readonly panel = new PIXI.Container();
  private readonly scrim = new PIXI.Graphics();
  private readonly frame = new PIXI.Graphics();
  private readonly titleText: PIXI.Text;
  private readonly closeButton?: PIXI.Graphics;
  private phase: 'opening' | 'open' | 'closing' | 'closed' = 'closed';
  private t = 0;
  private panelY = 0;
  private cardW = 300;

  public constructor(title: string, private readonly opts: StudioPopupOptions) {
    super();
    this.label = `studio-popup-${title}`;
    this.titleText = studioText(title, 34);
    this.scrim.eventMode = 'static'; // swallows taps on the screen behind
    this.panel.addChild(this.frame, this.titleText, this.content);
    if (opts.closable !== false) {
      this.closeButton = studioCloseButton(20, () => this.close());
      this.panel.addChild(this.closeButton);
    }
    this.addChild(this.scrim, this.panel);
    this.visible = false;
  }

  public get isOpen(): boolean { return this.phase === 'opening' || this.phase === 'open'; }
  public get contentWidth(): number { return this.cardW - 36; }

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
    const w = this.cardW = Math.min(this.opts.maxWidth ?? 340, width - 32);
    const headerH = Math.round(w * 0.25), pad = Math.round(w * 0.08);
    const h = headerH + pad + this.opts.contentHeight + pad;
    const x = (width - w) / 2, y = Math.max(16, (height - h) / 2);
    this.scrim.clear().rect(0, 0, width, height).fill(STUDIO_SCRIM.popup);
    paintStudioPopupFrame(this.frame, x, 0, w, h, headerH);
    this.titleText.position.set(width / 2, headerH / 2 + 2);
    fitText(this.titleText, w - 120);
    this.content.position.set(width / 2, headerH + pad);
    this.closeButton?.position.set(x + w - 10, 10);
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

/** A pill switch: green track with "ON" when on, navy with "OFF" when off; the knob slides in 0.15 s. */
export class StudioToggle extends PIXI.Container {
  public onChange: (on: boolean) => void = () => {};
  private readonly track = new PIXI.Graphics();
  private readonly knob = new PIXI.Graphics();
  private readonly onText = studioText(STUDIO_COPY.on, 13);
  private readonly offText = studioText(STUDIO_COPY.off, 13);
  private pos: number;
  private static readonly W = 68;
  private static readonly H = 34;

  public constructor(private checked: boolean) {
    super();
    const { W, H } = StudioToggle;
    this.pos = checked ? 1 : 0;
    this.knob.circle(0, 0, H / 2 - 3).fill(0xffffff).stroke({ width: 2, color: STUDIO_KIT.outline })
      .circle(0, -3, H / 5).fill({ color: STUDIO_KIT.rim, alpha: 0.9 });
    this.onText.x = -W / 4 + 2;
    this.offText.x = W / 4 - 2;
    this.addChild(this.track, this.onText, this.offText, this.knob);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.hitArea = new PIXI.Rectangle(-W / 2 - 8, -22, W + 16, 44);
    this.on('pointertap', () => this.set(!this.checked, true));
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
    this.track.clear().roundRect(-W / 2, -H / 2, W, H, H / 2).fill(this.checked ? STUDIO_KIT.green : STUDIO_KIT.navy)
      .stroke({ width: 3, color: this.checked ? STUDIO_KIT.greenDeep : STUDIO_KIT.outline });
    this.onText.visible = this.checked;
    this.offText.visible = !this.checked;
    this.placeKnob();
  }

  private placeKnob(): void {
    const reach = StudioToggle.W / 2 - StudioToggle.H / 2 + 1;
    const k = this.checked ? easeOutCubic(this.pos) : 1 - easeOutCubic(1 - this.pos);
    this.knob.x = -reach + 2 * reach * k;
  }
}

export type StudioSettingKey = 'music' | 'sound' | 'vibration';
export interface StudioSettingsValues {
  music: boolean;
  sound: boolean;
  /** Leave out on a game or platform with no vibration: the row is not shown. */
  vibration?: boolean;
}

const ROW_H = 58;

/** Settings: a row per setting, each with its own switch. `onChange(key, on)` fires per switch; the game saves
 *  each value on its own (music never mutes sound). `icons` are game-owned row icons, about 32 px. */
export class StudioSettings extends StudioPopup {
  public onChange: (key: StudioSettingKey, on: boolean) => void = () => {};
  private readonly rows: { key: StudioSettingKey; caption: PIXI.Text; toggle: StudioToggle; icon?: PIXI.Container }[] = [];
  private readonly lines = new PIXI.Graphics();
  private readonly footer?: PIXI.Text;

  public constructor(values: StudioSettingsValues, icons: Partial<Record<StudioSettingKey, PIXI.Container>> = {}, version?: string) {
    const keys: StudioSettingKey[] = values.vibration === undefined ? ['music', 'sound'] : ['music', 'sound', 'vibration'];
    super(STUDIO_COPY.settings, { contentHeight: keys.length * ROW_H + (version ? 30 : 0) });
    this.content.addChild(this.lines);
    for (const key of keys) {
      const toggle = new StudioToggle(values[key] ?? false);
      toggle.onChange = on => this.onChange(key, on);
      const caption = studioText(STUDIO_COPY[key], 24);
      caption.anchor.set(0, 0.5);
      const icon = icons[key];
      if (icon) this.content.addChild(icon);
      this.content.addChild(caption, toggle);
      this.rows.push({ key, caption, toggle, icon });
    }
    if (version) {
      this.footer = studioText(version, 14, STUDIO_KIT.rim);
      this.content.addChild(this.footer);
    }
  }

  /** Sets a switch without firing onChange, e.g. after loading saved settings. */
  public setValue(key: StudioSettingKey, on: boolean): void { this.rows.find(r => r.key === key)?.toggle.set(on); }

  public override update(dt: number): void {
    super.update(dt);
    for (const row of this.rows) row.toggle.update(dt);
  }

  public override resize(width: number, height: number): void {
    super.resize(width, height);
    const half = this.contentWidth / 2;
    this.lines.clear();
    this.rows.forEach((row, i) => {
      const y = i * ROW_H + ROW_H / 2;
      let x = -half + 4;
      if (row.icon) {
        fit(row.icon, 32, 32);
        row.icon.position.set(x + 16, y);
        x += 42;
      }
      row.caption.position.set(x, y);
      row.toggle.position.set(half - 40, y);
      if (i < this.rows.length - 1) this.lines.moveTo(-half, (i + 1) * ROW_H).lineTo(half, (i + 1) * ROW_H);
    });
    this.lines.stroke({ width: 2, color: STUDIO_KIT.rim, alpha: 0.25 });
    this.footer?.position.set(0, this.rows.length * ROW_H + 16);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onChange = () => {};
    super.destroy(options);
  }
}
