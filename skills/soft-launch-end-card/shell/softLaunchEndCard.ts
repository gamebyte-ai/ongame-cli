// ongame:soft-launch-end-card - written by the onGame soft-launch-end-card skill (apply.mjs). Change the skill, not this copy.
/** Standard soft-launch end card + theme-matched pre-end-card logo transition.
 *
 * Matches com.pg.slice reference choreography (v_332x520b & v_wro3lhza), extended with:
 *   - Non-overlapping letter kerning & two-line clearance across mobile and desktop viewports.
 *   - Theme-matched slap-impact splash FX (splash blotches, shockwave ring, radial flash, micro-shake,
 *     and pooled spreading particles) before staggered letter pop-in ("pıtır pıtır").
 *   - Crisp, deliberate exit animation (anticipation swell, whip-spin collapse, exit burst).
 *   - Multi-bounce stacking coin drop physics (gravity, 3-bounce restitution, impact squash-stretch,
 *     pile-clink reaction, bounce sparkle glints, and live coin counter tally).
 *
 * IMPORTANT (Visual Customization Rule):
 *   The primitive PIXI.Graphics shapes in this module are a motion-baseline fallback ONLY
 *   (matching the slice-end-card-demo motion reference), NEVER a visual target for real games.
 *   Real games MUST NEVER ship with primitive/assetless shapes. Pass the game's own forged assets
 *   (`logoArt`/`backplateTexture`, `splashTexture`/`particleTexture`, `cardFrame`, `coinTexture`,
 *   `starTexture`, `milestoneIcon`, `continueButtonTexture`/`watchAdButtonTexture`), custom NB3
 *   `fontFamily`, `palette`, and theme-matched `vfxTheme`/`mechanicVfx`.
 *
 * Every soft glow uses one shape with one FillGradient (skills/gradients/SKILL.md). Zero hot-path allocs.
 */
import * as PIXI from 'pixi.js';
import {
  COIN_STACK_LAYOUT,
  SOFT_LAUNCH_TIMING,
  clamp01,
  computeEndCardLayout,
  computeLetterLineLayout,
  computeTwoLineLogoMetrics,
  easeOutBack,
  easeOutCubic,
  evaluateCoinDrop,
  evaluateEndCard,
  evaluateLetterPop,
  evaluateLogoIntro,
  evaluateRewardTally,
  resolveSoftLaunchWinFlow,
  segmentProgress,
  softLaunchCtaLabelForFlow,
  type CoinDropState,
  type EndCardEvalOptions,
  type EndCardInsets,
  type EndCardLayout,
  type EndCardState,
  type LetterPopState,
  type LogoIntroState,
  type SoftLaunchWinFlowMode,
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
  /** Eight vivid Juicy Sort firework burst colours (src/view/party.ts). */
  fireworks: Object.freeze([0xff4a4f, 0xffc92e, 0x4b8bff, 0xff5fb0, 0xff9330, 0xb56bff, 0x7fdc3c, 0x3fe0d0] as const),
});

/** Juicy Sort praise word cycle (src/view/praise.ts). */
export const SOFT_LAUNCH_PRAISE_WORDS: readonly string[] = Object.freeze([
  'Amazing!', 'Awesome!', 'Great!', 'Wonderful!', 'Fantastic!', 'Beautiful!',
]);

/** Pick a deterministic praise word for a given 1-based level (level 1 -> "Amazing!"). */
export function pickSoftLaunchPraise(level: number): string {
  const idx = Math.max(0, Math.floor(level) - 1) % SOFT_LAUNCH_PRAISE_WORDS.length;
  return SOFT_LAUNCH_PRAISE_WORDS[idx];
}

/** Built-in juicy slap/spread VFX themes tailored to the game's core mechanic. */
export type LogoVfxTheme = 'splash' | 'slash' | 'shatter' | 'pop' | 'drift';

export interface MechanicVfxEvent {
  phase: 'first-pass' | 'second-pass' | 'settle' | 'exit';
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
  /** Primary impact splash / particle color (falls back to slashColor). */
  splashColor?: number;
  /** Secondary particle / shockwave accent color. */
  accentColor?: number;
  /** Legacy alias for sweep/splash color. */
  slashColor?: number;
}

export interface DimensionalLogoOptions {
  /** First line of the game title (e.g. "DRIP" or "SLICE"). */
  topWord: string;
  /** Optional second line of the game title (e.g. "WAY" or "AWAY"). */
  bottomWord?: string;
  /** Optional pre-rendered game logo art centred on (0, 0); shown instead of letter-by-letter text if provided. */
  logoArt?: PIXI.Container;
  /** Forged game-specific backplate/crest texture replacing the primitive fallback shape. */
  backplateTexture?: PIXI.Texture;
  /** Forged game-specific splash/burst texture used for radial slap-impact lobes. */
  splashTexture?: PIXI.Texture;
  /** Forged game-specific particle texture used for spreading slap & exit particles. */
  particleTexture?: PIXI.Texture;
  /** Game's custom NB3/display font family (defaults to SOFT_LAUNCH_FONT). */
  fontFamily?: string;
  /** Theme-matched slap impact + spreading particle FX preset (default: 'splash'). */
  vfxTheme?: LogoVfxTheme;
  palette?: DimensionalLogoPalette;
  /** Optional extra game-specific core-mechanic VFX callback invoked during splash, sweeps, settle, and exit. */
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

export interface SoftLaunchEndCardPalette {
  scrim?: number;
  goldTop?: number;
  goldMid?: number;
  goldDeep?: number;
  titleOutline?: number;
  titleShadow?: number;
  greenTop?: number;
  greenDeep?: number;
  greenLip?: number;
  blueTop?: number;
  blueDeep?: number;
  blueLip?: number;
  barRim?: number;
  barTrack?: number;
  crateTop?: number;
  crateDeep?: number;
  white?: number;
}

export interface SoftLaunchEndCardSlots {
  /** Game's custom NB3/display font family used across title, counters, and buttons. */
  fontFamily?: string;
  /** Game-specific palette overrides for scrim, title, buttons, and milestone bar. */
  palette?: SoftLaunchEndCardPalette;
  /** Game-owned forged ribbon/panel frame centred on (0, 0), rendered behind the end-card contents. */
  cardFrame?: PIXI.Container;
  /** Game-owned forged coin texture used for every bouncing/stacking coin. */
  coinTexture?: PIXI.Texture;
  /** Game-owned forged earned-star texture (replaces primitive fallback star). */
  starTexture?: PIXI.Texture;
  /** Optional game-owned forged unearned-star texture. */
  emptyStarTexture?: PIXI.Texture;
  /** Game-owned forged primary CTA button texture (replaces primitive fallback pill). */
  continueButtonTexture?: PIXI.Texture;
  /** Game-owned forged rewarded-ad CTA button texture (replaces primitive fallback pill). */
  watchAdButtonTexture?: PIXI.Texture;
  /** Forged video icon on the rewarded-ad button. Defaults to a drawn one. */
  adIconTexture?: PIXI.Texture;
  /** Game-owned forged milestone reward icon/crate centred on (0, 0). */
  milestoneIcon?: PIXI.Container;
  /** Game-specific pre-end-card logo transition. Defaults to DimensionalLogoIntro using `logo`. */
  preEndCard?: PreEndCardTransition;
}

export interface SoftLaunchHudCoinTarget {
  /** Target X in end-card coordinates (top-left HUD coin pill center). */
  x: number;
  /** Target Y in end-card coordinates (top-left HUD coin pill center). */
  y: number;
  /** Optional HUD coin pill container to scale-punch on every coin arrival. */
  chip?: PIXI.Container;
}

export interface SoftLaunchEndCardOptions {
  level: number;
  rewardCoins: number;
  /** Override top title line (default: `Level ${level}`). */
  titleLine1?: string;
  /** Override bottom title line (default: "Completed"). */
  titleLine2?: string;
  /** Override CTA text (default: "Continue" while the lobby is closed, "Claim" after, per Cube Land flow). */
  continueLabel?: string;
  /** Post-win flow override ('direct-next' while the lobby is closed, 'claim-to-home' after). */
  flowMode?: SoftLaunchWinFlowMode;
  /** Override the early direct-next threshold (default: SOFT_LAUNCH_DIRECT_NEXT_UNTIL_LEVEL). */
  directNextUntilLevel?: number;
  /** Star display on win: defaults to 3 bright earned stars (never partial 1-2 stars on win). Pass 0 to hide stars. */
  stars?: 0 | 1 | 2 | 3;
  /** Optional milestone progress bar (e.g. `{ from: 8, to: 9, total: 10 }`). */
  milestone?: MilestoneProgress;
  /** Optional rewarded-ad multiplier button (shown only when the game's 2X rule activates it). */
  watchAdOffer?: WatchAdOffer;
  /** Optional logo configuration when using the built-in DimensionalLogoIntro. */
  logo?: DimensionalLogoOptions;
  /** Separate Phase 1 pre-end-card animated celebration interstitial (default: "Amazing!"; pass false to hide). */
  celebrationShout?: string | false;
  /** Optional top-left HUD coin pill target: flies pooled coins with sparkles, pitir-pitir SFX, and HUD punch on CTA tap. */
  hudCoinTarget?: SoftLaunchHudCoinTarget;
  /** Rapid pitir-pitir collect SFX callback fired on each flying coin launch and HUD pill impact. */
  onCoinFlySfx?: (cue: 'coin-count-chime' | 'coin-hit-hud', index: number, total: number) => void;
  /** Called on each coin arrival at the HUD coin pill (e.g. to tick the displayed coin balance). */
  onHudCoinImpact?: (index: number, total: number) => void;
  /** Start in reduced-motion mode. */
  reducedMotion?: boolean;
}

interface ResolvedSoftLaunchPalette extends Required<SoftLaunchEndCardPalette> {
  readonly fireworks: readonly number[];
}

function resolvePalette(overrides?: SoftLaunchEndCardPalette): ResolvedSoftLaunchPalette {
  if (!overrides) return SOFT_LAUNCH_PALETTE;
  return {
    scrim: overrides.scrim ?? SOFT_LAUNCH_PALETTE.scrim,
    goldTop: overrides.goldTop ?? SOFT_LAUNCH_PALETTE.goldTop,
    goldMid: overrides.goldMid ?? SOFT_LAUNCH_PALETTE.goldMid,
    goldDeep: overrides.goldDeep ?? SOFT_LAUNCH_PALETTE.goldDeep,
    titleOutline: overrides.titleOutline ?? SOFT_LAUNCH_PALETTE.titleOutline,
    titleShadow: overrides.titleShadow ?? SOFT_LAUNCH_PALETTE.titleShadow,
    greenTop: overrides.greenTop ?? SOFT_LAUNCH_PALETTE.greenTop,
    greenDeep: overrides.greenDeep ?? SOFT_LAUNCH_PALETTE.greenDeep,
    greenLip: overrides.greenLip ?? SOFT_LAUNCH_PALETTE.greenLip,
    blueTop: overrides.blueTop ?? SOFT_LAUNCH_PALETTE.blueTop,
    blueDeep: overrides.blueDeep ?? SOFT_LAUNCH_PALETTE.blueDeep,
    blueLip: overrides.blueLip ?? SOFT_LAUNCH_PALETTE.blueLip,
    barRim: overrides.barRim ?? SOFT_LAUNCH_PALETTE.barRim,
    barTrack: overrides.barTrack ?? SOFT_LAUNCH_PALETTE.barTrack,
    crateTop: overrides.crateTop ?? SOFT_LAUNCH_PALETTE.crateTop,
    crateDeep: overrides.crateDeep ?? SOFT_LAUNCH_PALETTE.crateDeep,
    white: overrides.white ?? SOFT_LAUNCH_PALETTE.white,
    fireworks: SOFT_LAUNCH_PALETTE.fireworks,
  };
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

function createFittedSprite(texture: PIXI.Texture, maxW: number, maxH: number): { sprite: PIXI.Sprite; baseScale: number } {
  const sprite = new PIXI.Sprite(texture);
  sprite.anchor.set(0.5);
  fitToBox(sprite, maxW, maxH);
  return { sprite, baseScale: sprite.scale.x };
}

/** The offer's own label, else "CLAIM 2X" at its multiplier. The video icon on the button says that an ad plays. */
export function normalizeWatchAdLabel(offer: WatchAdOffer): string {
  return offer.label?.trim() || `CLAIM ${offer.multiplier ?? 2}X`;
}

/** A single line of individually-animated characters with guaranteed non-overlapping kerning. */
class LetterPopLine extends PIXI.Container {
  private readonly chars: PIXI.Text[] = [];
  private readonly baseX: number[] = [];
  private readonly scratch: LetterPopState = { visible: false, scale: 0, alpha: 0, offsetY: 0, rotation: 0 };
  private totalWidth = 0;
  private settled = false;

  public setLine(
    text: string,
    fontSize: number,
    fill: number | PIXI.FillGradient,
    strokeColor: number,
    shadowColor: number,
    maxWidth = Infinity,
    fontFamily: string = SOFT_LAUNCH_FONT,
  ): void {
    this.settled = false;
    for (const c of this.chars) c.destroy();
    this.chars.length = 0;
    this.baseX.length = 0;
    this.removeChildren();

    const strokeWidth = Math.max(3, Math.round(fontSize * 0.16));
    const style: PIXI.TextStyleOptions = {
      fontFamily,
      fontSize,
      fontWeight: '900',
      fill,
      stroke: { color: strokeColor, width: strokeWidth, join: 'round' },
      dropShadow: {
        color: shadowColor,
        alpha: 0.7,
        distance: Math.max(2, Math.round(fontSize * 0.08)),
        angle: Math.PI / 2,
        blur: 0,
      },
    };

    const measuredWidths: number[] = [];
    for (const ch of text) {
      const node = new PIXI.Text({ text: ch, style });
      node.anchor.set(0.5);
      measuredWidths.push(node.width);
      this.chars.push(node);
      this.addChild(node);
    }

    const layout = computeLetterLineLayout(text, measuredWidths, fontSize, strokeWidth, maxWidth);
    this.totalWidth = layout.totalWidth;
    this.scale.set(layout.fitScale);

    for (let i = 0; i < this.chars.length; i++) {
      const cx = layout.offsets[i];
      this.baseX.push(cx);
      this.chars[i].position.set(cx, 0);
    }
  }

  public fitToWidth(maxWidth: number, baseScale = 1): void {
    const scale = this.totalWidth <= 0 || !Number.isFinite(maxWidth) || maxWidth <= 0
      ? baseScale
      : Math.min(baseScale, maxWidth / this.totalWidth);
    this.scale.set(scale);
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

/** Glossy 3D pill CTA button with press feedback, optional forged texture, and >= 44 px mobile hit area. */
const AD_ICON_W = 28;

/** Video icon centred on (0, 0): the mark of a button that plays a rewarded ad. */
function drawAdIcon(ink: number): PIXI.Graphics {
  return new PIXI.Graphics()
    .roundRect(-AD_ICON_W / 2, -11, AD_ICON_W, 22, 6).fill(0xffffff).stroke({ width: 2, color: ink })
    .poly([-4, -6, 6, 0, -4, 6]).fill(ink);
}

class GlossyPillButton extends PIXI.Container {
  public onPress: () => void = () => {};
  private readonly face: PIXI.Graphics | null;
  private readonly faceSprite: PIXI.Sprite | null;
  private readonly caption: PIXI.Text;
  private readonly fillGrad: PIXI.FillGradient | null;
  private readonly lipColor: number;
  private readonly adIcon?: PIXI.Container;
  private baseScale = 1;
  private buttonWidth = 0;

  public constructor(
    label: string,
    kind: 'green' | 'blue',
    opts: {
      texture?: PIXI.Texture;
      fontFamily?: string;
      topColor?: number;
      deepColor?: number;
      lipColor?: number;
      textColor?: number;
      /** Marks a button that plays a rewarded ad: `true` draws the video icon, a texture replaces it. */
      adIcon?: true | PIXI.Texture;
    } = {},
  ) {
    super();
    this.label = `soft-launch-btn-${kind}`;
    const top = opts.topColor ?? (kind === 'green' ? SOFT_LAUNCH_PALETTE.greenTop : SOFT_LAUNCH_PALETTE.blueTop);
    const deep = opts.deepColor ?? (kind === 'green' ? SOFT_LAUNCH_PALETTE.greenDeep : SOFT_LAUNCH_PALETTE.blueDeep);
    this.lipColor = opts.lipColor ?? (kind === 'green' ? SOFT_LAUNCH_PALETTE.greenLip : SOFT_LAUNCH_PALETTE.blueLip);
    this.caption = new PIXI.Text({
      text: label,
      style: {
        fontFamily: opts.fontFamily ?? SOFT_LAUNCH_FONT,
        fontSize: 28,
        fontWeight: '900',
        fill: opts.textColor ?? SOFT_LAUNCH_PALETTE.white,
        stroke: { color: this.lipColor, width: 4, join: 'round' },
      },
    });
    this.caption.anchor.set(0.5);
    if (opts.texture) {
      this.face = null;
      this.fillGrad = null;
      this.faceSprite = new PIXI.Sprite(opts.texture);
      this.faceSprite.anchor.set(0.5);
      this.addChild(this.faceSprite, this.caption);
    } else {
      this.face = new PIXI.Graphics();
      this.fillGrad = makeVerticalGradient(top, deep);
      this.faceSprite = null;
      this.addChild(this.face, this.caption);
    }
    if (opts.adIcon) {
      this.adIcon = opts.adIcon === true ? drawAdIcon(this.lipColor) : createFittedSprite(opts.adIcon, AD_ICON_W, AD_ICON_W).sprite;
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
    if (this.faceSprite) {
      this.faceSprite.width = w;
      this.faceSprite.height = h;
    } else if (this.face && this.fillGrad) {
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
    }

    const fontSize = Math.round(Math.max(18, Math.min(30, h * 0.44)));
    this.caption.style.fontSize = fontSize;
    this.fitCaption();
    this.caption.y = this.faceSprite ? 0 : -lip / 2;
    if (this.adIcon) this.adIcon.y = this.caption.y;
    const hitH = Math.max(44, h);
    this.hitArea = new PIXI.Rectangle(-w / 2, -hitH / 2, w, hitH);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPress = () => {};
    this.fillGrad?.destroy();
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}

const FW_TRAIL_SEG = 8;
const FW_TRAIL_STEP = 0.042;
const FW_WILLOW_GOLD = 0xffc65a;
const FW_ROCKET_HEAD = 0xffe2a0;

interface FireworkRocket {
  active: boolean;
  x0: number; y0: number; x1: number; y1: number; bend: number;
  t: number; dur: number; willow: boolean; seed: number;
  pts: number[];
  ptCount: number;
  sample: number;
}

interface FireworkStar {
  active: boolean;
  x: number; y: number; vx: number; vy: number;
  drag: number; gravity: number;
  t: number; life: number; size: number; color: number;
  pts: number[];
  ptCount: number;
  sample: number;
}

interface FireworkGlint {
  active: boolean;
  x: number; y: number; t: number; life: number; size: number; rot: number; color: number;
}

interface FireworkFlash {
  active: boolean;
  g: PIXI.Graphics;
  t: number; life: number; maxScale: number;
}

function fwRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Pooled Juicy Sort fireworks behind the logo intro and end card: curved climbing rockets,
 *  24-star multi-color bursts, 20-star golden willow bursts, 8-segment tapered trails,
 *  single-shape radial FillGradient flash halos, and 4-point glints (zero per-frame alloc). */
export class CelebratoryFireworks extends PIXI.Container {
  private readonly trailsG = new PIXI.Graphics();
  private readonly sparksG = new PIXI.Graphics();
  private readonly flashLayer = new PIXI.Container();
  private readonly rockets: FireworkRocket[] = [];
  private readonly stars: FireworkStar[] = [];
  private readonly glints: FireworkGlint[] = [];
  private readonly flashes: FireworkFlash[] = [];
  private readonly flashGrads: PIXI.FillGradient[] = [];
  private readonly willowFlashGrad: PIXI.FillGradient;
  private readonly strokeStyle = { width: 1, color: 0xffffff, alpha: 1, cap: 'round' as const };
  private readonly fillStyle = { color: 0xffffff, alpha: 1 };
  private nextSpawnMs: number = SOFT_LAUNCH_TIMING.fireworkStartMs;
  private spawnIndex = 0;
  private widthPx = 390;
  private heightPx = 844;
  private dirty = false;

  private static readonly MAX_ROCKETS = 6;
  private static readonly MAX_STARS = 160;
  private static readonly MAX_GLINTS = 36;
  private static readonly MAX_FLASHES = 6;

  public constructor() {
    super();
    this.label = 'soft-launch-fireworks';
    for (const hex of SOFT_LAUNCH_PALETTE.fireworks) {
      this.flashGrads.push(makeRadialGlow(hexToRgbString(hex), 0.72));
    }
    this.willowFlashGrad = makeRadialGlow(hexToRgbString(FW_WILLOW_GOLD), 0.78);

    for (let i = 0; i < CelebratoryFireworks.MAX_ROCKETS; i++) {
      this.rockets.push({
        active: false, x0: 0, y0: 0, x1: 0, y1: 0, bend: 0,
        t: 0, dur: 0.58, willow: false, seed: 0,
        pts: new Array<number>(FW_TRAIL_SEG * 2).fill(0),
        ptCount: 0, sample: 0,
      });
    }
    for (let i = 0; i < CelebratoryFireworks.MAX_STARS; i++) {
      this.stars.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, drag: 0.94, gravity: 160,
        t: 0, life: 1, size: 3, color: FW_WILLOW_GOLD,
        pts: new Array<number>(FW_TRAIL_SEG * 2).fill(0),
        ptCount: 0, sample: 0,
      });
    }
    for (let i = 0; i < CelebratoryFireworks.MAX_GLINTS; i++) {
      this.glints.push({ active: false, x: 0, y: 0, t: 0, life: 0.45, size: 8, rot: 0, color: 0xffffff });
    }
    for (let i = 0; i < CelebratoryFireworks.MAX_FLASHES; i++) {
      const g = new PIXI.Graphics().circle(0, 0, 62).fill(this.flashGrads[i % this.flashGrads.length]);
      g.visible = false;
      this.flashLayer.addChild(g);
      this.flashes.push({ active: false, g, t: 0, life: 0.32, maxScale: 1.5 });
    }
    this.addChild(this.flashLayer, this.trailsG, this.sparksG);
  }

  public resize(width: number, height: number): void {
    this.widthPx = width;
    this.heightPx = height;
  }

  public reset(): void {
    this.nextSpawnMs = SOFT_LAUNCH_TIMING.fireworkStartMs;
    this.spawnIndex = 0;
    for (const r of this.rockets) { r.active = false; r.ptCount = 0; }
    for (const s of this.stars) { s.active = false; s.ptCount = 0; }
    for (const g of this.glints) g.active = false;
    for (const f of this.flashes) { f.active = false; f.g.visible = false; }
    if (this.dirty) {
      this.trailsG.clear();
      this.sparksG.clear();
      this.dirty = false;
    }
  }

  private pushTrail(pts: number[], ptCount: number, x: number, y: number): number {
    const cap = FW_TRAIL_SEG;
    if (ptCount < cap) {
      pts[ptCount * 2] = x;
      pts[ptCount * 2 + 1] = y;
      return ptCount + 1;
    }
    for (let i = 0; i < (cap - 1) * 2; i++) pts[i] = pts[i + 2];
    pts[(cap - 1) * 2] = x;
    pts[(cap - 1) * 2 + 1] = y;
    return cap;
  }

  private launchRocket(elapsedMs: number): void {
    let slot: FireworkRocket | null = null;
    for (let i = 0; i < this.rockets.length; i++) {
      if (!this.rockets[i].active) { slot = this.rockets[i]; break; }
    }
    if (!slot) return;
    const idx = this.spawnIndex++;
    const r1 = fwRand(idx * 3.1 + 1);
    const r2 = fwRand(idx * 5.7 + 2);
    const r3 = fwRand(idx * 7.3 + 3);
    const normX = 0.16 + ((idx * 0.31 + r1 * 0.18) % 0.68);
    const normY = elapsedMs < SOFT_LAUNCH_TIMING.logoEndMs
      ? 0.22 + ((idx * 0.17 + r2 * 0.14) % 0.24)
      : 0.14 + ((idx * 0.23 + r2 * 0.18) % 0.34);
    const x1 = this.widthPx * normX;
    const y1 = this.heightPx * normY;
    const x0 = x1 + (r3 - 0.5) * this.widthPx * 0.18;
    const y0 = this.heightPx * 0.94;
    slot.active = true;
    slot.x0 = x0;
    slot.y0 = y0;
    slot.x1 = x1;
    slot.y1 = y1;
    slot.bend = (r1 - 0.5) * 44;
    slot.t = 0;
    slot.dur = 0.52 + r2 * 0.14;
    slot.willow = (idx % 3) === 2;
    slot.seed = idx * 41 + 7;
    slot.ptCount = 1;
    slot.pts[0] = x0;
    slot.pts[1] = y0;
    slot.sample = 0;
  }

  private detonate(cx: number, cy: number, willow: boolean, seed: number): void {
    const tones = SOFT_LAUNCH_PALETTE.fireworks;
    const primaryIdx = Math.abs(seed) % tones.length;
    const secondaryIdx = (primaryIdx + 2) % tones.length;
    const accentIdx = (primaryIdx + 5) % tones.length;

    // Pooled single-shape radial FillGradient burst flash.
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i];
      if (!f.active) {
        f.active = true;
        f.t = 0;
        f.life = willow ? 0.38 : 0.3;
        f.maxScale = willow ? 1.65 : 1.45;
        f.g.clear().circle(0, 0, 62).fill(willow ? this.willowFlashGrad : this.flashGrads[primaryIdx]);
        f.g.position.set(cx, cy);
        f.g.scale.set(0.28);
        f.g.alpha = 0.92;
        f.g.visible = true;
        break;
      }
    }

    const count = willow ? 20 : 24;
    const baseSpeed = Math.max(125, Math.min(230, this.widthPx * 0.42));
    let spawned = 0;
    for (let i = 0; i < this.stars.length && spawned < count; i++) {
      const st = this.stars[i];
      if (st.active) continue;
      const a = (spawned / count) * Math.PI * 2 + (fwRand(seed + spawned * 1.7) - 0.5) * 0.18;
      const spd = baseSpeed * (willow ? 0.55 + fwRand(seed + spawned * 2.3) * 0.45 : 0.65 + fwRand(seed + spawned * 2.3) * 0.55);
      st.active = true;
      st.x = cx;
      st.y = cy;
      st.vx = Math.cos(a) * spd;
      st.vy = Math.sin(a) * spd - (willow ? 26 : 16);
      st.drag = willow ? 0.962 : 0.94;
      st.gravity = willow ? 255 : 165;
      st.t = 0;
      st.life = willow ? 1.25 + fwRand(seed + spawned * 3.1) * 0.55 : 0.88 + fwRand(seed + spawned * 3.1) * 0.44;
      st.size = willow ? 2.6 + fwRand(seed + spawned * 4.3) * 1.1 : 2.8 + fwRand(seed + spawned * 4.3) * 1.4;
      st.color = willow
        ? FW_WILLOW_GOLD
        : spawned % 5 === 0
          ? tones[accentIdx]
          : spawned % 2 === 0
            ? tones[primaryIdx]
            : tones[secondaryIdx];
      st.ptCount = 1;
      st.pts[0] = cx;
      st.pts[1] = cy;
      st.sample = 0;
      spawned++;
    }

    let glintCount = 0;
    for (let i = 0; i < this.glints.length && glintCount < 6; i++) {
      const gl = this.glints[i];
      if (gl.active) continue;
      const a = (glintCount / 6) * Math.PI * 2 + 0.35;
      const dist = 16 + fwRand(seed + glintCount * 5.1) * 34;
      gl.active = true;
      gl.x = cx + Math.cos(a) * dist;
      gl.y = cy + Math.sin(a) * dist;
      gl.t = 0;
      gl.life = 0.36 + fwRand(seed + glintCount * 6.7) * 0.24;
      gl.size = 6 + fwRand(seed + glintCount * 7.9) * 5;
      gl.rot = a;
      gl.color = willow ? 0xfff2c2 : tones[primaryIdx];
      glintCount++;
    }
  }

  public update(elapsedMs: number, dtSec: number, enabled: boolean, spawning: boolean): void {
    this.visible = enabled;
    if (!enabled) return;

    const dt = Math.max(0, Math.min(0.05, dtSec));
    if (spawning && elapsedMs >= this.nextSpawnMs) {
      if (this.spawnIndex === 0) {
        // Immediate opening burst so fireworks read on frame 1 alongside climbing rockets.
        this.detonate(this.widthPx * 0.28, this.heightPx * 0.24, false, 11);
      }
      this.launchRocket(elapsedMs);
      this.nextSpawnMs = elapsedMs + SOFT_LAUNCH_TIMING.fireworkIntervalMs;
    }

    // Update burst flash halos.
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i];
      if (!f.active) continue;
      f.t += dt;
      const p = f.t / f.life;
      if (p >= 1) {
        f.active = false;
        f.g.visible = false;
        continue;
      }
      f.g.scale.set(0.28 + easeOutCubic(p) * f.maxScale);
      f.g.alpha = (1 - p) * 0.88;
    }

    // Update climbing rockets.
    for (let i = 0; i < this.rockets.length; i++) {
      const r = this.rockets[i];
      if (!r.active) continue;
      r.t += dt;
      const p = clamp01(r.t / r.dur);
      const u = 1 - p;
      const mx = (r.x0 + r.x1) * 0.5 + r.bend;
      const my = (r.y0 + r.y1) * 0.5 - 24;
      const x = u * u * r.x0 + 2 * u * p * mx + p * p * r.x1;
      const y = u * u * r.y0 + 2 * u * p * my + p * p * r.y1;
      r.sample += dt;
      if (r.sample >= FW_TRAIL_STEP || r.ptCount < 2) {
        r.sample = 0;
        r.ptCount = this.pushTrail(r.pts, r.ptCount, x, y);
      } else {
        const last = (r.ptCount - 1) * 2;
        r.pts[last] = x;
        r.pts[last + 1] = y;
      }
      if (p >= 1) {
        r.active = false;
        this.detonate(r.x1, r.y1, r.willow, r.seed);
      }
    }

    // Update burst stars (hoist loop-invariant drag damping).
    const dragStep = dt * 60;
    const dampWillow = Math.pow(0.962, dragStep);
    const dampNormal = Math.pow(0.94, dragStep);
    let anyDrawn = false;
    for (let i = 0; i < this.rockets.length; i++) {
      if (this.rockets[i].active && this.rockets[i].ptCount >= 2) { anyDrawn = true; break; }
    }
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      if (!st.active) continue;
      st.t += dt;
      if (st.t >= st.life) {
        st.active = false;
        continue;
      }
      const d = st.drag === 0.962 ? dampWillow : dampNormal;
      st.vx *= d;
      st.vy = st.vy * d + st.gravity * dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.sample += dt;
      if (st.sample >= FW_TRAIL_STEP) {
        st.sample = 0;
        st.ptCount = this.pushTrail(st.pts, st.ptCount, st.x, st.y);
      }
      anyDrawn = true;
    }

    // Update 4-point glints.
    for (let i = 0; i < this.glints.length; i++) {
      const gl = this.glints[i];
      if (!gl.active) continue;
      gl.t += dt;
      if (gl.t >= gl.life) gl.active = false;
      else anyDrawn = true;
    }

    if (!anyDrawn) {
      if (this.dirty) {
        this.trailsG.clear();
        this.sparksG.clear();
        this.dirty = false;
      }
      return;
    }

    // Render trails & sparks in two batched passes.
    this.trailsG.clear();
    this.sparksG.clear();
    this.dirty = true;
    const stStyle = this.strokeStyle;
    const flStyle = this.fillStyle;

    for (let i = 0; i < this.rockets.length; i++) {
      const r = this.rockets[i];
      if (!r.active || r.ptCount < 2) continue;
      this.strokeTrail(r.pts, r.ptCount, 1.2, 2.4, FW_WILLOW_GOLD, 0.72);
      const hx = r.pts[(r.ptCount - 1) * 2];
      const hy = r.pts[(r.ptCount - 1) * 2 + 1];
      flStyle.color = FW_ROCKET_HEAD; flStyle.alpha = 0.95;
      this.sparksG.circle(hx, hy, 3.2).fill(flStyle);
    }

    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      if (!st.active) continue;
      const p = st.t / st.life;
      const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      this.strokeTrail(st.pts, st.ptCount, 0.9, st.size * 0.78, st.color, alpha * 0.72);
      if (st.ptCount >= 1) {
        const lx = st.pts[(st.ptCount - 1) * 2];
        const ly = st.pts[(st.ptCount - 1) * 2 + 1];
        stStyle.width = st.size * 0.9; stStyle.color = st.color; stStyle.alpha = alpha * 0.85;
        this.trailsG.moveTo(lx, ly).lineTo(st.x, st.y).stroke(stStyle);
      }
      flStyle.color = st.color; flStyle.alpha = alpha;
      this.sparksG.circle(st.x, st.y, st.size * (1 - p * 0.35)).fill(flStyle);
      flStyle.color = 0xffffff; flStyle.alpha = alpha * 0.9;
      this.sparksG.circle(st.x, st.y, st.size * 0.45).fill(flStyle);
    }

    for (let i = 0; i < this.glints.length; i++) {
      const gl = this.glints[i];
      if (!gl.active) continue;
      const p = gl.t / gl.life;
      const s = Math.sin(p * Math.PI);
      const r = gl.size * (0.4 + s * 0.8);
      flStyle.color = gl.color; flStyle.alpha = s * 0.92;
      this.sparksG.star(gl.x, gl.y, 4, r, r * 0.28, gl.rot + p * 0.7).fill(flStyle);
    }
  }

  private strokeTrail(pts: number[], ptCount: number, minW: number, spanW: number, color: number, maxAlpha: number): void {
    const st = this.strokeStyle;
    st.color = color;
    for (let k = 1; k < ptCount; k++) {
      const frac = k / ptCount;
      st.width = minW + frac * spanW;
      st.alpha = maxAlpha * frac;
      this.trailsG.moveTo(pts[(k - 1) * 2], pts[(k - 1) * 2 + 1]).lineTo(pts[k * 2], pts[k * 2 + 1]).stroke(st);
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    for (const f of this.flashGrads) f.destroy();
    this.willowFlashGrad.destroy();
    super.destroy(options ?? { children: true });
  }
}

/** Juicy Sort arched glossy praise shout ("Amazing!", "Awesome!", ...) with staggered
 *  letter jump-in, squash-stretch settle, idle float/sway, breathing halo, and shine sweep. */
export class CelebrationShoutBanner extends PIXI.Container {
  private readonly halo = new PIXI.Graphics();
  private readonly wordLayer = new PIXI.Container();
  private readonly glint = new PIXI.Graphics();
  private readonly haloGrad: PIXI.FillGradient;
  private readonly textGrad: PIXI.FillGradient;
  private readonly chars: PIXI.Text[] = [];
  private readonly charWidths: number[] = [];
  private readonly charBaseX: number[] = [];
  private readonly charBaseY: number[] = [];
  private readonly charBaseRot: number[] = [];
  private readonly popScratch = { visible: false, scale: 0, alpha: 0, offsetY: 0, rotation: 0 };
  private activeLen = 0;
  private wordSpan = 160;
  private lastText = '';
  private lastFontSize = 0;
  private lastMaxWidth = 0;
  private lettersSettled = false;
  private lastReduced = false;

  private static readonly MAX_CHARS = 16;
  private static readonly LETTER_STAGGER_MS = 32;
  private static readonly LETTER_POP_MS = 280;

  public constructor(fontFamily: string) {
    super();
    this.label = 'soft-launch-celebration-shout';
    this.haloGrad = makeRadialGlow('255, 224, 118', 0.56);
    this.textGrad = new PIXI.FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: 0xfff8b8 },
        { offset: 0.48, color: 0xffcf3f },
        { offset: 1, color: 0xff7b1c },
      ],
    });
    this.halo.ellipse(0, 0, 128, 44).fill(this.haloGrad);
    this.glint.star(0, 0, 4, 13, 3.6, Math.PI * 0.25).fill({ color: 0xffffff, alpha: 0.92 });
    this.glint.visible = false;

    for (let i = 0; i < CelebrationShoutBanner.MAX_CHARS; i++) {
      const ch = new PIXI.Text({
        text: '',
        style: {
          fontFamily,
          fontSize: 40,
          fontWeight: '900',
          fill: this.textGrad,
          stroke: { color: 0x6b2508, width: 6, join: 'round' },
          dropShadow: { color: 0x3a1204, alpha: 0.72, angle: Math.PI / 2, distance: 4, blur: 1 },
        },
      });
      ch.anchor.set(0.5);
      ch.visible = false;
      this.chars.push(ch);
      this.charWidths.push(0);
      this.charBaseX.push(0);
      this.charBaseY.push(0);
      this.charBaseRot.push(0);
      this.wordLayer.addChild(ch);
    }

    this.addChild(this.halo, this.wordLayer, this.glint);
    this.visible = false;
  }

  public configure(text: string | false, fontSize: number, maxWidth: number): void {
    const clean = text === false ? '' : text.trim();
    if (!clean) {
      this.activeLen = 0;
      this.lastText = '';
      this.visible = false;
      return;
    }
    if (clean === this.lastText && fontSize === this.lastFontSize && maxWidth === this.lastMaxWidth) return;
    const glyphs = Array.from(clean).slice(0, CelebrationShoutBanner.MAX_CHARS);
    const rasterChanged = clean !== this.lastText || fontSize !== this.lastFontSize;
    this.lastText = clean;
    this.lastFontSize = fontSize;
    this.lastMaxWidth = maxWidth;
    this.activeLen = glyphs.length;
    this.lettersSettled = false;

    const widths: number[] = [];
    if (rasterChanged) {
      const strokeW = Math.max(4, Math.round(fontSize * 0.15));
      for (let i = 0; i < glyphs.length; i++) {
        const node = this.chars[i];
        node.text = glyphs[i];
        node.style.fontSize = fontSize;
        node.style.stroke = { color: 0x6b2508, width: strokeW, join: 'round' };
        const w = glyphs[i] === ' ' ? fontSize * 0.32 : Math.max(fontSize * 0.36, node.width);
        this.charWidths[i] = w;
        widths.push(w);
      }
      for (let i = glyphs.length; i < this.chars.length; i++) {
        this.chars[i].visible = false;
      }
    } else {
      for (let i = 0; i < glyphs.length; i++) widths.push(this.charWidths[i]);
    }
    const layout = computeLetterLineLayout(glyphs.join(''), widths, fontSize, Math.round(fontSize * 0.14), maxWidth);
    const archR = Math.max(240, layout.totalWidth * 1.45);
    this.wordSpan = Math.max(80, layout.totalWidth * layout.fitScale);
    for (let i = 0; i < glyphs.length; i++) {
      const ox = layout.offsets[i] * layout.fitScale;
      const theta = ox / archR;
      const bx = Math.sin(theta) * archR;
      const by = (1 - Math.cos(theta)) * archR * 0.72;
      this.charBaseX[i] = bx;
      this.charBaseY[i] = by;
      this.charBaseRot[i] = theta * 0.65;
      const node = this.chars[i];
      node.position.set(bx, by);
      node.rotation = this.charBaseRot[i];
      node.scale.set(layout.fitScale);
    }
    this.halo.scale.set(Math.max(0.75, (this.wordSpan + 70) / 256), Math.max(0.7, fontSize / 40));
  }

  public update(
    elapsedMs: number,
    startMs: number,
    active: boolean,
    reducedMotion: boolean,
    exitStartMs?: number,
    exitEndMs?: number,
  ): void {
    if (!active || this.activeLen === 0) {
      this.visible = false;
      this.alpha = 1;
      this.scale.set(1);
      this.lettersSettled = false;
      return;
    }
    const localMs = elapsedMs - startMs;
    if (!reducedMotion && localMs < 0) {
      this.visible = false;
      this.lettersSettled = false;
      return;
    }
    const hasExit = !reducedMotion && exitStartMs !== undefined && exitEndMs !== undefined && exitEndMs > exitStartMs;
    if (hasExit && elapsedMs >= exitEndMs) {
      this.visible = false;
      this.alpha = 1;
      this.scale.set(1);
      return;
    }
    const ep = hasExit && elapsedMs > exitStartMs
      ? segmentProgress(elapsedMs, exitStartMs, exitEndMs - exitStartMs)
      : 0;
    this.alpha = 1 - ep;
    this.scale.set(1 + 0.14 * ep);
    if (reducedMotion !== this.lastReduced) {
      this.lastReduced = reducedMotion;
      this.lettersSettled = false;
    }
    this.visible = true;
    const tSec = Math.max(0, localMs) * 0.001;
    const idleFloat = reducedMotion ? 0 : Math.sin(tSec * 2.2) * 3.2;
    const idleSway = reducedMotion ? 0 : Math.sin(tSec * 1.4) * 0.022;
    this.wordLayer.position.set(0, idleFloat);
    this.wordLayer.rotation = idleSway;

    const haloBreath = reducedMotion ? 1 : 0.94 + Math.sin(tSec * 3.1) * 0.08;
    this.halo.alpha = reducedMotion ? 0.55 : 0.48 + Math.sin(tSec * 3.1) * 0.14;
    this.halo.scale.y = Math.max(0.65, haloBreath);

    if (!this.lettersSettled) {
      let allDone = true;
      for (let i = 0; i < this.activeLen; i++) {
        const ch = this.chars[i];
        const pop = evaluateLetterPop(
          elapsedMs, startMs, i,
          CelebrationShoutBanner.LETTER_STAGGER_MS,
          CelebrationShoutBanner.LETTER_POP_MS,
          2.2, reducedMotion, this.popScratch,
        );
        ch.visible = pop.visible;
        if (!pop.visible) { allDone = false; continue; }
        const p = reducedMotion ? 1 : segmentProgress(localMs, i * CelebrationShoutBanner.LETTER_STAGGER_MS, CelebrationShoutBanner.LETTER_POP_MS);
        if (p < 1) allDone = false;
        const settle = p < 1 ? Math.sin(p * Math.PI) * 0.14 : 0;
        ch.position.set(this.charBaseX[i], this.charBaseY[i] + pop.offsetY * 1.5);
        ch.scale.set(pop.scale * (1 + settle), pop.scale * (1 - settle * 0.65));
        ch.rotation = this.charBaseRot[i] + pop.rotation * 1.2;
        ch.alpha = pop.alpha;
      }
      if (allDone) this.lettersSettled = true;
    }

    if (reducedMotion) {
      this.glint.visible = false;
    } else {
      const cycle = tSec % 2.8;
      if (cycle > 0.65 && cycle < 1.3) {
        const gp = (cycle - 0.65) / 0.65;
        this.glint.visible = true;
        this.glint.position.set((gp - 0.5) * this.wordSpan * 1.12, -8 + Math.sin(gp * Math.PI) * -6 + idleFloat);
        const gs = Math.sin(gp * Math.PI);
        this.glint.scale.set(0.45 + gs * 0.9);
        this.glint.rotation = gp * 2.2;
        this.glint.alpha = gs * 0.92;
      } else {
        this.glint.visible = false;
      }
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.haloGrad.destroy();
    this.textGrad.destroy();
    super.destroy(options ?? { children: true });
  }
}

interface SplashParticleMeta {
  node: PIXI.Container;
  cosA: number;
  sinA: number;
  baseAngle: number;
  distFactor: number;
  scale: number;
  spinSpeed: number;
  gravityFactor: number;
}

interface SplashBlotchMeta {
  node: PIXI.Container;
  baseNodeScale: number;
  cosA: number;
  sinA: number;
  reachX: number;
  reachY: number;
}

function drawThemeParticle(g: PIXI.Graphics, theme: LogoVfxTheme, color: number, idx: number): void {
  if (theme === 'splash') {
    if (idx % 3 === 0) {
      g.circle(0, 0, 7).fill(color).circle(-2, -2, 2.2).fill({ color: 0xffffff, alpha: 0.65 });
    } else {
      g.ellipse(0, 0, 10, 5.5).fill(color).ellipse(-2, -1.5, 4, 1.8).fill({ color: 0xffffff, alpha: 0.55 });
    }
  } else if (theme === 'slash') {
    g.roundRect(-12, -2.2, 24, 4.4, 2).fill(color).roundRect(-7, -1, 14, 2, 1).fill({ color: 0xffffff, alpha: 0.8 });
  } else if (theme === 'shatter') {
    g.poly([-7, 0, 0, -9, 8, -2, 2, 8]).fill(color).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
  } else if (theme === 'pop') {
    if (idx % 2 === 0) g.star(0, 0, 4, 9, 3.5).fill(color);
    else g.circle(0, 0, 6.5).fill(color).circle(-2, -2, 2).fill({ color: 0xffffff, alpha: 0.7 });
  } else {
    g.poly([-11, -3, 11, 0, -11, 3, -6, 0]).fill(color);
  }
}

function drawThemeBlotch(g: PIXI.Graphics, theme: LogoVfxTheme, color: number): void {
  if (theme === 'splash') {
    g.ellipse(0, 0, 26, 15).fill({ color, alpha: 0.85 })
      .circle(20, 0, 8.5).fill({ color, alpha: 0.8 })
      .ellipse(-4, -3, 10, 4).fill({ color: 0xffffff, alpha: 0.35 });
  } else if (theme === 'shatter') {
    g.poly([-18, -10, 22, -4, 16, 11, -14, 9]).fill({ color, alpha: 0.82 })
      .stroke({ width: 2, color: 0xffffff, alpha: 0.5 });
  } else if (theme === 'pop') {
    g.circle(0, 0, 18).fill({ color, alpha: 0.84 })
      .circle(-5, -5, 5.5).fill({ color: 0xffffff, alpha: 0.45 });
  } else {
    g.ellipse(0, 0, 30, 9).fill({ color, alpha: 0.82 })
      .ellipse(4, 0, 14, 3.5).fill({ color: 0xffffff, alpha: 0.55 });
  }
}

/** Pre-end-card dimensional logo transition with theme-matched slap/splash FX, non-overlapping kerning,
 *  staggered letter pop-in ("pıtır pıtır"), and deliberate exit burst.
 */
export class DimensionalLogoIntro implements PreEndCardTransition {
  public readonly view = new PIXI.Container();
  private readonly logoRoot = new PIXI.Container();
  private readonly splashLayer = new PIXI.Container();
  private readonly backplateHost = new PIXI.Container();
  private readonly backplate: PIXI.Graphics | null;
  private readonly backplateSprite: PIXI.Sprite | null;
  private readonly ring = new PIXI.Graphics();
  private readonly glint = new PIXI.Graphics();
  private readonly vfxLayer = new PIXI.Container();
  private readonly impactFlash = new PIXI.Graphics();
  private readonly shockwaveRing = new PIXI.Graphics();
  private readonly defaultSlash: PIXI.Graphics | null;
  private readonly splashBlotches: SplashBlotchMeta[] = [];
  private readonly impactParticles: SplashParticleMeta[] = [];
  private readonly topLine: LetterPopLine | null;
  private readonly bottomLine: LetterPopLine | null;
  private readonly backplateGrad: PIXI.FillGradient | null;
  private readonly bottomWordGrad: PIXI.FillGradient | null;
  private readonly glintGrad: PIXI.FillGradient;
  private readonly impactFlashGrad: PIXI.FillGradient;
  private readonly options: DimensionalLogoOptions;
  private readonly theme: LogoVfxTheme;
  private readonly fontFamily: string;
  private readonly introScratch: LogoIntroState = {
    phase: 'enter',
    active: false,
    backplateScale: 0,
    impactProgress: 0,
    splashSpread: 0,
    impactSquashX: 1,
    impactSquashY: 1,
    impactShakeX: 0,
    impactShakeY: 0,
    firstVfxT: 0,
    secondVfxT: 0,
    ringProgress: 0,
    glintProgress: 0,
    rootScale: 0,
    rootAlpha: 0,
    exitOffsetY: 0,
    exitRotation: 0,
    exitBurstProgress: 0,
  };
  private readonly vfxEventScratch: MechanicVfxEvent;
  private widthPx = 0;
  private heightPx = 0;
  private centerX = 195;
  private logoCy = 330;
  private backplateW = 280;
  private backplateH = 132;
  private lastBlotchSpread = -1;
  private lastBlotchExit = -1;
  private particlesVisible = false;

  private static readonly BLOTCH_COUNT = 8;
  private static readonly PARTICLE_COUNT = 20;

  public constructor(options: DimensionalLogoOptions) {
    this.options = options;
    this.theme = options.vfxTheme ?? 'splash';
    this.fontFamily = options.fontFamily ?? SOFT_LAUNCH_FONT;
    this.view.label = 'pre-end-card-logo-intro';
    const pal = options.palette ?? {};
    const primaryFx = pal.splashColor ?? pal.slashColor ?? 0x4fd8ff;
    const accentFx = pal.accentColor ?? pal.ringColor ?? SOFT_LAUNCH_PALETTE.goldTop;

    this.glintGrad = makeRadialGlow('255, 255, 255', 0.95);
    this.impactFlashGrad = makeRadialGlow(hexToRgbString(primaryFx), 0.85);

    if (options.backplateTexture) {
      this.backplate = null;
      this.backplateGrad = null;
      this.backplateSprite = new PIXI.Sprite(options.backplateTexture);
      this.backplateSprite.anchor.set(0.5);
      this.backplateHost.addChild(this.backplateSprite);
    } else {
      this.backplateSprite = null;
      this.backplate = new PIXI.Graphics();
      this.backplateGrad = makeVerticalGradient(pal.backplateTop ?? 0x2c8dff, pal.backplateBottom ?? 0x0f47b8);
      this.backplateHost.addChild(this.backplate);
    }

    if (options.logoArt) {
      this.topLine = null;
      this.bottomLine = null;
      this.bottomWordGrad = null;
    } else {
      this.topLine = new LetterPopLine();
      this.bottomLine = options.bottomWord ? new LetterPopLine() : null;
      this.bottomWordGrad = options.bottomWord
        ? makeVerticalGradient(pal.bottomWordFill ?? SOFT_LAUNCH_PALETTE.goldTop, SOFT_LAUNCH_PALETTE.goldDeep)
        : null;
    }

    this.glint.circle(0, 0, 26).fill(this.glintGrad);
    this.glint.visible = false;

    // One-shape FillGradient radial flash for slap impact & exit burst.
    this.impactFlash.circle(0, 0, 120).fill(this.impactFlashGrad);
    this.impactFlash.visible = false;

    this.shockwaveRing.circle(0, 0, 100).stroke({ width: 7, color: accentFx, alpha: 0.92 });
    this.shockwaveRing.visible = false;

    // Pooled theme splash blotches behind backplate (spread outward on slap impact).
    const blotchPalette = [primaryFx, accentFx, pal.backplateTop ?? 0x2c8dff];
    for (let i = 0; i < DimensionalLogoIntro.BLOTCH_COUNT; i++) {
      const angle = (i / DimensionalLogoIntro.BLOTCH_COUNT) * Math.PI * 2 + 0.24;
      let node: PIXI.Container;
      let baseNodeScale = 1;
      if (options.splashTexture) {
        const fitted = createFittedSprite(options.splashTexture, 56, 36);
        node = fitted.sprite;
        baseNodeScale = fitted.baseScale;
      } else {
        const g = new PIXI.Graphics();
        drawThemeBlotch(g, this.theme, blotchPalette[i % blotchPalette.length]);
        node = g;
      }
      node.rotation = angle;
      node.visible = false;
      this.splashLayer.addChild(node);
      this.splashBlotches.push({
        node,
        baseNodeScale,
        cosA: Math.cos(angle),
        sinA: Math.sin(angle),
        reachX: 0.50 + (i % 2) * 0.14,
        reachY: 0.44 + ((i + 1) % 2) * 0.15,
      });
    }

    // Pooled spreading impact & exit particles (zero hot-path allocations).
    const particlePalette = [primaryFx, accentFx, SOFT_LAUNCH_PALETTE.white, SOFT_LAUNCH_PALETTE.goldTop];
    for (let i = 0; i < DimensionalLogoIntro.PARTICLE_COUNT; i++) {
      const angle = (i / DimensionalLogoIntro.PARTICLE_COUNT) * Math.PI * 2 + ((i * 19) % 7) * 0.04;
      let node: PIXI.Container;
      let baseNodeScale = 1;
      if (options.particleTexture) {
        const fitted = createFittedSprite(options.particleTexture, 22, 22);
        node = fitted.sprite;
        baseNodeScale = fitted.baseScale;
      } else {
        const g = new PIXI.Graphics();
        drawThemeParticle(g, this.theme, particlePalette[i % particlePalette.length], i);
        node = g;
      }
      node.visible = false;
      this.vfxLayer.addChild(node);
      this.impactParticles.push({
        node,
        cosA: Math.cos(angle),
        sinA: Math.sin(angle),
        baseAngle: angle,
        distFactor: 0.72 + ((i * 29) % 11) * 0.06,
        scale: baseNodeScale * (0.75 + ((i * 13) % 7) * 0.1),
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 4) * 0.7),
        gravityFactor: this.theme === 'splash' ? 46 : this.theme === 'shatter' ? 38 : 18,
      });
    }

    this.vfxLayer.addChild(this.impactFlash, this.shockwaveRing);

    // Pre-draw unit sweep slash only for slash/drift themes without custom mechanicVfx.
    if (!options.mechanicVfx && (this.theme === 'slash' || this.theme === 'drift')) {
      this.defaultSlash = new PIXI.Graphics()
        .ellipse(0, 0, 100, 14)
        .fill({ color: primaryFx, alpha: 0.72 })
        .ellipse(0, 0, 72, 6)
        .fill({ color: 0xffffff, alpha: 0.92 });
      this.defaultSlash.rotation = -0.18;
      this.defaultSlash.visible = false;
      this.vfxLayer.addChild(this.defaultSlash);
    } else {
      this.defaultSlash = null;
    }

    this.vfxEventScratch = {
      phase: 'first-pass',
      progress: 0,
      layer: this.vfxLayer,
      width: 390,
      height: 844,
      logoCy: 330,
    };

    this.logoRoot.addChild(this.splashLayer, this.backplateHost);
    if (options.logoArt) {
      this.logoRoot.addChild(options.logoArt);
    } else {
      if (this.topLine) this.logoRoot.addChild(this.topLine);
      if (this.bottomLine) this.logoRoot.addChild(this.bottomLine);
    }
    this.logoRoot.addChild(this.ring, this.glint);
    this.view.addChild(this.logoRoot, this.vfxLayer);
  }

  public resize(width: number, height: number): void {
    if (width === this.widthPx && height === this.heightPx) return;
    const layout = computeEndCardLayout(width, height);
    this.widthPx = width;
    this.heightPx = height;
    this.centerX = layout.cx;
    this.logoCy = layout.logoCy;
    this.logoRoot.position.set(layout.cx, layout.logoCy);

    const pal = this.options.palette ?? {};
    const bw = Math.min(layout.logoMaxWidth, 348);
    const bh = Math.min(layout.logoMaxHeight, 152);
    this.backplateW = bw;
    this.backplateH = bh;
    this.lastBlotchSpread = -1;

    if (this.backplateSprite) {
      fitToBox(this.backplateSprite, bw * 1.04, bh * 1.04);
      this.backplateSprite.position.set(0, 0);
    } else if (this.backplate && this.backplateGrad) {
      this.backplate
        .clear()
        .roundRect(-bw * 0.48, -bh * 0.44, bw * 0.96, bh * 0.88, bh * 0.34)
        .fill(this.backplateGrad)
        .stroke({ width: 5, color: pal.backplateStroke ?? 0x0a2b78 });
    }

    this.ring
      .clear()
      .ellipse(0, 2, bw * 0.54, bh * 0.48)
      .stroke({ width: 5, color: pal.ringColor ?? 0x8ad8ff, alpha: 0.92 });

    if (this.options.logoArt) {
      fitToBox(this.options.logoArt, bw * 0.9, bh * 0.86);
      this.options.logoArt.position.set(0, 0);
    } else if (this.topLine) {
      const baseFontSize = Math.round(Math.max(28, Math.min(52, bw * 0.168)));
      const hasBottom = Boolean(this.options.bottomWord);
      const metrics = computeTwoLineLogoMetrics(baseFontSize, hasBottom, bh * 0.84);
      const outline = pal.wordOutline ?? SOFT_LAUNCH_PALETTE.titleOutline;
      const lineMaxW = bw * 0.86;

      this.topLine.setLine(
        this.options.topWord,
        metrics.topFontSize,
        pal.topWordFill ?? SOFT_LAUNCH_PALETTE.white,
        outline,
        SOFT_LAUNCH_PALETTE.titleShadow,
        lineMaxW,
        this.fontFamily,
      );
      this.topLine.position.set(0, metrics.topY);

      if (this.options.bottomWord && this.bottomLine && this.bottomWordGrad) {
        this.bottomLine.setLine(
          this.options.bottomWord,
          metrics.bottomFontSize,
          this.bottomWordGrad,
          outline,
          SOFT_LAUNCH_PALETTE.titleShadow,
          lineMaxW,
          this.fontFamily,
        );
        this.bottomLine.position.set(0, metrics.bottomY);
      }
    }
  }

  public reset(): void {
    this.view.visible = true;
    this.logoRoot.position.set(this.centerX, this.logoCy);
    this.logoRoot.scale.set(1);
    this.logoRoot.rotation = 0;
    this.logoRoot.alpha = 1;
    this.backplateHost.scale.set(1);
    if (this.defaultSlash) this.defaultSlash.visible = false;
    this.impactFlash.visible = false;
    this.shockwaveRing.visible = false;
    this.glint.visible = false;
    this.lastBlotchSpread = -1;
    this.lastBlotchExit = -1;
    this.particlesVisible = false;
    for (const b of this.splashBlotches) b.node.visible = false;
    for (const p of this.impactParticles) p.node.visible = false;
    this.topLine?.resetTiming();
    this.bottomLine?.resetTiming();
  }

  private updateDefaultSlash(progress: number, yOffset: number): void {
    if (!this.defaultSlash) return;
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

  private updateSlapAndExitFx(elapsedMs: number, st: LogoIntroState, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.impactFlash.visible = false;
      this.shockwaveRing.visible = false;
      if (this.lastBlotchSpread !== 0) {
        this.lastBlotchSpread = 0;
        for (const b of this.splashBlotches) b.node.visible = false;
      }
      if (this.particlesVisible) {
        this.particlesVisible = false;
        for (const p of this.impactParticles) p.node.visible = false;
      }
      return;
    }

    const T = SOFT_LAUNCH_TIMING;
    const radius = Math.max(105, Math.min(200, this.backplateW * 0.56));
    const spread = st.splashSpread;
    const exitT = st.exitBurstProgress;

    // 1. Splash blotches slap out around the backplate and settle as part of the crest.
    if (spread !== this.lastBlotchSpread || exitT !== this.lastBlotchExit) {
      this.lastBlotchSpread = spread;
      this.lastBlotchExit = exitT;
      const showBlotch = spread > 0.02;
      const push = 0.25 + 0.75 * spread;
      const basePop = easeOutBack(clamp01(spread * 1.35), 1.6);
      const blotchAlpha = clamp01(spread * 2.4) * (1 - exitT * 0.9);
      const scaleW = this.backplateW * push;
      const scaleH = this.backplateH * push;
      for (let i = 0; i < this.splashBlotches.length; i++) {
        const b = this.splashBlotches[i];
        b.node.visible = showBlotch;
        if (!showBlotch) continue;
        b.node.position.set(b.cosA * scaleW * b.reachX, b.sinA * scaleH * b.reachY);
        const pop = basePop * b.baseNodeScale;
        b.node.scale.set(pop * (0.85 + 0.2 * (i % 2)), pop * (0.78 + 0.18 * ((i + 1) % 2)));
        b.node.alpha = blotchAlpha;
      }
    }

    // 2. Impact flash & shockwave ring on slap hit and exit burst.
    const activeExit = exitT > 0.01;
    if (activeExit) {
      this.impactFlash.visible = exitT < 1;
      if (this.impactFlash.visible) {
        this.impactFlash.position.set(this.centerX, this.logoCy);
        this.impactFlash.scale.set(0.6 + exitT * 1.45);
        this.impactFlash.alpha = (1 - exitT) * 0.82;
      }
      this.shockwaveRing.visible = exitT < 1;
      if (this.shockwaveRing.visible) {
        this.shockwaveRing.position.set(this.centerX, this.logoCy);
        this.shockwaveRing.scale.set(0.55 + easeOutCubic(exitT) * 1.65);
        this.shockwaveRing.alpha = (1 - exitT) * 0.9;
      }
    } else {
      const slapFlashT = segmentProgress(elapsedMs, 0, T.logoImpactFlashMs);
      this.impactFlash.visible = slapFlashT > 0 && slapFlashT < 1;
      if (this.impactFlash.visible) {
        this.impactFlash.position.set(this.centerX, this.logoCy);
        this.impactFlash.scale.set(0.45 + easeOutCubic(slapFlashT) * 1.35);
        this.impactFlash.alpha = (1 - slapFlashT) * 0.9;
      }
      const ringT = segmentProgress(elapsedMs, 0, T.logoSplashSpreadMs);
      this.shockwaveRing.visible = ringT > 0 && ringT < 1;
      if (this.shockwaveRing.visible) {
        this.shockwaveRing.position.set(this.centerX, this.logoCy);
        this.shockwaveRing.scale.set(0.35 + easeOutCubic(ringT) * 1.55);
        this.shockwaveRing.alpha = (1 - ringT) * 0.92;
      }
    }

    // 3. Spreading theme particles on slap impact and exit burst.
    const introBurstT = segmentProgress(elapsedMs, 15, T.logoImpactParticleMs);
    const burstT = activeExit ? exitT : introBurstT;
    const burstActive = activeExit ? exitT < 1 : (elapsedMs >= 15 && introBurstT < 1);
    if (!burstActive) {
      if (this.particlesVisible) {
        this.particlesVisible = false;
        for (const p of this.impactParticles) p.node.visible = false;
      }
      return;
    }

    this.particlesVisible = true;
    const travelBase = radius * (activeExit ? 1.15 : 1.0) * easeOutCubic(burstT);
    const burstT2 = burstT * burstT;
    const spinT = burstT * 0.65;
    const scalePop = burstT < 0.2 ? clamp01(burstT / 0.2) : 1 - (burstT - 0.2) * 0.55;
    const particleAlpha = 1 - clamp01((burstT - 0.42) / 0.58);

    for (let i = 0; i < this.impactParticles.length; i++) {
      const p = this.impactParticles[i];
      const travel = travelBase * p.distFactor;
      const gravity = burstT2 * (activeExit ? 18 : p.gravityFactor);
      p.node.visible = true;
      p.node.position.set(this.centerX + p.cosA * travel, this.logoCy + p.sinA * travel + gravity);
      p.node.scale.set(p.scale * Math.max(0.05, scalePop));
      p.node.rotation = p.baseAngle + p.spinSpeed * spinT;
      p.node.alpha = particleAlpha;
    }
  }

  public update(elapsedMs: number, _dtSec: number, reducedMotion: boolean): void {
    const T = SOFT_LAUNCH_TIMING;
    const st = evaluateLogoIntro(elapsedMs, reducedMotion, this.introScratch);
    this.view.visible = st.active;
    if (!st.active) return;

    this.logoRoot.position.set(
      this.centerX + st.impactShakeX,
      this.logoCy + st.impactShakeY + st.exitOffsetY,
    );
    this.logoRoot.scale.set(st.rootScale * st.impactSquashX, st.rootScale * st.impactSquashY);
    this.logoRoot.rotation = st.exitRotation;
    this.logoRoot.alpha = st.rootAlpha;
    this.backplateHost.scale.set(st.backplateScale);

    this.ring.visible = st.ringProgress > 0.01;
    this.ring.scale.set(0.65 + 0.35 * st.ringProgress, 0.72 + 0.28 * st.ringProgress);
    this.ring.alpha = st.ringProgress;
    this.ring.rotation = -0.18 * (1 - st.ringProgress);

    const glintPulse = st.glintProgress > 0 && st.glintProgress < 1 ? Math.sin(st.glintProgress * Math.PI) : 0;
    this.glint.visible = glintPulse > 0.02;
    if (this.glint.visible) {
      this.glint.position.set(this.backplateW * 0.24, -this.backplateH * 0.24);
      this.glint.scale.set(0.4 + glintPulse * 0.9);
      this.glint.alpha = glintPulse;
    }

    if (this.topLine) {
      this.topLine.applyTiming(elapsedMs, T.logoTopWordStartMs, T.logoLetterStaggerMs, T.logoLetterPopMs, 2.35, reducedMotion);
      this.bottomLine?.applyTiming(elapsedMs, T.logoBottomWordStartMs, T.logoLetterStaggerMs, T.logoLetterPopMs, 2.4, reducedMotion);
    }

    this.updateSlapAndExitFx(elapsedMs, st, reducedMotion);

    if (this.options.mechanicVfx) {
      const ev = this.vfxEventScratch;
      ev.width = this.widthPx;
      ev.height = this.heightPx;
      ev.logoCy = this.logoCy;
      if (st.exitBurstProgress > 0) {
        ev.phase = 'exit';
        ev.progress = st.exitBurstProgress;
        this.options.mechanicVfx(ev);
      } else if (st.firstVfxT > 0 && st.firstVfxT < 1) {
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
    } else if (this.defaultSlash) {
      if (!reducedMotion && st.firstVfxT > 0 && st.firstVfxT < 1) {
        this.updateDefaultSlash(st.firstVfxT, -18);
      } else if (!reducedMotion && st.secondVfxT > 0 && st.secondVfxT < 1) {
        this.updateDefaultSlash(st.secondVfxT, 22);
      } else {
        this.defaultSlash.visible = false;
      }
    }
  }

  public destroy(options?: PIXI.DestroyOptions): void {
    this.backplateGrad?.destroy();
    this.bottomWordGrad?.destroy();
    this.glintGrad.destroy();
    this.impactFlashGrad.destroy();
    this.view.destroy(options ?? { children: true });
  }
}

interface CoinGlintSlot {
  node: PIXI.Graphics;
  x: number;
  y: number;
  age: number;
  life: number;
  maxScale: number;
  rot: number;
  spin: number;
}

function quadBezier(p0: number, pc: number, p1: number, t: number): number {
  const inv = 1 - t;
  return inv * inv * p0 + 2 * inv * t * pc + t * t * p1;
}

interface FlyCoinSlot {
  node: PIXI.Container;
  glint: PIXI.Graphics;
  baseScale: number;
  active: boolean;
  launched: boolean;
  delay: number;
  age: number;
  dur: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  spin: number;
}

/** Reusable soft-launch standard end card matching com.pg.slice (v_332x520b & v_wro3lhza). */
export class SoftLaunchEndCard extends PIXI.Container {
  public onContinue: () => void = () => {};

  private readonly scrim = new PIXI.Graphics();
  private readonly fireworks = new CelebratoryFireworks();
  private readonly preEndCardHost = new PIXI.Container();
  private readonly cardLayer = new PIXI.Container();
  private readonly celebrationShout: CelebrationShoutBanner;
  private readonly coinFlyLayer = new PIXI.Container();
  private readonly cardFrameHost: PIXI.Container | null;
  private readonly titleLine1 = new LetterPopLine();
  private readonly titleLine2 = new LetterPopLine();
  private readonly starsLayer = new PIXI.Container();
  private readonly starNodes: PIXI.Container[] = [];
  private readonly starBaseScales: number[] = [];
  private readonly coinsLayer = new PIXI.Container();
  private readonly coinNodes: PIXI.Container[] = [];
  private readonly coinBaseScales: number[] = [];
  private readonly coinBounceGlints: PIXI.Graphics[] = [];
  private readonly sparkleSlots: CoinGlintSlot[] = [];
  private readonly flyCoins: FlyCoinSlot[] = [];
  private readonly hudImpactGlow = new PIXI.Graphics();
  private readonly rewardText: PIXI.Text;
  private readonly milestoneLayer = new PIXI.Container();
  private readonly milestoneTrack = new PIXI.Graphics();
  private readonly milestoneFill = new PIXI.Graphics();
  private readonly milestoneText: PIXI.Text;
  private readonly milestoneGlow = new PIXI.Graphics();
  private readonly milestoneIconHost = new PIXI.Container();
  private readonly defaultMilestoneIcon: PIXI.Graphics | null;
  private readonly continueButton: GlossyPillButton;
  private readonly watchAdButton: GlossyPillButton;

  private readonly fontFamily: string;
  private readonly palette: ResolvedSoftLaunchPalette;
  private readonly titleGrad: PIXI.FillGradient;
  private readonly coinFaceGrad: PIXI.FillGradient | null;
  private readonly barFillGrad: PIXI.FillGradient;
  private readonly crateGrad: PIXI.FillGradient | null;
  private readonly milestoneGlowGrad: PIXI.FillGradient;
  private readonly hudImpactGlowGrad: PIXI.FillGradient;

  private readonly evalOptsScratch: EndCardEvalOptions = {};
  private readonly coinScratch: CoinDropState = {
    visible: false,
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    alpha: 0,
    bounceCount: 0,
    impactFlash: 0,
  };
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
  private resolvedFlowMode: SoftLaunchWinFlowMode = 'direct-next';
  private layoutData: EndCardLayout = computeEndCardLayout(390, 844);
  private layoutDirty = true;
  private elapsedMs = 0;
  private running = false;
  private settled = false;
  private preEndCardDone = false;
  private starsSettled = false;
  private coinsSettled = false;
  private bounceGlintsActive = false;
  private reducedMotion = false;
  private lastFillDrawn = -1;
  private lastMilestoneLabel = '';
  private lastRewardShown = -1;
  private titleBuiltFontSize = 0;
  private coinFlyActive = false;
  private coinFlyTarget: SoftLaunchHudCoinTarget | null = null;
  private coinFlyTargetBaseScaleX = 1;
  private coinFlyTargetBaseScaleY = 1;
  private coinFlyArrivedCount = 0;
  private coinFlyOnComplete: (() => void) | null = null;
  private hudPunchT = 0;
  private hudGlowT = 0;
  private sparkleSeedCounter = 1;

  private static readonly BOUNCE_GLINT_COUNT = 6;
  private static readonly SPARKLE_POOL_COUNT = 6;
  private static readonly FLY_COIN_COUNT = 6;

  public constructor(slots: SoftLaunchEndCardSlots = {}) {
    super();
    this.slots = slots;
    this.fontFamily = slots.fontFamily ?? SOFT_LAUNCH_FONT;
    this.palette = resolvePalette(slots.palette);
    this.label = 'soft-launch-end-card';
    this.visible = false;

    this.titleGrad = makeVerticalGradient(this.palette.goldTop, this.palette.goldMid);
    this.coinFaceGrad = slots.coinTexture ? null : makeVerticalGradient(this.palette.goldTop, this.palette.goldDeep);
    this.barFillGrad = makeVerticalGradient(this.palette.greenTop, this.palette.greenDeep);
    this.crateGrad = slots.milestoneIcon ? null : makeVerticalGradient(this.palette.crateTop, this.palette.crateDeep);
    this.defaultMilestoneIcon = slots.milestoneIcon ? null : new PIXI.Graphics();
    this.milestoneGlowGrad = makeRadialGlow('130, 220, 255', 0.85);
    this.hudImpactGlowGrad = makeRadialGlow('255, 224, 102', 0.85);

    this.scrim.eventMode = 'static'; // swallows taps on gameplay behind the end card
    this.rewardText = new PIXI.Text({
      text: '0',
      style: {
        fontFamily: this.fontFamily,
        fontSize: 34,
        fontWeight: '900',
        fill: this.palette.white,
        stroke: { color: this.palette.titleShadow, width: 6, join: 'round' },
      },
    });
    this.rewardText.anchor.set(0.5);

    this.milestoneText = new PIXI.Text({
      text: '0/10',
      style: {
        fontFamily: this.fontFamily,
        fontSize: 16,
        fontWeight: '900',
        fill: this.palette.white,
        stroke: { color: 0x0b2208, width: 3, join: 'round' },
      },
    });
    this.milestoneText.anchor.set(0.5);

    this.continueButton = new GlossyPillButton('Continue', 'green', {
      texture: slots.continueButtonTexture,
      fontFamily: this.fontFamily,
      topColor: this.palette.greenTop,
      deepColor: this.palette.greenDeep,
      lipColor: this.palette.greenLip,
      textColor: this.palette.white,
    });
    this.continueButton.onPress = () => this.handleContinuePress();
    this.watchAdButton = new GlossyPillButton('CLAIM 2X', 'blue', {
      adIcon: slots.adIconTexture ?? true,
      texture: slots.watchAdButtonTexture,
      fontFamily: this.fontFamily,
      topColor: this.palette.blueTop,
      deepColor: this.palette.blueDeep,
      lipColor: this.palette.blueLip,
      textColor: this.palette.white,
    });
    this.watchAdButton.onPress = () => this.currentOptions?.watchAdOffer?.onWatchAd();
    this.watchAdButton.visible = false;

    this.buildPooledStars();
    this.buildPooledCoins();
    this.buildPooledFlyCoins();
    this.buildMilestoneParts();

    this.cardLayer.sortableChildren = Boolean(slots.cardFrame);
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
    if (slots.cardFrame) {
      this.cardFrameHost = new PIXI.Container();
      this.cardFrameHost.zIndex = -10;
      this.cardFrameHost.addChild(slots.cardFrame);
      this.cardLayer.addChild(this.cardFrameHost);
    } else {
      this.cardFrameHost = null;
    }
    this.celebrationShout = new CelebrationShoutBanner(this.fontFamily);
    this.coinFlyLayer.label = 'soft-launch-coin-fly';
    this.addChild(this.scrim, this.fireworks, this.preEndCardHost, this.cardLayer, this.celebrationShout, this.coinFlyLayer);
  }

  private drawCircularCoinFallback(radius = 18): PIXI.Graphics {
    // Strictly front-facing circular gold coin (never a stretched ellipse).
    return new PIXI.Graphics()
      .circle(0, 0, radius)
      .fill(this.coinFaceGrad ?? this.palette.goldTop)
      .stroke({ width: 2.5, color: this.palette.goldDeep })
      .circle(0, 0, radius * 0.76)
      .stroke({ width: 1.5, color: this.palette.goldTop, alpha: 0.72 })
      .star(0, 0, 4, radius * 0.44, radius * 0.18)
      .fill({ color: 0xffffff, alpha: 0.55 });
  }

  private createCoinNode(diameter: number, fallbackRadius: number): { node: PIXI.Container; baseScale: number } {
    if (this.slots.coinTexture) {
      const fitted = createFittedSprite(this.slots.coinTexture, diameter, diameter);
      return { node: fitted.sprite, baseScale: fitted.baseScale };
    }
    return { node: this.drawCircularCoinFallback(fallbackRadius), baseScale: 1 };
  }

  private buildPooledStars(): void {
    for (let i = 0; i < 3; i++) {
      let node: PIXI.Container;
      let baseScale = 1;
      if (this.slots.starTexture) {
        const fitted = createFittedSprite(this.slots.starTexture, 56, 56);
        node = fitted.sprite;
        baseScale = fitted.baseScale;
      } else {
        node = new PIXI.Graphics()
          .star(0, 0, 5, 28, 13)
          .fill(this.palette.goldTop)
          .stroke({ width: 3.5, color: this.palette.goldDeep });
      }
      node.label = `star-${i}`;
      node.visible = false;
      this.starNodes.push(node);
      this.starBaseScales.push(baseScale);
      this.starsLayer.addChild(node);
    }
  }

  private resetSparkleSlot(slot: CoinGlintSlot, initial: boolean): void {
    const s = this.sparkleSeedCounter++;
    const r1 = fwRand(s * 2.3 + 0.7);
    const r2 = fwRand(s * 4.1 + 1.9);
    const r3 = fwRand(s * 6.7 + 3.1);
    const r4 = fwRand(s * 8.9 + 5.3);
    const delay = initial ? r4 * 0.55 : 0.14 + r4 * 0.58;
    slot.x = (r1 - 0.5) * 108;
    slot.y = -32 + r2 * 62;
    slot.life = 0.42 + r3 * 0.34;
    slot.age = -delay;
    slot.maxScale = 0.55 + r1 * 0.65;
    slot.rot = r2 * Math.PI;
    slot.spin = (r3 > 0.5 ? 1 : -1) * (1.2 + r4 * 1.4);
    slot.node.visible = false;
  }

  private buildPooledCoins(): void {
    for (let i = 0; i < COIN_STACK_LAYOUT.length; i++) {
      const { node, baseScale } = this.createCoinNode(38, 18);
      node.visible = false;
      this.coinNodes.push(node);
      this.coinBaseScales.push(baseScale);
      this.coinsLayer.addChild(node);
    }
    for (let i = 0; i < SoftLaunchEndCard.BOUNCE_GLINT_COUNT; i++) {
      const glint = new PIXI.Graphics().star(0, 0, 4, 11, 3).fill(SOFT_LAUNCH_PALETTE.white);
      glint.visible = false;
      this.coinBounceGlints.push(glint);
      this.coinsLayer.addChild(glint);
    }
    for (let i = 0; i < SoftLaunchEndCard.SPARKLE_POOL_COUNT; i++) {
      const sp = new PIXI.Graphics().star(0, 0, 4, 9, 2.8).fill(i % 2 === 0 ? SOFT_LAUNCH_PALETTE.white : SOFT_LAUNCH_PALETTE.goldTop);
      sp.visible = false;
      const slot: CoinGlintSlot = {
        node: sp, x: 0, y: 0, age: 0, life: 0.5, maxScale: 1, rot: 0, spin: 1.4,
      };
      this.resetSparkleSlot(slot, true);
      this.sparkleSlots.push(slot);
      this.coinsLayer.addChild(sp);
    }
  }

  private buildPooledFlyCoins(): void {
    this.hudImpactGlow.circle(0, 0, 40).fill(this.hudImpactGlowGrad);
    this.hudImpactGlow.visible = false;
    this.coinFlyLayer.addChild(this.hudImpactGlow);
    for (let i = 0; i < SoftLaunchEndCard.FLY_COIN_COUNT; i++) {
      const { node, baseScale } = this.createCoinNode(30, 15);
      node.visible = false;
      const glint = new PIXI.Graphics().star(0, 0, 4, 8, 2.4).fill(SOFT_LAUNCH_PALETTE.white);
      glint.visible = false;
      this.coinFlyLayer.addChild(glint, node);
      this.flyCoins.push({
        node, glint, baseScale, active: false, launched: false,
        delay: 0, age: 0, dur: 0.44,
        x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0, spin: 0,
      });
    }
  }

  private buildMilestoneParts(): void {
    this.milestoneGlow.circle(0, 0, 52).fill(this.milestoneGlowGrad);
    this.milestoneGlow.visible = false;
    this.milestoneIconHost.addChild(this.milestoneGlow);
    if (this.slots.milestoneIcon) {
      this.milestoneIconHost.addChild(this.slots.milestoneIcon);
    } else if (this.defaultMilestoneIcon) {
      this.milestoneIconHost.addChild(this.defaultMilestoneIcon);
    }
    this.milestoneLayer.addChild(this.milestoneTrack, this.milestoneFill, this.milestoneText, this.milestoneIconHost);
  }

  private usesStandaloneAmazingInterstitial(options: SoftLaunchEndCardOptions): boolean {
    return !this.slots.preEndCard && !options.logo && options.celebrationShout !== false;
  }

  private clearOwnedPreEndCard(): void {
    if (this.preEndCard) {
      this.preEndCard.destroy?.();
      this.preEndCard = null;
    }
    this.preEndCardHost.removeChildren();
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
    if (this.usesStandaloneAmazingInterstitial(options)) {
      this.clearOwnedPreEndCard();
      this.lastLogoOptions = undefined;
      return;
    }
    if (this.preEndCard && this.lastLogoOptions === options.logo) {
      return;
    }
    this.clearOwnedPreEndCard();
    this.lastLogoOptions = options.logo;
    const logoOpts = options.logo
      ? { fontFamily: this.fontFamily, ...options.logo }
      : { topWord: 'LEVEL', bottomWord: 'CLEAR', fontFamily: this.fontFamily };
    this.preEndCard = new DimensionalLogoIntro(logoOpts);
    this.preEndCardHost.addChild(this.preEndCard.view);
  }

  public get elapsed(): number {
    return this.elapsedMs;
  }

  public get isRunning(): boolean {
    return this.running;
  }

  /** Resolved post-win flow: 'direct-next' while the lobby is closed, 'claim-to-home' after. */
  public get flowMode(): SoftLaunchWinFlowMode {
    return this.resolvedFlowMode;
  }

  private handleContinuePress(): void {
    if (this.coinFlyActive) return;
    const opts = this.currentOptions;
    if (opts?.hudCoinTarget && opts.rewardCoins > 0) {
      this.continueButton.setInteractive(false);
      this.watchAdButton.setInteractive(false);
      this.flyCoinsToHud(opts.hudCoinTarget, () => this.onContinue());
      return;
    }
    this.onContinue();
  }

  /** Flies pooled gold coins from the end-card pile to the top-left HUD coin pill with sparkles,
   *  rapid pitir-pitir collect SFX, and punchy scale/glow HUD pill feedback on each arrival. */
  public flyCoinsToHud(target: SoftLaunchHudCoinTarget, onComplete?: () => void): void {
    const opts = this.currentOptions;
    const count = this.flyCoins.length;
    this.coinFlyTarget = target;
    this.coinFlyTargetBaseScaleX = target.chip ? target.chip.scale.x : 1;
    this.coinFlyTargetBaseScaleY = target.chip ? target.chip.scale.y : 1;
    this.coinFlyOnComplete = onComplete ?? null;
    this.coinFlyArrivedCount = 0;

    if (this.reducedMotion) {
      this.coinFlyActive = false;
      for (let i = 0; i < count; i++) {
        opts?.onCoinFlySfx?.('coin-count-chime', i, count);
        opts?.onCoinFlySfx?.('coin-hit-hud', i, count);
        opts?.onHudCoinImpact?.(i, count);
      }
      const done = this.coinFlyOnComplete;
      this.coinFlyOnComplete = null;
      done?.();
      return;
    }

    const L = this.layoutData;
    const originX = L.cx;
    const originY = L.coinsY;
    this.coinFlyActive = true;
    for (let i = 0; i < count; i++) {
      const slot = this.flyCoins[i];
      const layoutSlot = COIN_STACK_LAYOUT[i % COIN_STACK_LAYOUT.length];
      const sx = originX + layoutSlot.x * L.scale;
      const sy = originY + layoutSlot.y * L.scale;
      const spread = (i - (count - 1) * 0.5) * 28 * L.scale;
      slot.active = true;
      slot.launched = false;
      slot.delay = i * 0.055;
      slot.age = 0;
      slot.dur = 0.42 + (i % 3) * 0.03;
      slot.x0 = sx;
      slot.y0 = sy;
      slot.x1 = target.x;
      slot.y1 = target.y;
      slot.cx = (sx + target.x) * 0.5 + spread;
      slot.cy = Math.min(sy, target.y) - 70 * L.scale;
      slot.spin = (i % 2 === 0 ? 1 : -1) * 7.5;
      slot.node.visible = false;
      slot.glint.visible = false;
    }
  }

  private resetCoinFly(): void {
    if (this.coinFlyTarget?.chip && this.hudPunchT > 0) {
      this.coinFlyTarget.chip.scale.set(this.coinFlyTargetBaseScaleX, this.coinFlyTargetBaseScaleY);
    }
    this.coinFlyActive = false;
    this.coinFlyArrivedCount = 0;
    this.coinFlyTarget = null;
    this.coinFlyOnComplete = null;
    this.hudPunchT = 0;
    this.hudGlowT = 0;
    this.hudImpactGlow.visible = false;
    for (const slot of this.flyCoins) {
      slot.active = false;
      slot.launched = false;
      slot.node.visible = false;
      slot.glint.visible = false;
    }
  }

  private updateCoinFly(dtSec: number): void {
    if (this.hudPunchT > 0) {
      this.hudPunchT = Math.max(0, this.hudPunchT - dtSec / 0.18);
      if (this.coinFlyTarget?.chip) {
        const boost = 1 + 0.18 * Math.sin(this.hudPunchT * Math.PI);
        this.coinFlyTarget.chip.scale.set(this.coinFlyTargetBaseScaleX * boost, this.coinFlyTargetBaseScaleY * boost);
      }
    }
    if (this.hudGlowT > 0) {
      this.hudGlowT = Math.max(0, this.hudGlowT - dtSec / 0.24);
      const p = 1 - this.hudGlowT;
      this.hudImpactGlow.visible = this.hudGlowT > 0;
      this.hudImpactGlow.scale.set(0.65 + 0.75 * easeOutCubic(p));
      this.hudImpactGlow.alpha = Math.sin(this.hudGlowT * Math.PI) * 0.92;
    }
    if (!this.coinFlyActive) return;

    const opts = this.currentOptions;
    const total = this.flyCoins.length;
    for (let i = 0; i < total; i++) {
      const slot = this.flyCoins[i];
      if (!slot.active) continue;
      if (slot.delay > 0) {
        slot.delay -= dtSec;
        if (slot.delay > 0) continue;
      }
      if (!slot.launched) {
        slot.launched = true;
        slot.node.visible = true;
        slot.glint.visible = true;
        opts?.onCoinFlySfx?.('coin-count-chime', i, total);
      }
      slot.age += dtSec;
      const p = clamp01(slot.age / slot.dur);
      const coinS = slot.baseScale * (0.9 + 0.22 * Math.sin(p * Math.PI));
      slot.node.position.set(quadBezier(slot.x0, slot.cx, slot.x1, p), quadBezier(slot.y0, slot.cy, slot.y1, p));
      slot.node.scale.set(coinS);
      slot.node.rotation = slot.spin * p;
      slot.node.alpha = p < 0.85 ? 1 : (1 - p) / 0.15;

      const tp = Math.max(0, p - 0.08);
      slot.glint.position.set(quadBezier(slot.x0, slot.cx, slot.x1, tp), quadBezier(slot.y0, slot.cy, slot.y1, tp));
      slot.glint.scale.set(0.45 + 0.65 * Math.sin(p * Math.PI));
      slot.glint.rotation = p * 4.5;
      slot.glint.alpha = Math.sin(p * Math.PI) * 0.9;

      if (p >= 1) {
        slot.active = false;
        slot.node.visible = false;
        slot.glint.visible = false;
        const idx = this.coinFlyArrivedCount++;
        this.hudPunchT = 1;
        this.hudGlowT = 1;
        if (this.coinFlyTarget) {
          this.hudImpactGlow.position.set(this.coinFlyTarget.x, this.coinFlyTarget.y);
          this.hudImpactGlow.visible = true;
        }
        opts?.onCoinFlySfx?.('coin-hit-hud', idx, total);
        opts?.onHudCoinImpact?.(idx, total);
      }
    }

    if (this.coinFlyArrivedCount >= total) {
      this.coinFlyActive = false;
      if (this.coinFlyTarget?.chip) {
        this.coinFlyTarget.chip.scale.set(this.coinFlyTargetBaseScaleX, this.coinFlyTargetBaseScaleY);
      }
      const done = this.coinFlyOnComplete;
      this.coinFlyOnComplete = null;
      done?.();
    }
  }

  public setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.settled = false;
    this.preEndCardDone = false;
    this.starsSettled = false;
    this.coinsSettled = false;
    if (this.running) this.applyFrame(0);
  }

  public show(options: SoftLaunchEndCardOptions): void {
    this.resetCoinFly();
    this.currentOptions = options;
    this.reducedMotion = options.reducedMotion ?? this.reducedMotion;
    this.resolvedFlowMode = options.flowMode ?? resolveSoftLaunchWinFlow(options.level, options.directNextUntilLevel);
    this.elapsedMs = 0;
    this.running = true;
    this.settled = false;
    this.preEndCardDone = false;
    this.starsSettled = false;
    this.coinsSettled = false;
    this.bounceGlintsActive = false;
    this.visible = true;
    this.lastFillDrawn = -1;
    this.lastMilestoneLabel = '';
    this.lastRewardShown = -1;

    this.ensurePreEndCard(options);
    this.preEndCard?.resize(this.layoutData.width, this.layoutData.height);
    this.preEndCard?.reset();
    this.fireworks.reset();

    const line1 = options.titleLine1 ?? `Level ${options.level}`;
    const line2 = options.titleLine2 ?? 'Completed';
    const titleMaxW = this.layoutData.width * 0.88;
    this.titleBuiltFontSize = this.layoutData.titleFontSize;
    this.titleLine1.setLine(line1, this.layoutData.titleFontSize, this.titleGrad, this.palette.titleOutline, this.palette.titleShadow, titleMaxW, this.fontFamily);
    this.titleLine2.setLine(line2, this.layoutData.titleFontSize, this.titleGrad, this.palette.titleOutline, this.palette.titleShadow, titleMaxW, this.fontFamily);
    this.configureCelebrationShout(options);

    this.rewardText.text = this.reducedMotion ? `${options.rewardCoins}` : '0';
    const defaultCta = softLaunchCtaLabelForFlow(this.resolvedFlowMode);
    this.continueButton.setLabel(options.continueLabel ?? defaultCta);
    this.continueButton.setInteractive(false);

    if (options.watchAdOffer) {
      this.watchAdButton.setLabel(normalizeWatchAdLabel(options.watchAdOffer));
      this.watchAdButton.visible = true;
      this.watchAdButton.setInteractive(false);
    } else {
      this.watchAdButton.visible = false;
      this.watchAdButton.setInteractive(false);
    }

    // Studio default: players always earn 3 bright stars on a win (never 1 or 2 partial stars). Pass stars: 0 to hide.
    const showStars = options.stars !== 0;
    this.starsLayer.visible = showStars;
    if (showStars) {
      for (let i = 0; i < this.starNodes.length; i++) {
        const star = this.starNodes[i];
        star.alpha = 1;
        star.visible = false;
      }
    }
    for (const g of this.coinBounceGlints) g.visible = false;
    for (const sp of this.sparkleSlots) this.resetSparkleSlot(sp, true);
    this.milestoneLayer.visible = Boolean(options.milestone);
    if (this.layoutDirty) this.applyLayout();
    this.applyFrame(0);
  }

  public skipToSettled(): void {
    if (!this.running) return;
    this.settled = false;
    this.preEndCardDone = false;
    this.starsSettled = false;
    this.coinsSettled = false;
    this.elapsedMs = SOFT_LAUNCH_TIMING.settledMs;
    this.applyFrame(0);
  }

  private configureCelebrationShout(options: SoftLaunchEndCardOptions): void {
    const L = this.layoutData;
    const shoutText = options.celebrationShout === undefined ? 'Amazing!' : options.celebrationShout;
    const standalone = this.usesStandaloneAmazingInterstitial(options);
    const fontSize = standalone
      ? Math.round(Math.max(36, Math.min(54, L.titleFontSize * 1.12)))
      : Math.round(Math.max(26, Math.min(40, L.titleFontSize * 0.82)));
    this.celebrationShout.configure(shoutText, fontSize, L.width * 0.84);
    const y = standalone ? L.logoCy : Math.max(44, L.logoCy - Math.round(L.titleFontSize * 2.2));
    this.celebrationShout.position.set(L.cx, y);
  }

  public hide(): void {
    this.resetCoinFly();
    this.running = false;
    this.settled = false;
    this.visible = false;
    this.continueButton.setInteractive(false);
    this.watchAdButton.setInteractive(false);
    this.fireworks.reset();
    this.celebrationShout.visible = false;
  }

  public resize(width: number, height: number, insets: EndCardInsets = {}): void {
    this.layoutData = computeEndCardLayout(width, height, insets);
    this.fireworks.resize(width, height);
    this.preEndCard?.resize(width, height);
    this.applyLayout();
    this.settled = false;
    this.starsSettled = false;
    this.coinsSettled = false;
  }

  private applyLayout(): void {
    const L = this.layoutData;
    this.layoutDirty = false;
    this.scrim.clear().rect(0, 0, L.width, L.height).fill(this.palette.scrim);
    if (this.slots.cardFrame && this.cardFrameHost) {
      const frameCenterY = (L.titleLine1Y + L.ctaY) * 0.5;
      const frameMaxW = Math.min(L.width * 0.92, 460 * L.scale);
      const frameMaxH = Math.max(260, (L.ctaY - L.titleLine1Y) + 180 * L.scale);
      fitToBox(this.slots.cardFrame, frameMaxW, frameMaxH);
      this.cardFrameHost.position.set(L.cx, frameCenterY);
    }
    this.titleLine1.position.set(L.cx, L.titleLine1Y);
    this.titleLine2.position.set(L.cx, L.titleLine2Y);
    if (this.titleBuiltFontSize > 0) {
      const ratio = L.titleFontSize / this.titleBuiltFontSize;
      const maxW = L.width * 0.88;
      this.titleLine1.fitToWidth(maxW, ratio);
      this.titleLine2.fitToWidth(maxW, ratio);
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
      .fill(this.palette.barRim)
      .stroke({ width: 2, color: 0x0f2544 })
      .roundRect(-L.milestoneBarWidth, -L.milestoneBarHeight / 2, L.milestoneBarWidth, L.milestoneBarHeight, L.milestoneBarHeight / 2)
      .fill(this.palette.barTrack);

    this.milestoneText.position.set(L.milestoneBarX + L.milestoneBarWidth * 0.5, L.milestoneY);
    this.milestoneIconHost.position.set(L.milestoneIconX, L.milestoneY);
    const box = L.milestoneIconSize;
    if (this.slots.milestoneIcon) {
      fitToBox(this.slots.milestoneIcon, box, box);
    } else if (this.defaultMilestoneIcon && this.crateGrad) {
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
    if (this.currentOptions) this.configureCelebrationShout(this.currentOptions);
    this.lastFillDrawn = -1;
  }

  public update(dtSec: number): void {
    if (!this.running) return;
    const clampedDt = Math.max(0, Math.min(0.1, dtSec));
    this.elapsedMs += clampedDt * 1000;
    this.applyFrame(clampedDt);
  }

  private updateSparkles(dtSec: number, coinScale: number): void {
    const showSparkles = !this.reducedMotion && this.elapsedMs >= SOFT_LAUNCH_TIMING.rewardCountPopStartMs;
    for (let i = 0; i < this.sparkleSlots.length; i++) {
      const slot = this.sparkleSlots[i];
      if (!showSparkles) {
        slot.node.visible = false;
        continue;
      }
      slot.age += dtSec;
      if (slot.age < 0) {
        slot.node.visible = false;
        continue;
      }
      if (slot.age >= slot.life) {
        this.resetSparkleSlot(slot, false);
        continue;
      }
      const p = slot.age / slot.life;
      const wave = Math.sin(p * Math.PI);
      slot.node.visible = true;
      slot.node.position.set(slot.x * coinScale, slot.y * coinScale);
      slot.node.scale.set((0.35 + wave * slot.maxScale) * coinScale);
      slot.node.rotation = slot.rot + slot.spin * p;
      slot.node.alpha = wave * 0.95;
    }
  }

  private applyFrame(dtSec: number): void {
    const opts = this.currentOptions;
    if (!opts) return;

    const T = SOFT_LAUNCH_TIMING;
    const L = this.layoutData;

    this.updateCoinFly(dtSec);

    if (this.settled) {
      this.fireworks.update(this.elapsedMs, dtSec, !this.reducedMotion, !this.reducedMotion);
      this.updateSparkles(dtSec, L.scale);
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
    // "Amazing!" plays strictly as its own Phase 1 pre-end-card interstitial when no custom preEndCard/logo is supplied.
    const shoutActive = !st.active && this.usesStandaloneAmazingInterstitial(opts);
    this.celebrationShout.update(
      this.elapsedMs,
      T.amazingStartMs,
      shoutActive,
      this.reducedMotion,
      T.amazingExitStartMs,
      T.amazingEndMs,
    );
    if (!st.active) return;

    this.titleLine1.applyTiming(this.elapsedMs, T.titleStartMs, T.titleLetterStaggerMs, T.titleLetterPopMs, 2.0, this.reducedMotion);
    this.titleLine2.applyTiming(this.elapsedMs, T.titleStartMs, T.titleLetterStaggerMs, T.titleLetterPopMs, 2.0, this.reducedMotion);

    if (opts.stars !== 0 && !this.starsSettled) {
      const starsEndMs = T.starsStartMs + (this.starNodes.length - 1) * T.starStaggerMs + T.starPopMs;
      for (let i = 0; i < this.starNodes.length; i++) {
        const star = this.starNodes[i];
        const p = this.reducedMotion
          ? 1
          : segmentProgress(this.elapsedMs, T.starsStartMs + i * T.starStaggerMs, T.starPopMs);
        star.visible = p > 0;
        if (!star.visible) continue;
        const base = (i === 1 ? 1.18 : 1) * this.starBaseScales[i];
        star.scale.set(base * (this.reducedMotion ? 1 : Math.max(0, easeOutBack(p, 2.0))));
      }
      if (this.reducedMotion || this.elapsedMs >= starsEndMs) this.starsSettled = true;
    }

    // Multi-bounce stacking coin drop physics + impact bounce glints.
    const coinScale = L.scale;
    if (!this.coinsSettled) {
      const coinsEndMs = T.coinsStartMs + (this.coinNodes.length - 1) * T.coinStaggerMs + T.coinDropMs;
      let glintCursor = 0;
      for (let i = 0; i < this.coinNodes.length; i++) {
        const coin = this.coinNodes[i];
        const cst = evaluateCoinDrop(this.elapsedMs, i, this.reducedMotion, this.coinScratch);
        coin.visible = cst.visible;
        if (!cst.visible) continue;
        coin.position.set(cst.x * coinScale, cst.y * coinScale);
        const base = this.coinBaseScales[i] * coinScale;
        coin.scale.set(base * cst.scaleX, base * cst.scaleY);
        coin.rotation = cst.rotation;
        coin.alpha = cst.alpha;

        if (!this.reducedMotion && cst.impactFlash > 0.08 && glintCursor < this.coinBounceGlints.length) {
          const g = this.coinBounceGlints[glintCursor++];
          g.visible = true;
          g.position.set((cst.x + (i % 2 === 0 ? 12 : -12)) * coinScale, (cst.y - 6) * coinScale);
          g.scale.set((0.45 + cst.impactFlash * 0.85) * coinScale);
          g.rotation = this.elapsedMs * 0.008 + i;
          g.alpha = cst.impactFlash;
        }
      }
      if (glintCursor > 0 || this.bounceGlintsActive) {
        for (let g = glintCursor; g < this.coinBounceGlints.length; g++) {
          this.coinBounceGlints[g].visible = false;
        }
        this.bounceGlintsActive = glintCursor > 0;
      }
      if (this.reducedMotion || this.elapsedMs >= coinsEndMs) this.coinsSettled = true;
    }

    this.updateSparkles(dtSec, coinScale);

    // Live coin counter tally while coins land & bounce, followed by a smooth celebratory pop at 2300 ms (no scale dip).
    const tally = evaluateRewardTally(this.elapsedMs, opts.rewardCoins, this.reducedMotion);
    if (tally !== this.lastRewardShown) {
      this.lastRewardShown = tally;
      this.rewardText.text = `${tally}`;
    }
    if (this.reducedMotion || opts.rewardCoins <= 0) {
      this.rewardText.visible = st.rewardScale > 0.01;
      if (this.rewardText.visible) {
        this.rewardText.scale.set(st.rewardScale);
        this.rewardText.alpha = st.rewardAlpha;
      }
    } else if (st.rewardScale > 0.01) {
      const popT = segmentProgress(this.elapsedMs, T.rewardCountPopStartMs, T.rewardCountPopMs);
      this.rewardText.visible = true;
      this.rewardText.scale.set(1 + 0.18 * Math.sin(popT * Math.PI));
      this.rewardText.alpha = 1;
    } else if (tally > 0) {
      const ratio = tally / opts.rewardCoins;
      this.rewardText.visible = true;
      this.rewardText.scale.set(0.84 + 0.14 * ratio);
      this.rewardText.alpha = clamp01(ratio * 2.5);
    } else {
      this.rewardText.visible = false;
    }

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
    this.continueButton.setInteractive(st.ctaInteractive && !this.coinFlyActive);

    if (opts.watchAdOffer) {
      this.watchAdButton.setAnimatedScale(st.secondaryCtaScale);
      this.watchAdButton.setInteractive(st.secondaryCtaInteractive && !this.coinFlyActive);
    }

    if (this.elapsedMs >= T.settledMs) this.settled = true;
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.resetCoinFly();
    this.onContinue = () => {};
    if (this.preEndCard && this.preEndCard !== this.slots.preEndCard) this.preEndCard.destroy?.();
    this.titleGrad.destroy();
    this.coinFaceGrad?.destroy();
    this.barFillGrad.destroy();
    this.crateGrad?.destroy();
    this.milestoneGlowGrad.destroy();
    this.hudImpactGlowGrad.destroy();
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
