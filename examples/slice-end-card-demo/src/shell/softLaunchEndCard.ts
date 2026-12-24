// Demo adaptation of the onGame soft-launch end card; see README.md for source and changes.
/** Demo adaptation; measured source timing values are documented in README.md. */
import * as PIXI from 'pixi.js';
import {
  SOFT_LAUNCH_TIMING,
  clamp01,
  computeEndCardLayout,
  easeOutBack,
  easeOutBounce,
  easeOutCubic,
  evaluateEndCard,
  evaluateLetterPop,
  evaluateLogoIntro,
  segmentProgress,
  type EndCardEvalOptions,
  type EndCardInsets,
  type EndCardLayout,
  type EndCardState,
  type LetterPopState,
  type LogoIntroState,
} from './endCardChoreography.js';

export const SOFT_LAUNCH_FONT = '"onGame Curve", "Lilita One", "Fredoka", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

export const SOFT_LAUNCH_PALETTE = Object.freeze({
  scrim: 0x060912,
  goldTop: 0xffe44d,
  goldMid: 0xffb81c,
  goldDeep: 0xd97904,
  titleOutline: 0x1565c0,
  titleShadow: 0x092459,
  greenTop: 0x6ae31f,
  greenDeep: 0x269e08,
  greenLip: 0x165e05,
  blueTop: 0x45a4ff,
  blueDeep: 0x165dd4,
  blueLip: 0x0c3480,
  barRim: 0xb8d4f4,
  barTrack: 0x1e2c44,
  crateTop: 0xbfeaff,
  crateDeep: 0x1257a8,
  white: 0xffffff,
  fireworks: Object.freeze([0xffdf40, 0xff3fb8, 0x3686ff, 0x34e86a] as const),
});

export interface MechanicVfxEvent {
  phase: 'first-pass' | 'second-pass' | 'settle';
  progress: number;
  layer: PIXI.Container;
  width: number;
  height: number;
  logoCy: number;
}

export type PreEndCardMechanicVfx = (event: MechanicVfxEvent) => void;

/** Contract for a game's pre-end-card logo animation (runs 0 -> SOFT_LAUNCH_TIMING.logoEndMs). */
export interface PreEndCardTransition {
  readonly view: PIXI.Container;
  resize(width: number, height: number): void;
  update(elapsedMs: number, dtSec: number, reducedMotion: boolean): void;
  reset(): void;
  destroy?(options?: PIXI.DestroyOptions): void;
}

export interface DimensionalLogoPalette {
  backplateTop?: number;
  backplateBottom?: number;
  backplateStroke?: number;
  topWordFill?: number;
  bottomWordFill?: number;
  wordOutline?: number;
  ringColor?: number;
  slashColor?: number;
}

export interface DimensionalLogoOptions {
  /** First line of the game title (e.g. "SLICE"). */
  topWord: string;
  /** Optional second line of the game title (e.g. "AWAY"). */
  bottomWord?: string;
  /** Optional pre-rendered game logo art centred on (0, 0); shown instead of letter-by-letter text if provided. */
  logoArt?: PIXI.Container;
  palette?: DimensionalLogoPalette;
  /** Game-specific core-mechanic entrance VFX callback (slash, shatter, splash, drift, etc.). */
  mechanicVfx?: PreEndCardMechanicVfx;
}

export interface MilestoneProgress {
  from: number;
  to: number;
  total: number;
  label?: string;
}

export interface WatchAdOffer {
  /** Short reward label beside the video icon, never "Watch ad" (default: "CLAIM 2X"). */
  label?: string;
  multiplier?: number;
  onWatchAd: () => void;
}

export interface SoftLaunchEndCardSlots {
  /** Game-owned coin sprite/container centred on (0, 0) or a texture used for every stacked coin. */
  coinTexture?: PIXI.Texture;
  /** Game-owned milestone reward icon/crate centred on (0, 0). */
  milestoneIcon?: PIXI.Container;
  /** Game-specific pre-end-card logo transition. Defaults to DimensionalLogoIntro using `logo`. */
  preEndCard?: PreEndCardTransition;
}

export interface SoftLaunchEndCardOptions {
  level: number;
  rewardCoins: number;
  /** Override top title line (default: `Level ${level}`). */
  titleLine1?: string;
  /** Override bottom title line (default: "Completed"). */
  titleLine2?: string;
  /** Override CTA text (default: "Continue"). */
  continueLabel?: string;
  /** Optional 3-star rating for games that score stars. */
  stars?: 0 | 1 | 2 | 3;
  /** Optional milestone progress bar (e.g. `{ from: 8, to: 9, total: 10 }`). */
  milestone?: MilestoneProgress;
  /** Optional rewarded-ad multiplier button (shown only when the game's 2X rule activates it). */
  watchAdOffer?: WatchAdOffer;
  /** Optional logo configuration when using the built-in DimensionalLogoIntro. */
  logo?: DimensionalLogoOptions;
  /** Start in reduced-motion mode. */
  reducedMotion?: boolean;
}

function hexToRgbString(hex: number): string {
  return `${(hex >> 16) & 0xff}, ${(hex >> 8) & 0xff}, ${hex & 0xff}`;
}

function makeVerticalGradient(top: number, bottom: number): PIXI.FillGradient {
  return new PIXI.FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [{ offset: 0, color: top }, { offset: 1, color: bottom }],
  });
}

function makeRadialGlow(rgb: string, peakAlpha = 0.75): PIXI.FillGradient {
  return new PIXI.FillGradient({
    type: 'radial',
    center: { x: 0.5, y: 0.5 },
    innerRadius: 0,
    outerCenter: { x: 0.5, y: 0.5 },
    outerRadius: 0.5,
    colorStops: [
      { offset: 0, color: `rgba(${rgb}, ${peakAlpha})` },
      { offset: 0.5, color: `rgba(${rgb}, ${peakAlpha * 0.35})` },
      { offset: 1, color: `rgba(${rgb}, 0)` },
    ],
  });
}

function fitToBox(art: PIXI.Container, maxW: number, maxH: number): void {
  art.scale.set(1);
  const b = art.getLocalBounds();
  const scale = Math.min(maxW / Math.max(1, b.width), maxH / Math.max(1, b.height));
  art.scale.set(scale);
}

/** The offer's own label, else "CLAIM 2X" at its multiplier. The video icon on the button says that an ad plays. */
export function normalizeWatchAdLabel(offer: WatchAdOffer): string {
  return offer.label?.trim() || `CLAIM ${offer.multiplier ?? 2}X`;
}

/** A single line of individually-animated characters (zero per-frame allocation). */
class LetterPopLine extends PIXI.Container {
  private readonly chars: PIXI.Text[] = [];
  private readonly baseX: number[] = [];
  private readonly scratch: LetterPopState = { visible: false, scale: 0, alpha: 0, offsetY: 0, rotation: 0 };
  private settled = false;

  public setLine(
    text: string,
    fontSize: number,
    fill: number | PIXI.FillGradient,
    strokeColor: number,
    shadowColor: number,
  ): void {
    this.settled = false;
    for (const c of this.chars) c.destroy();
    this.chars.length = 0;
    this.baseX.length = 0;
    this.removeChildren();

    const style: PIXI.TextStyleOptions = {
      fontFamily: SOFT_LAUNCH_FONT,
      fontSize,
      fontWeight: '900',
      fill,
      stroke: { color: strokeColor, width: Math.max(3, Math.round(fontSize * 0.16)), join: 'round' },
      dropShadow: {
        color: shadowColor,
        alpha: 0.7,
        distance: Math.max(2, Math.round(fontSize * 0.08)),
        angle: Math.PI / 2,
        blur: 0,
      },
    };

    let cursor = 0;
    const widths: number[] = [];
    for (const ch of text) {
      const node = new PIXI.Text({ text: ch, style });
      node.anchor.set(0.5);
      const w = ch === ' ' ? fontSize * 0.34 : Math.max(fontSize * 0.36, PIXI.CanvasTextMetrics.measureText(ch, new PIXI.TextStyle({fontFamily: SOFT_LAUNCH_FONT, fontSize})).width - fontSize * 0.045);
      widths.push(w);
      this.chars.push(node);
      this.addChild(node);
      cursor += w;
    }

    let x = -cursor / 2;
    for (let i = 0; i < this.chars.length; i++) {
      const cx = x + widths[i] / 2;
      this.baseX.push(cx);
      this.chars[i].position.set(cx, 0);
      x += widths[i];
    }
  }

  public resetTiming(): void {
    this.settled = false;
  }

  public applyTiming(
    elapsedMs: number,
    startMs: number,
    staggerMs: number,
    popMs: number,
    overshoot: number,
    reducedMotion: boolean,
  ): void {
    if (this.settled || this.chars.length === 0) return;
    const endMs = reducedMotion ? startMs : startMs + (this.chars.length - 1) * staggerMs + popMs;
    for (let i = 0; i < this.chars.length; i++) {
      const st = evaluateLetterPop(elapsedMs, startMs, i, staggerMs, popMs, overshoot, reducedMotion, this.scratch);
      const node = this.chars[i];
      node.visible = st.visible;
      if (!st.visible) continue;
      node.scale.set(st.scale);
      node.alpha = st.alpha;
      node.position.set(this.baseX[i], st.offsetY);
      node.rotation = st.rotation;
    }
    if (elapsedMs >= endMs) this.settled = true;
  }
}

/** Glossy 3D pill CTA button with press feedback and >= 44 px mobile hit area. */
const AD_ICON_W = 28;

/** Video icon centred on (0, 0): the mark of a button that plays a rewarded ad. */
function drawAdIcon(ink: number): PIXI.Graphics {
  return new PIXI.Graphics()
    .roundRect(-AD_ICON_W / 2, -11, AD_ICON_W, 22, 6).fill(0xffffff).stroke({ width: 2, color: ink })
    .poly([-4, -6, 6, 0, -4, 6]).fill(ink);
}

class GlossyPillButton extends PIXI.Container {
  public onPress: () => void = () => {};
  private readonly face = new PIXI.Graphics();
  private readonly caption: PIXI.Text;
  private readonly fillGrad: PIXI.FillGradient;
  private readonly lipColor: number;
  private readonly adIcon?: PIXI.Container;
  private baseScale = 1;
  private buttonWidth = 0;

  public constructor(label: string, kind: 'green' | 'blue', playsAd = false) {
    super();
    this.label = `soft-launch-btn-${kind}`;
    const top = kind === 'green' ? SOFT_LAUNCH_PALETTE.greenTop : SOFT_LAUNCH_PALETTE.blueTop;
    const deep = kind === 'green' ? SOFT_LAUNCH_PALETTE.greenDeep : SOFT_LAUNCH_PALETTE.blueDeep;
    this.lipColor = kind === 'green' ? SOFT_LAUNCH_PALETTE.greenLip : SOFT_LAUNCH_PALETTE.blueLip;
    this.fillGrad = makeVerticalGradient(top, deep);
    this.caption = new PIXI.Text({
      text: label,
      style: {
        fontFamily: SOFT_LAUNCH_FONT,
        fontSize: 28,
        fontWeight: '900',
        fill: SOFT_LAUNCH_PALETTE.white,
        stroke: { color: this.lipColor, width: 4, join: 'round' },
      },
    });
    this.caption.anchor.set(0.5);
    this.addChild(this.face, this.caption);
    if (playsAd) {
      this.adIcon = drawAdIcon(this.lipColor);
      this.addChild(this.adIcon);
    }
    this.eventMode = 'none';
    this.cursor = 'pointer';
    this.on('pointerdown', () => { if (this.eventMode === 'static') this.scale.set(this.baseScale * 0.94); });
    this.on('pointerup', () => { if (this.eventMode === 'static') this.scale.set(this.baseScale); });
    this.on('pointerupoutside', () => { if (this.eventMode === 'static') this.scale.set(this.baseScale); });
    this.on('pointertap', () => { if (this.eventMode === 'static') this.onPress(); });
  }

  public setLabel(label: string): void {
    this.caption.text = label;
    this.fitCaption();
  }

  private fitCaption(): void {
    if (this.buttonWidth <= 0) return;
    const gap = this.adIcon ? AD_ICON_W + 8 : 0;
    this.caption.scale.set(1);
    const maxTextW = Math.max(40, this.buttonWidth - 28 - gap);
    this.caption.scale.set(Math.min(1, maxTextW / Math.max(1, this.caption.width)));
    this.caption.x = gap / 2;
    if (this.adIcon) this.adIcon.x = this.caption.x - this.caption.width / 2 - 8 - AD_ICON_W / 2;
  }

  public setInteractive(ready: boolean): void {
    this.eventMode = ready ? 'static' : 'none';
  }

  public setAnimatedScale(s: number): void {
    this.baseScale = s;
    this.scale.set(s);
    this.visible = s > 0.01;
  }

  public layoutButton(w: number, h: number): void {
    this.buttonWidth = w;
    const lip = Math.round(h * 0.12);
    const radius = Math.round(h * 0.32);
    this.face
      .clear()
      .roundRect(-w / 2, -h / 2 + lip, w, h - lip, radius)
      .fill(this.lipColor)
      .roundRect(-w / 2, -h / 2, w, h - lip, radius)
      .fill(this.fillGrad)
      .stroke({ width: 3, color: 0x0b2608 })
      .roundRect(-w / 2 + 10, -h / 2 + 5, w - 20, (h - lip) * 0.34, radius * 0.5)
      .fill({ color: 0xffffff, alpha: 0.28 });

    const fontSize = Math.round(Math.max(18, Math.min(30, h * 0.44)));
    this.caption.style.fontSize = fontSize;
    this.fitCaption();
    this.caption.y = -lip / 2;
    if (this.adIcon) this.adIcon.y = this.caption.y;
    const hitH = Math.max(44, h);
    this.hitArea = new PIXI.Rectangle(-w / 2, -hitH / 2, w, hitH);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPress = () => {};
    this.fillGrad.destroy();
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}

interface FireworkSlot {
  active: boolean;
  ageMs: number;
  cx: number;
  cy: number;
  radius: number;
  flash: PIXI.Graphics;
  sparks: PIXI.Graphics[];
  cosA: number[];
  sinA: number[];
  speeds: number[];
}

/** Pooled multi-color radial fireworks behind the logo intro and end card (zero per-frame alloc). */
class CelebratoryFireworks extends PIXI.Container {
  private readonly slots: FireworkSlot[] = [];
  private readonly flashes: PIXI.FillGradient[] = [];
  private nextSpawnMs: number = SOFT_LAUNCH_TIMING.fireworkStartMs;
  private spawnIndex = 0;
  private widthPx = 390;
  private heightPx = 844;

  private static readonly SLOT_COUNT = 8;
  private static readonly SPARKS_PER_SLOT = 60;
  private static readonly SLOT_DURATION_MS = 780;

  public constructor() {
    super();
    this.label = 'soft-launch-fireworks';
    for (const hex of SOFT_LAUNCH_PALETTE.fireworks) {
      this.flashes.push(makeRadialGlow(hexToRgbString(hex), 0.72));
    }
    for (let s = 0; s < CelebratoryFireworks.SLOT_COUNT; s++) {
      const colorIndex = s % SOFT_LAUNCH_PALETTE.fireworks.length;
      const color = SOFT_LAUNCH_PALETTE.fireworks[colorIndex];
      const flash = new PIXI.Graphics().circle(0, 0, 56).fill(this.flashes[colorIndex]);
      flash.visible = false;
      this.addChild(flash);

      const sparks: PIXI.Graphics[] = [];
      const cosA: number[] = [];
      const sinA: number[] = [];
      const speeds: number[] = [];
      for (let i = 0; i < CelebratoryFireworks.SPARKS_PER_SLOT; i++) {
        const a = (i / CelebratoryFireworks.SPARKS_PER_SLOT) * Math.PI * 2 + s * 0.23;
        const g = new PIXI.Graphics().ellipse(0, 0, 0.7 + (i % 3) * 0.25, 1.6 + (i % 4) * 0.6).fill(color);
        g.rotation = a + Math.PI / 2;
        g.visible = false;
        this.addChild(g);
        sparks.push(g);
        cosA.push(Math.cos(a));
        sinA.push(Math.sin(a));
        speeds.push(0.72 + ((i * 37 + s * 13) % 10) * 0.04);
      }

      this.slots.push({
        active: false,
        ageMs: 0,
        cx: 0,
        cy: 0,
        radius: 90,
        flash,
        sparks,
        cosA,
        sinA,
        speeds,
      });
    }
  }

  public resize(width: number, height: number): void {
    this.widthPx = width;
    this.heightPx = height;
  }

  public reset(): void {
    this.nextSpawnMs = SOFT_LAUNCH_TIMING.fireworkStartMs;
    this.spawnIndex = 0;
    for (const slot of this.slots) {
      slot.active = false;
      slot.ageMs = 0;
      slot.flash.visible = false;
      for (const sp of slot.sparks) sp.visible = false;
    }
  }

  public update(elapsedMs: number, dtSec: number, enabled: boolean, spawning: boolean): void {
    this.visible = enabled;
    if (!enabled) return;

    const dtMs = Math.max(0, dtSec * 1000);
    if (spawning && elapsedMs >= this.nextSpawnMs) {
      const slot = this.slots[this.spawnIndex % this.slots.length];
      const normX = 0.2 + ((this.spawnIndex * 0.31) % 0.6);
      const normY = elapsedMs < SOFT_LAUNCH_TIMING.logoEndMs
        ? 0.28 + ((this.spawnIndex * 0.17) % 0.22)
        : 0.2 + ((this.spawnIndex * 0.23) % 0.38);
      slot.active = true;
      slot.ageMs = 0;
      slot.cx = this.widthPx * normX;
      slot.cy = this.heightPx * normY;
      slot.radius = Math.max(68, Math.min(130, this.widthPx * 0.22));
      this.spawnIndex++;
      this.nextSpawnMs = elapsedMs + SOFT_LAUNCH_TIMING.fireworkIntervalMs;
    }

    for (const slot of this.slots) {
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      const t = slot.ageMs / CelebratoryFireworks.SLOT_DURATION_MS;
      if (t >= 1) {
        slot.active = false;
        slot.flash.visible = false;
        for (const sp of slot.sparks) sp.visible = false;
        continue;
      }
      const flashT = clamp01(t / 0.28);
      slot.flash.visible = t < 0.38;
      if (slot.flash.visible) {
        slot.flash.position.set(slot.cx, slot.cy);
        slot.flash.scale.set(0.35 + flashT * 1.05);
        slot.flash.alpha = 1 - clamp01((t - 0.08) / 0.3);
      }
      const ease = easeOutCubic(t);
      const gravity = t * t * 34;
      const sparkAlpha = 1 - clamp01((t - 0.35) / 0.65);
      const sparkScale = 1 - t * 0.45;
      for (let i = 0; i < slot.sparks.length; i++) {
        const sp = slot.sparks[i];
        const dist = slot.radius * slot.speeds[i] * ease;
        sp.visible = true;
        sp.position.set(slot.cx + slot.cosA[i] * dist, slot.cy + slot.sinA[i] * dist + gravity);
        sp.scale.set(sparkScale);
        sp.alpha = sparkAlpha;
      }
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    for (const f of this.flashes) f.destroy();
    super.destroy(options ?? { children: true });
  }
}

/** Default pre-end-card dimensional letter-by-letter logo transition matching v_wro3lhza & v_332x520b.
 *  Each game swaps ONLY its title words/art, palette, and `mechanicVfx` core-mechanic animation hook.
 */
export class DimensionalLogoIntro implements PreEndCardTransition {
  public readonly view = new PIXI.Container();
  private readonly logoRoot = new PIXI.Container();
  private readonly backplate = new PIXI.Graphics();
  private readonly ring = new PIXI.Graphics();
  private readonly glint = new PIXI.Graphics();
  private readonly vfxLayer = new PIXI.Container();
  private readonly defaultSlash = new PIXI.Graphics();
  private readonly topLine = new LetterPopLine();
  private readonly bottomLine = new LetterPopLine();
  private readonly backplateGrad: PIXI.FillGradient;
  private readonly bottomWordGrad: PIXI.FillGradient;
  private readonly glintGrad: PIXI.FillGradient;
  private readonly options: DimensionalLogoOptions;
  private readonly introScratch: LogoIntroState = {
    phase: 'enter',
    active: false,
    backplateScale: 0,
    firstVfxT: 0,
    secondVfxT: 0,
    ringProgress: 0,
    glintProgress: 0,
    rootScale: 0,
    rootAlpha: 0,
  };
  private readonly vfxEventScratch: MechanicVfxEvent;
  private widthPx = 0;
  private heightPx = 0;
  private logoCy = 330;

  public constructor(options: DimensionalLogoOptions) {
    this.options = options;
    this.view.label = 'pre-end-card-logo-intro';
    const pal = options.palette ?? {};
    this.backplateGrad = makeVerticalGradient(pal.backplateTop ?? 0x2c8dff, pal.backplateBottom ?? 0x0f47b8);
    this.bottomWordGrad = makeVerticalGradient(pal.bottomWordFill ?? SOFT_LAUNCH_PALETTE.goldTop, SOFT_LAUNCH_PALETTE.goldDeep);
    this.glintGrad = makeRadialGlow('255, 255, 255', 0.95);

    this.glint.circle(0, 0, 26).fill(this.glintGrad);
    this.glint.visible = false;

    // Pre-draw unit slash once; animate transform per frame without Graphics.clear() rebuilds.
    const slashColor = pal.slashColor ?? 0x62d6ff;
    this.defaultSlash
      .ellipse(0, 0, 100, 14)
      .fill({ color: slashColor, alpha: 0.72 })
      .ellipse(0, 0, 72, 6)
      .fill({ color: 0xffffff, alpha: 0.92 });
    this.defaultSlash.rotation = -0.18;
    this.defaultSlash.visible = false;
    this.vfxLayer.addChild(this.defaultSlash);

    this.vfxEventScratch = {
      phase: 'first-pass',
      progress: 0,
      layer: this.vfxLayer,
      width: 390,
      height: 844,
      logoCy: 330,
    };

    this.logoRoot.addChild(this.backplate);
    if (options.logoArt) {
      this.logoRoot.addChild(options.logoArt);
    } else {
      this.logoRoot.addChild(this.topLine, this.bottomLine);
    }
    this.logoRoot.addChild(this.ring, this.glint);
    this.view.addChild(this.logoRoot, this.vfxLayer);
  }

  public resize(width: number, height: number): void {
    if (width === this.widthPx && height === this.heightPx) return;
    const layout = computeEndCardLayout(width, height);
    this.widthPx = width;
    this.heightPx = height;
    this.logoCy = layout.logoCy;
    this.logoRoot.position.set(layout.cx, layout.logoCy);

    const pal = this.options.palette ?? {};
    const bw = Math.min(layout.logoMaxWidth, 320);
    const bh = Math.min(layout.logoMaxHeight, 132);

    this.backplate
      .clear()
      .roundRect(-bw * 0.48, -bh * 0.42, bw * 0.96, bh * 0.84, bh * 0.34)
      .fill(this.backplateGrad)
      .stroke({ width: 5, color: pal.backplateStroke ?? 0x0a2b78 });

    this.ring
      .clear()
      .ellipse(0, 2, bw * 0.54, bh * 0.46)
      .stroke({ width: 5, color: pal.ringColor ?? 0x8ad8ff, alpha: 0.92 });

    if (this.options.logoArt) {
      fitToBox(this.options.logoArt, bw * 0.9, bh * 0.88);
      this.options.logoArt.position.set(0, 0);
    } else {
      const fontSize = Math.round(Math.max(30, Math.min(54, bw * 0.175)));
      const outline = pal.wordOutline ?? SOFT_LAUNCH_PALETTE.titleOutline;
      this.topLine.setLine(
        this.options.topWord,
        fontSize,
        pal.topWordFill ?? SOFT_LAUNCH_PALETTE.white,
        outline,
        SOFT_LAUNCH_PALETTE.titleShadow,
      );
      this.topLine.position.set(0, this.options.bottomWord ? -fontSize * 0.44 : 0);

      if (this.options.bottomWord) {
        this.bottomLine.setLine(
          this.options.bottomWord,
          Math.round(fontSize * 0.92),
          this.bottomWordGrad,
          outline,
          SOFT_LAUNCH_PALETTE.titleShadow,
        );
        this.bottomLine.position.set(0, fontSize * 0.46);
      }
    }
  }

  public reset(): void {
    this.view.visible = true;
    this.logoRoot.scale.set(1);
    this.logoRoot.alpha = 1;
    this.defaultSlash.visible = false;
    this.glint.visible = false;
    this.topLine.resetTiming();
    this.bottomLine.resetTiming();
  }

  private updateDefaultSlash(progress: number, yOffset: number): void {
    if (progress <= 0 || progress >= 1) {
      this.defaultSlash.visible = false;
      return;
    }
    const sweepX = (progress - 0.15) * this.widthPx * 1.2;
    const scaleX = Math.max(0.05, (this.widthPx * 0.34 * Math.sin(progress * Math.PI)) / 100);
    this.defaultSlash.visible = true;
    this.defaultSlash.position.set(sweepX, this.logoCy + yOffset);
    this.defaultSlash.scale.set(scaleX, 1);
    this.defaultSlash.alpha = 1 - progress * 0.3;
  }

  public update(elapsedMs: number, _dtSec: number, reducedMotion: boolean): void {
    const T = SOFT_LAUNCH_TIMING;
    const st = evaluateLogoIntro(elapsedMs, reducedMotion, this.introScratch);
    this.view.visible = st.active;
    if (!st.active) return;

    this.logoRoot.scale.set(st.rootScale);
    this.logoRoot.alpha = st.rootAlpha;
    this.backplate.scale.set(st.backplateScale);

    this.ring.visible = st.ringProgress > 0.01;
    this.ring.scale.set(0.65 + 0.35 * st.ringProgress, 0.72 + 0.28 * st.ringProgress);
    this.ring.alpha = st.ringProgress;
    this.ring.rotation = -0.18 * (1 - st.ringProgress);

    const glintPulse = st.glintProgress > 0 && st.glintProgress < 1 ? Math.sin(st.glintProgress * Math.PI) : 0;
    this.glint.visible = glintPulse > 0.02;
    if (this.glint.visible) {
      this.glint.position.set(66, -34);
      this.glint.scale.set(0.4 + glintPulse * 0.9);
      this.glint.alpha = glintPulse;
    }

    if (!this.options.logoArt) {
      this.topLine.applyTiming(elapsedMs, T.logoTopWordStartMs, T.logoLetterStaggerMs, T.logoLetterPopMs, 2.3, reducedMotion);
      if (this.options.bottomWord) {
        this.bottomLine.applyTiming(elapsedMs, T.logoBottomWordStartMs, T.logoLetterStaggerMs, T.logoLetterPopMs, 2.3, reducedMotion);
      }
    }

    if (this.options.mechanicVfx) {
      this.defaultSlash.visible = false;
      const ev = this.vfxEventScratch;
      ev.width = this.widthPx;
      ev.height = this.heightPx;
      ev.logoCy = this.logoCy;
      if (st.firstVfxT > 0 && st.firstVfxT < 1) {
        ev.phase = 'first-pass';
        ev.progress = st.firstVfxT;
        this.options.mechanicVfx(ev);
      } else if (st.secondVfxT > 0 && st.secondVfxT < 1) {
        ev.phase = 'second-pass';
        ev.progress = st.secondVfxT;
        this.options.mechanicVfx(ev);
      } else if (st.ringProgress > 0) {
        ev.phase = 'settle';
        ev.progress = st.ringProgress;
        this.options.mechanicVfx(ev);
      }
    } else if (!reducedMotion) {
      if (st.firstVfxT > 0 && st.firstVfxT < 1) {
        this.updateDefaultSlash(st.firstVfxT, -18);
      } else if (st.secondVfxT > 0 && st.secondVfxT < 1) {
        this.updateDefaultSlash(st.secondVfxT, 22);
      } else {
        this.defaultSlash.visible = false;
      }
    } else {
      this.defaultSlash.visible = false;
    }
  }

  public destroy(options?: PIXI.DestroyOptions): void {
    this.backplateGrad.destroy();
    this.bottomWordGrad.destroy();
    this.glintGrad.destroy();
    this.view.destroy(options ?? { children: true });
  }
}

/** Reusable soft-launch standard end card matching com.pg.slice (v_332x520b & v_wro3lhza). */
export class SoftLaunchEndCard extends PIXI.Container {
  public onContinue: () => void = () => {};

  private readonly scrim = new PIXI.Graphics();
  private readonly fireworks = new CelebratoryFireworks();
  private readonly preEndCardHost = new PIXI.Container();
  private readonly cardLayer = new PIXI.Container();
  private readonly titleLine1 = new LetterPopLine();
  private readonly titleLine2 = new LetterPopLine();
  private readonly starsLayer = new PIXI.Container();
  private readonly starNodes: PIXI.Graphics[] = [];
  private readonly coinsLayer = new PIXI.Container();
  private readonly rewardRays = new PIXI.Graphics();
  private readonly raysGradient = makeRadialGlow('255, 139, 8', 0.48);
  private readonly confetti = new PIXI.Container();
  private readonly confettiPieces: PIXI.Graphics[] = [];
  private readonly coinNodes: PIXI.Container[] = [];
  private readonly coinBaseScales: number[] = [];
  private readonly sparkleNodes: PIXI.Graphics[] = [];
  private readonly rewardText: PIXI.Text;
  private readonly milestoneLayer = new PIXI.Container();
  private readonly milestoneTrack = new PIXI.Graphics();
  private readonly milestoneFill = new PIXI.Graphics();
  private readonly milestoneText: PIXI.Text;
  private readonly milestoneGlow = new PIXI.Graphics();
  private readonly milestoneIconHost = new PIXI.Container();
  private readonly defaultMilestoneIcon = new PIXI.Graphics();
  private readonly continueButton: GlossyPillButton;
  private readonly watchAdButton: GlossyPillButton;

  private readonly titleGrad: PIXI.FillGradient;
  private readonly barFillGrad: PIXI.FillGradient;
  private readonly crateGrad: PIXI.FillGradient;
  private readonly milestoneGlowGrad: PIXI.FillGradient;

  private readonly evalOptsScratch: EndCardEvalOptions = {};
  private readonly evalStateScratch: EndCardState = {
    active: false,
    scrimAlpha: 0,
    coinProgress: 0,
    rewardScale: 0,
    rewardAlpha: 0,
    milestoneIconScale: 0,
    milestoneBarScaleX: 0,
    milestoneFillFraction: 0,
    milestoneShownValue: 0,
    milestonePulse: 0,
    ctaScale: 0,
    ctaInteractive: false,
    secondaryCtaScale: 0,
    secondaryCtaInteractive: false,
    fireworksActive: false,
    fireworksSpawning: false,
  };

  private preEndCard: PreEndCardTransition | null = null;
  private lastLogoOptions: DimensionalLogoOptions | undefined;
  private readonly slots: SoftLaunchEndCardSlots;
  private currentOptions: SoftLaunchEndCardOptions | null = null;
  private layoutData: EndCardLayout = computeEndCardLayout(390, 844);
  private layoutDirty = true;
  private elapsedMs = 0;
  private running = false;
  private settled = false;
  private preEndCardDone = false;
  private reducedMotion = false;
  private lastFillDrawn = -1;
  private lastMilestoneLabel = '';
  private titleBuiltFontSize = 0;

  // Deterministic 3-pile offsets matching the settled coin stack in v_332x520b f_0120.png.
  private static readonly COIN_START_MS = [1667,1717,1750,1767,1767,1817,1833,1900,2083] as const;
  private static readonly COIN_TARGETS: readonly (readonly [number, number])[] = [
    [-38, 12], [-38, 2], [-38, -8],
    [34, 10], [34, 0], [34, -10],
    [-2, 12], [-2, -8], [0, -4],
  ];
  private static readonly SPARKLE_OFFSETS: readonly (readonly [number, number])[] = [
    [-58, -14], [54, -18], [-18, -36], [24, -34], [-48, 24], [50, 22],
  ];

  public constructor(slots: SoftLaunchEndCardSlots = {}) {
    super();
    this.slots = slots;
    this.label = 'soft-launch-end-card';
    this.visible = false;

    this.titleGrad = makeVerticalGradient(SOFT_LAUNCH_PALETTE.goldTop, SOFT_LAUNCH_PALETTE.goldMid);
    this.barFillGrad = makeVerticalGradient(SOFT_LAUNCH_PALETTE.greenTop, SOFT_LAUNCH_PALETTE.greenDeep);
    this.crateGrad = makeVerticalGradient(SOFT_LAUNCH_PALETTE.crateTop, SOFT_LAUNCH_PALETTE.crateDeep);
    this.milestoneGlowGrad = makeRadialGlow('130, 220, 255', 0.85);

    this.scrim.eventMode = 'static'; // swallows taps on gameplay behind the end card
    this.rewardText = new PIXI.Text({
      text: '0',
      style: {
        fontFamily: SOFT_LAUNCH_FONT,
        fontSize: 34,
        fontWeight: '900',
        fill: SOFT_LAUNCH_PALETTE.white,
        stroke: { color: SOFT_LAUNCH_PALETTE.titleShadow, width: 6, join: 'round' },
      },
    });
    this.rewardText.anchor.set(0.5);

    this.milestoneText = new PIXI.Text({
      text: '0/10',
      style: {
        fontFamily: SOFT_LAUNCH_FONT,
        fontSize: 16,
        fontWeight: '900',
        fill: SOFT_LAUNCH_PALETTE.white,
        stroke: { color: 0x0b2208, width: 3, join: 'round' },
      },
    });
    this.milestoneText.anchor.set(0.5);

    this.continueButton = new GlossyPillButton('Continue', 'green');
    this.continueButton.onPress = () => this.onContinue();
    this.watchAdButton = new GlossyPillButton('CLAIM 2X', 'blue', true);
    this.watchAdButton.onPress = () => this.currentOptions?.watchAdOffer?.onWatchAd();
    this.watchAdButton.visible = false;

    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      this.rewardRays.moveTo(0,0).lineTo(Math.cos(a)*110,Math.sin(a)*110)
        .lineTo(Math.cos(a+0.12)*110,Math.sin(a+0.12)*110).closePath();
    }
    this.rewardRays.fill(this.raysGradient);
    for (let i=0;i<98;i++) {
      const colors=[0xffea00,0xff3333,0x0077ff,0xff00b7,0x1dff00,0x6200ff];
      const piece=new PIXI.Graphics().roundRect(-2,-4,4,8,1).fill(colors[i%6]);
      this.confettiPieces.push(piece);this.confetti.addChild(piece);
    }
    this.buildPooledStars();
    this.buildPooledCoins();
    this.buildMilestoneParts();

    this.cardLayer.addChild(
      this.titleLine1,
      this.titleLine2,
      this.starsLayer,
      this.coinsLayer,
      this.rewardText,
      this.milestoneLayer,
      this.continueButton,
      this.watchAdButton,
    );
    this.addChild(this.scrim, this.fireworks, this.confetti, this.rewardRays, this.preEndCardHost, this.cardLayer);
  }

  private buildPooledStars(): void {
    for (let i = 0; i < 3; i++) {
      const s = new PIXI.Graphics()
        .star(0, 0, 5, 28, 13)
        .fill(SOFT_LAUNCH_PALETTE.goldTop)
        .stroke({ width: 3.5, color: SOFT_LAUNCH_PALETTE.goldDeep });
      s.label = `star-${i}`;
      s.visible = false;
      this.starNodes.push(s);
      this.starsLayer.addChild(s);
    }
  }

  private buildPooledCoins(): void {
    for (let i = 0; i < SOFT_LAUNCH_TIMING.coinCount; i++) {
      let node: PIXI.Container;
      let baseScale = 1;
      if (this.slots.coinTexture) {
        const sp = new PIXI.Sprite(this.slots.coinTexture);
        sp.anchor.set(0.5);
        fitToBox(sp, 38, 38);
        baseScale = sp.scale.x;
        node = sp;
      } else {
        node = new PIXI.Graphics()
          .ellipse(0, 4, 22, 11)
          .fill(SOFT_LAUNCH_PALETTE.goldDeep)
          .ellipse(0, 0, 22, 11)
          .fill(SOFT_LAUNCH_PALETTE.goldTop)
          .stroke({ width: 2, color: SOFT_LAUNCH_PALETTE.goldDeep })
          .ellipse(-3, -2, 12, 5)
          .fill({ color: 0xffffff, alpha: 0.35 });
      }
      if (i === 8 && !this.slots.coinTexture) {
        node.destroy();
        node = new PIXI.Graphics().circle(0,0,23).fill(0xc87908)
          .circle(0,-3,22).fill(0xffcd38).stroke({color:0xfff295,width:3})
          .circle(0,-3,16).stroke({color:0xd98b05,width:2})
          .star(0,-3,5,11,5).fill(0xfff09a);
      }
      node.visible = false;
      this.coinNodes.push(node);
      this.coinBaseScales.push(baseScale);
      this.coinsLayer.addChild(node);
    }
    for (let i = 0; i < SoftLaunchEndCard.SPARKLE_OFFSETS.length; i++) {
      const sp = new PIXI.Graphics().star(0, 0, 4, 8, 2.5).fill(SOFT_LAUNCH_PALETTE.goldTop);
      sp.visible = false;
      this.sparkleNodes.push(sp);
      this.coinsLayer.addChild(sp);
    }
  }

  private buildMilestoneParts(): void {
    this.milestoneGlow.circle(0, 0, 52).fill(this.milestoneGlowGrad);
    this.milestoneGlow.visible = false;
    this.milestoneIconHost.addChild(this.milestoneGlow);
    if (this.slots.milestoneIcon) {
      this.milestoneIconHost.addChild(this.slots.milestoneIcon);
    } else {
      this.milestoneIconHost.addChild(this.defaultMilestoneIcon);
    }
    this.milestoneLayer.addChild(this.milestoneTrack, this.milestoneFill, this.milestoneText, this.milestoneIconHost);
  }

  private ensurePreEndCard(options: SoftLaunchEndCardOptions): void {
    if (this.slots.preEndCard) {
      if (this.preEndCard !== this.slots.preEndCard) {
        this.preEndCardHost.removeChildren();
        this.preEndCard = this.slots.preEndCard;
        this.preEndCardHost.addChild(this.preEndCard.view);
      }
      return;
    }
    if (this.preEndCard && this.lastLogoOptions === options.logo) {
      return;
    }
    if (this.preEndCard && this.preEndCard !== this.slots.preEndCard) {
      this.preEndCard.destroy?.();
      this.preEndCard = null;
    }
    this.preEndCardHost.removeChildren();
    this.lastLogoOptions = options.logo;
    this.preEndCard = new DimensionalLogoIntro(options.logo ?? { topWord: 'LEVEL', bottomWord: 'CLEAR' });
    this.preEndCardHost.addChild(this.preEndCard.view);
  }

  public get elapsed(): number {
    return this.elapsedMs;
  }

  public get isRunning(): boolean {
    return this.running;
  }

  public setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.settled = false;
    this.preEndCardDone = false;
    if (this.running) this.applyFrame(0);
  }

  public show(options: SoftLaunchEndCardOptions): void {
    this.currentOptions = options;
    this.reducedMotion = options.reducedMotion ?? this.reducedMotion;
    this.elapsedMs = 0;
    this.running = true;
    this.settled = false;
    this.preEndCardDone = false;
    this.visible = true;
    this.lastFillDrawn = -1;
    this.lastMilestoneLabel = '';

    this.ensurePreEndCard(options);
    this.preEndCard?.resize(this.layoutData.width, this.layoutData.height);
    this.preEndCard?.reset();
    this.fireworks.reset();

    const line1 = options.titleLine1 ?? `Level ${options.level}`;
    const line2 = options.titleLine2 ?? 'Completed';
    this.titleBuiltFontSize = this.layoutData.titleFontSize;
    this.titleLine1.scale.set(1);
    this.titleLine2.scale.set(1);
    this.titleLine1.setLine(line1, this.layoutData.titleFontSize, this.titleGrad, SOFT_LAUNCH_PALETTE.titleOutline, SOFT_LAUNCH_PALETTE.titleShadow);
    this.titleLine2.setLine(line2, this.layoutData.titleFontSize, this.titleGrad, SOFT_LAUNCH_PALETTE.titleOutline, SOFT_LAUNCH_PALETTE.titleShadow);

    this.rewardText.text = `${options.rewardCoins}`;
    this.continueButton.setLabel(options.continueLabel ?? 'Continue');
    this.continueButton.setInteractive(false);

    if (options.watchAdOffer) {
      this.watchAdButton.setLabel(normalizeWatchAdLabel(options.watchAdOffer));
      this.watchAdButton.visible = true;
      this.watchAdButton.setInteractive(false);
    } else {
      this.watchAdButton.visible = false;
      this.watchAdButton.setInteractive(false);
    }

    this.starsLayer.visible = options.stars !== undefined;
    this.milestoneLayer.visible = Boolean(options.milestone);
    if (this.layoutDirty) this.applyLayout();
    this.applyFrame(0);
  }

  public skipToSettled(): void {
    if (!this.running) return;
    this.settled = false;
    this.preEndCardDone = false;
    this.elapsedMs = SOFT_LAUNCH_TIMING.settledMs;
    this.applyFrame(0);
  }

  public hide(): void {
    this.running = false;
    this.settled = false;
    this.visible = false;
    this.continueButton.setInteractive(false);
    this.watchAdButton.setInteractive(false);
    this.fireworks.reset();
  }

  public resize(width: number, height: number, insets: EndCardInsets = {}): void {
    this.layoutData = computeEndCardLayout(width, height, insets);
    this.fireworks.resize(width, height);
    this.preEndCard?.resize(width, height);
    this.applyLayout();
    this.settled = false;
  }

  private applyLayout(): void {
    const L = this.layoutData;
    this.layoutDirty = false;
    this.scrim.clear().rect(0, 0, L.width, L.height).fill(SOFT_LAUNCH_PALETTE.scrim);
    this.titleLine1.position.set(L.cx, L.titleLine1Y);
    this.titleLine2.position.set(L.cx, L.titleLine2Y);
    if (this.titleBuiltFontSize > 0) {
      const ratio = L.titleFontSize / this.titleBuiltFontSize;
      this.titleLine1.scale.set(ratio);
      this.titleLine2.scale.set(ratio);
    }

    this.starsLayer.position.set(L.cx, L.starsY);
    const starGap = Math.round(68 * L.scale);
    for (let i = 0; i < this.starNodes.length; i++) {
      this.starNodes[i].position.set((i - 1) * starGap, i === 1 ? -10 * L.scale : 0);
    }

    this.coinsLayer.position.set(L.cx, L.coinsY);
    this.rewardText.position.set(L.cx, L.rewardLabelY);

    // Milestone bar reveals right-to-left out from the right-hand crate icon.
    const barPivotX = L.milestoneBarX + L.milestoneBarWidth;
    this.milestoneTrack.position.set(barPivotX, L.milestoneY);
    this.milestoneFill.position.set(barPivotX, L.milestoneY);
    this.milestoneTrack
      .clear()
      .roundRect(-L.milestoneBarWidth - 4, -L.milestoneBarHeight / 2 - 4, L.milestoneBarWidth + 8, L.milestoneBarHeight + 8, L.milestoneBarHeight / 2 + 4)
      .fill(SOFT_LAUNCH_PALETTE.barRim)
      .stroke({ width: 2, color: 0x0f2544 })
      .roundRect(-L.milestoneBarWidth, -L.milestoneBarHeight / 2, L.milestoneBarWidth, L.milestoneBarHeight, L.milestoneBarHeight / 2)
      .fill(SOFT_LAUNCH_PALETTE.barTrack);

    this.milestoneText.position.set(L.milestoneBarX + L.milestoneBarWidth * 0.5, L.milestoneY);
    this.milestoneIconHost.position.set(L.milestoneIconX, L.milestoneY);
    const box = L.milestoneIconSize;
    if (this.slots.milestoneIcon) {
      fitToBox(this.slots.milestoneIcon, box, box);
    } else {
      const r = Math.round(box * 0.18);
      this.defaultMilestoneIcon
        .clear()
        .roundRect(-box / 2, -box / 2, box, box, r)
        .fill(this.crateGrad)
        .stroke({ width: 3, color: 0xd9f5ff })
        .roundRect(-box * 0.34, -box * 0.34, box * 0.68, box * 0.68, r * 0.6)
        .fill({ color: 0xffffff, alpha: 0.25 });
    }

    this.continueButton.position.set(L.cx, L.ctaY);
    this.continueButton.layoutButton(L.ctaWidth, L.ctaHeight);
    this.watchAdButton.position.set(L.cx, L.secondaryCtaY);
    this.watchAdButton.layoutButton(L.secondaryCtaWidth, L.secondaryCtaHeight);
    this.lastFillDrawn = -1;
  }

  public update(dtSec: number): void {
    if (!this.running) return;
    const clampedDt = Math.max(0, Math.min(0.1, dtSec));
    this.elapsedMs += clampedDt * 1000;
    this.applyFrame(clampedDt);
  }

  private updateSparkles(coinScale: number): void {
    const showSparkles = !this.reducedMotion && this.elapsedMs >= SOFT_LAUNCH_TIMING.rewardCountPopStartMs;
    for (let i = 0; i < this.sparkleNodes.length; i++) {
      const sp = this.sparkleNodes[i];
      if (!showSparkles) {
        sp.visible = false;
        continue;
      }
      const [sx, sy] = SoftLaunchEndCard.SPARKLE_OFFSETS[i];
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedMs * 0.006 + i * 1.4);
      sp.visible = true;
      sp.position.set(sx * coinScale, sy * coinScale);
      sp.scale.set((0.45 + wave * 0.75) * coinScale);
      sp.alpha = 0.35 + wave * 0.65;
    }
  }

  private applyFrame(dtSec: number): void {
    const opts = this.currentOptions;
    if (!opts) return;

    const T = SOFT_LAUNCH_TIMING;
    const L = this.layoutData;
    this.rewardRays.visible=this.elapsedMs>=2717;
    this.rewardRays.position.set(L.cx,L.coinsY);
    this.rewardRays.rotation=this.elapsedMs*0.00012;
    this.rewardRays.scale.set(L.scale);
    this.confetti.visible=this.elapsedMs>=1933;
    if(this.confetti.visible) {
      for(let i=0;i<this.confettiPieces.length;i++) {
        const piece=this.confettiPieces[i];
        const age=(this.elapsedMs-1933-i*9)/1000;
        piece.visible=age>=0;
        if(age<0)continue;
        const t=age%3.3, direction=(i%2===0?1:-1);
        piece.position.set(L.cx+direction*((i*17)%90)+Math.sin(i*2.7)*t*75, L.height*0.18+t*25+t*t*42);
        piece.rotation=i+t*direction*3;
        piece.scale.set(Math.cos(t*7+i)*(0.5+(i%3)*0.3),0.7+(i%4)*0.15);
        piece.alpha=Math.min(1,(3.3-t)*2);
      }
    }

    if (this.settled) {
      this.fireworks.update(this.elapsedMs, dtSec, !this.reducedMotion, !this.reducedMotion);
      this.updateSparkles(L.scale);
      return;
    }

    const evalOpts = this.evalOptsScratch;
    evalOpts.milestoneFrom = opts.milestone?.from;
    evalOpts.milestoneTo = opts.milestone?.to;
    evalOpts.milestoneTotal = opts.milestone?.total;
    evalOpts.hasSecondaryCta = Boolean(opts.watchAdOffer);
    evalOpts.reducedMotion = this.reducedMotion;
    const st = evaluateEndCard(this.elapsedMs, evalOpts, this.evalStateScratch);

    this.scrim.alpha = st.scrimAlpha;
    this.fireworks.update(this.elapsedMs, dtSec, st.fireworksActive && !this.reducedMotion, st.fireworksSpawning);
    if (!this.preEndCardDone) {
      this.preEndCard?.update(this.elapsedMs, dtSec, this.reducedMotion);
      if (this.elapsedMs >= T.logoEndMs) this.preEndCardDone = true;
    }

    this.cardLayer.visible = st.active;
    if (!st.active) return;

    this.titleLine1.applyTiming(this.elapsedMs, T.titleStartMs, T.titleLetterStaggerMs, T.titleLetterPopMs, 2.0, this.reducedMotion);
    this.titleLine2.applyTiming(this.elapsedMs, T.titleStartMs, T.titleLetterStaggerMs, T.titleLetterPopMs, 2.0, this.reducedMotion);

    if (opts.stars !== undefined) {
      for (let i = 0; i < this.starNodes.length; i++) {
        const star = this.starNodes[i];
        const earned = i < opts.stars;
        const p = this.reducedMotion
          ? 1
          : segmentProgress(this.elapsedMs, T.starsStartMs + i * T.starStaggerMs, T.starPopMs);
        star.visible = p > 0;
        if (!star.visible) continue;
        const base = i === 1 ? 1.18 : 1;
        star.scale.set(base * (this.reducedMotion ? 1 : Math.max(0, easeOutBack(p, 2.0))));
        star.alpha = earned ? 1 : 0.28;
      }
    }

    const coinScale = L.scale;
    for (let i = 0; i < this.coinNodes.length; i++) {
      const coin = this.coinNodes[i];
      const [tx, ty] = SoftLaunchEndCard.COIN_TARGETS[i];
      const p = this.reducedMotion
        ? 1
        : segmentProgress(this.elapsedMs, SoftLaunchEndCard.COIN_START_MS[i], i === 8 ? 250 : 666);
      coin.visible = p > 0;
      if (!coin.visible) continue;
      const bounce = this.reducedMotion ? 1 : easeOutBounce(p);
      const dropStartY = (i === 8 ? -112 : -74) * coinScale;
      coin.position.set(tx * coinScale, dropStartY + (ty * coinScale - dropStartY) * bounce);
      coin.scale.set(this.coinBaseScales[i] * coinScale * (0.45 + 0.55 * easeOutCubic(p)));
      coin.alpha = clamp01(p * 3);
    }

    this.updateSparkles(coinScale);

    this.rewardText.visible = st.rewardScale > 0.01;
    this.rewardText.scale.set(st.rewardScale);
    this.rewardText.alpha = st.rewardAlpha;

    if (opts.milestone) {
      this.milestoneIconHost.visible = st.milestoneIconScale > 0.01;
      this.milestoneIconHost.scale.set(st.milestoneIconScale * (1 + st.milestonePulse * 0.14));
      this.milestoneGlow.visible = st.milestonePulse > 0.02;
      this.milestoneGlow.alpha = st.milestonePulse;

      const barVis = st.milestoneBarScaleX > 0.01;
      this.milestoneTrack.visible = barVis;
      this.milestoneFill.visible = barVis && st.milestoneFillFraction > 0;
      this.milestoneText.visible = st.milestoneBarScaleX > 0.6;
      this.milestoneTrack.scale.set(st.milestoneBarScaleX, 1);
      this.milestoneFill.scale.set(st.milestoneBarScaleX, 1);
      const label = opts.milestone.label ?? `${st.milestoneShownValue}/${opts.milestone.total}`;
      if (label !== this.lastMilestoneLabel) {
        this.lastMilestoneLabel = label;
        this.milestoneText.text = label;
      }

      if (Math.abs(st.milestoneFillFraction - this.lastFillDrawn) > 0.002) {
        this.lastFillDrawn = st.milestoneFillFraction;
        const innerW = Math.max(0, L.milestoneBarWidth * clamp01(st.milestoneFillFraction));
        const pad = 2;
        const fillH = Math.max(6, L.milestoneBarHeight - pad * 2);
        this.milestoneFill.clear();
        if (innerW > 2) {
          this.milestoneFill
            .roundRect(-L.milestoneBarWidth + pad, -fillH / 2, Math.max(fillH, innerW - pad * 2), fillH, fillH / 2)
            .fill(this.barFillGrad);
        }
      }
    }

    this.continueButton.setAnimatedScale(st.ctaScale);
    this.continueButton.setInteractive(st.ctaInteractive);

    if (opts.watchAdOffer) {
      this.watchAdButton.setAnimatedScale(st.secondaryCtaScale);
      this.watchAdButton.setInteractive(st.secondaryCtaInteractive);
    }

    if (this.elapsedMs >= T.settledMs) this.settled = true;
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onContinue = () => {};
    if (this.preEndCard && this.preEndCard !== this.slots.preEndCard) this.preEndCard.destroy?.();
    this.raysGradient.destroy();
    this.titleGrad.destroy();
    this.barFillGrad.destroy();
    this.crateGrad.destroy();
    this.milestoneGlowGrad.destroy();
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
