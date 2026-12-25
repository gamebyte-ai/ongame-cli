// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** The kit's four screens: Splash, Lobby, Win and Fail (approved concept m_rys3xgrp).
 *
 * These classes are the LOOK only. Flow, asset progress easing, transitions, counters and the bar's
 * behaviour stay in their templates (shell-splash, shell-spine, ui-currency-chip, shell-bottom-nav).
 * Every slot is game-owned art centred on (0, 0): a logo, a backdrop, an avatar, a coin icon. Leave one out
 * and the kit's royal backdrop shows. Coordinates are viewport CSS pixels; call resize on every layout change.
 */
import * as PIXI from 'pixi.js';
import { StudioRewardSparkle } from './rewardSparkle.js';
import {
  STUDIO_PRAISE_WORDS, StudioCelebrationShout, StudioCoinFly, StudioFireworks,
  type StudioCoinFlySfxCue, type StudioShoutPalette, type StudioShoutPaletteKey,
} from './studioCelebration.js';
import {
  STUDIO_COPY, STUDIO_KIT, StudioButton,
  bundleCardMetrics, drawStudioAdIcon, drawStudioBrokenHeartIcon, easeOutCubic, fit, fitText,
  paintStudioBackdrop, paintStudioBundleCard, paintStudioBundleRibbon,
  paintStudioPanel, paintStudioRibbon, resolveBundleTheme, resolveStudioTheme, studioBundleGradients,
  studioCloseButton, studioCoinNode, studioText,
  type StudioBundleTheme, type StudioBundleThemeInput, type StudioButtonKind, type StudioThemeId,
} from './studioKitTheme.js';

export interface StudioInsets { top?: number; bottom?: number }

/** Backdrop: the kit gradient, with the game's own backdrop art (cover-fit) over it when given. */
class Backdrop extends PIXI.Container {
  private readonly g = new PIXI.Graphics();
  private readonly art?: PIXI.Container;
  private readonly themeId?: StudioThemeId;
  public constructor(art?: PIXI.Container, themeId?: StudioThemeId) {
    super();
    this.art = art;
    this.themeId = themeId;
    this.addChild(this.g);
    if (art) this.addChild(art);
  }
  public resize(width: number, height: number): void {
    paintStudioBackdrop(this.g, width, height, this.themeId);
    if (!this.art) return;
    this.art.scale.set(1);
    const b = this.art.getLocalBounds();
    this.art.scale.set(Math.max(width / Math.max(1, b.width), height / Math.max(1, b.height)));
    this.art.position.set(width / 2, height / 2);
  }
}

export interface StudioSplashSlots { logo?: PIXI.Container; backdrop?: PIXI.Container; theme?: StudioThemeId }

/** Splash: the game's logo big in the upper half, "Loading..." and a gold bar near the bottom. */
export class StudioSplash extends PIXI.Container {
  private readonly backdrop: Backdrop;
  private readonly track = new PIXI.Graphics();
  private readonly fill = new PIXI.Graphics();
  private readonly caption: PIXI.Text;
  private readonly slots: StudioSplashSlots;
  private progress = 0;
  private barBox = { x: 0, y: 0, w: 0, h: 22 };
  public constructor(slots: StudioSplashSlots = {}) {
    super();
    this.slots = slots;
    this.label = 'studio-splash';
    this.backdrop = new Backdrop(slots.backdrop, slots.theme);
    this.caption = studioText(STUDIO_COPY.loading, 22, undefined, slots.theme);
    this.addChild(this.backdrop, this.track, this.fill, this.caption);
    if (slots.logo) this.addChild(slots.logo);
  }
  public resize(width: number, height: number, insets: StudioInsets = {}): void {
    const p = resolveStudioTheme(this.slots.theme).palette;
    this.backdrop.resize(width, height);
    if (this.slots.logo) {
      fit(this.slots.logo, width * 0.72, height * 0.36);
      this.slots.logo.position.set(width / 2, height * 0.4);
    }
    const w = Math.min(320, width * 0.68), y = height - (insets.bottom ?? 0) - 110;
    this.barBox = { x: (width - w) / 2, y, w, h: 22 };
    this.caption.position.set(width / 2, y - 26);
    this.track.clear().roundRect(this.barBox.x - 4, y - 4, w + 8, 30, 15).fill(p.goldDeep)
      .roundRect(this.barBox.x, y, w, 22, 11).fill(p.navy);
    this.setProgress(this.progress);
  }
  /** `shown` is 0-1: the eased value from the splash template, never a fake timer. */
  public setProgress(shown: number): void {
    const p = resolveStudioTheme(this.slots.theme).palette;
    this.progress = Math.min(1, Math.max(0, shown));
    const { x, y, w, h } = this.barBox;
    const fw = Math.max(h, w * this.progress);
    this.fill.clear().roundRect(x, y, fw, h, h / 2).fill(p.gold)
      .roundRect(x + 4, y + 3, fw - 8, h * 0.35, h * 0.2).fill({ color: 0xffffff, alpha: 0.45 });
    this.fill.visible = this.progress > 0;
  }
}

export interface StudioLobbySlots { avatar?: PIXI.Container; backdrop?: PIXI.Container; levelArt?: PIXI.Container; theme?: StudioThemeId }

/** The text in the lives pill: "Full" at max, else the time to the next life as mm:ss (Cube Land). */
export function studioLivesCaption(lives: number, max: number, msToNext: number): string {
  if (lives >= max) return STUDIO_COPY.livesFull;
  const s = Math.max(0, Math.ceil(msToNext / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Lobby: avatar top-left, lives and coins chips beside it, the level card and PLAY above the bottom bar.
 *  Mount the template:ui-currency-chip counters at `chipSlots`; pass the bar's `contentBottom` to resize.
 *  The lives chip uses the template's `on-icon` layout (the count sits in the heart); the lobby draws the pill
 *  behind it with "Full" or the mm:ss timer (`setLivesCaption`). The whole pill is one tap target (`onLives`). */
export class StudioLobby extends PIXI.Container {
  public onPlay: () => void = () => {};
  public onLives: () => void = () => {};
  public readonly chipSlots = { lives: new PIXI.Point(), coins: new PIXI.Point() };
  private readonly backdrop: Backdrop;
  private readonly ring = new PIXI.Graphics();
  private readonly livesPill = new PIXI.Graphics();
  private readonly livesCaption: PIXI.Text;
  private readonly card = new PIXI.Graphics();
  private readonly ribbon = new PIXI.Graphics();
  private readonly levelText: PIXI.Text;
  private readonly slots: StudioLobbySlots;
  private readonly play: StudioButton;
  private livesCaptionMaxW = 70;
  public constructor(slots: StudioLobbySlots = {}, level = 1) {
    super();
    this.slots = slots;
    this.label = 'studio-lobby';
    this.backdrop = new Backdrop(slots.backdrop, slots.theme);
    this.livesCaption = studioText(STUDIO_COPY.livesFull, 18, undefined, slots.theme);
    this.levelText = studioText('', 26, undefined, slots.theme);
    this.play = new StudioButton(STUDIO_COPY.play, 'green', { width: 210, height: 82 }, undefined, { breathe: true, theme: slots.theme });
    this.livesPill.eventMode = 'static';
    this.livesPill.cursor = 'pointer';
    this.livesPill.on('pointertap', () => this.onLives());
    this.addChild(this.backdrop, this.card, this.ribbon, this.levelText, this.play, this.ring, this.livesPill, this.livesCaption);
    if (slots.levelArt) this.addChild(slots.levelArt);
    if (slots.avatar) this.addChild(slots.avatar);
    this.play.onPress = () => this.onPlay();
    this.setLevel(level);
  }
  public setLevel(level: number): void { this.levelText.text = `${STUDIO_COPY.level} ${level}`; }
  /** Pass `studioLivesCaption(...)` once a second while the lobby shows; keeps uniform unstretched scale. */
  public setLivesCaption(text: string): void {
    if (this.livesCaption.text === text) return;
    this.livesCaption.text = text;
    fitText(this.livesCaption, this.livesCaptionMaxW);
  }
  /** Stops PLAY's idle pulse for a player who asked for reduced motion. */
  public setReducedMotion(reduced: boolean): void { this.play.setBreathe(!reduced); }
  /** `contentBottom` is the bottom bar's `nav.contentBottom` (or the screen bottom when the bar is hidden). */
  public resize(width: number, height: number, contentBottom: number, insets: StudioInsets = {}): void {
    const spec = resolveStudioTheme(this.slots.theme);
    const p = spec.palette;
    this.backdrop.resize(width, height);
    const top = (insets.top ?? 0) + 14, r = 32;
    this.ring.clear();
    if (this.slots.avatar) {
      this.ring.circle(16 + r, top + r, r).fill(p.navy).stroke({ width: 5, color: spec.ribbonBorder });
      fit(this.slots.avatar, r * 1.6, r * 1.6);
      this.slots.avatar.position.set(16 + r, top + r);
    }
    const chipX = 16 + 2 * r + 14;
    this.chipSlots.lives.set(chipX, top + r);
    this.chipSlots.coins.set(chipX + (width - chipX) / 2, top + r);
    // The heart (the chip's icon, about 40 px) covers the pill's left end; the caption sits centred in the rest.
    const pillX = chipX + 16, pillW = Math.max(70, this.chipSlots.coins.x - 10 - pillX), pillH = 34;
    this.livesPill.clear().roundRect(pillX, top + r - pillH / 2, pillW, pillH, pillH / 2).fill(p.navy)
      .stroke({ width: 3, color: spec.ribbonBorder });
    this.livesPill.hitArea = new PIXI.Rectangle(chipX, top + r - 22, pillX + pillW - chipX, 44);
    this.livesCaptionMaxW = Math.max(44, pillW - 28);
    this.livesCaption.anchor.set(0.5);
    this.livesCaption.position.set(pillX + 14 + (pillW - 14) / 2, top + r);
    fitText(this.livesCaption, this.livesCaptionMaxW);
    const cw = Math.min(330, width - 48), ch = 170, cx = width / 2;
    const playY = contentBottom - 70, cardY = Math.min(playY - 70 - ch, (top + 2 * r + playY) / 2 - ch / 2);
    paintStudioPanel(this.card, cx - cw / 2, cardY, cw, ch, 22, spec.id);
    paintStudioRibbon(this.ribbon, cx, cardY, Math.min(190, cw * 0.6), 40, 'royal', spec.id);
    this.levelText.position.set(cx, cardY - 2);
    if (this.slots.levelArt) {
      fit(this.slots.levelArt, cw - 40, ch - 50);
      this.slots.levelArt.position.set(cx, cardY + ch / 2 + 8);
    }
    this.play.position.set(cx, playY);
  }
  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPlay = this.onLives = () => {};
    super.destroy(options ?? { children: true });
  }
}

const HUD_GLOW_POOL = 4;
const HUD_SPARK_POOL = 24;

/** HUD motion measured from Cube Land: chips slide in over 0.5 s (OutCubic); a chip punches to 1.18 with a
 *  single-shape radial glow pulse and a 6-glint star burst when a flying coin lands. Add it above the HUD and
 *  call update(dt) each frame. */
export class StudioHudFx extends PIXI.Container {
  private readonly slides: { node: PIXI.Container; y: number; dy: number; t: number }[] = [];
  private readonly punches = new Map<PIXI.Container, { t: number; base: number }>();
  private readonly glowPool: { g: PIXI.Graphics; active: boolean; t: number }[] = [];
  private readonly sparkPool: { g: PIXI.Graphics; active: boolean; vx: number; vy: number; t: number }[] = [];
  private glowGrad: PIXI.FillGradient | null = null;
  private reduced = false;
  public constructor() {
    super();
    this.label = 'studio-hud-fx';
    this.eventMode = 'none';
  }
  public setReducedMotion(reduced: boolean): void { this.reduced = reduced; }
  private ensurePools(): void {
    if (this.glowGrad) return;
    this.glowGrad = new PIXI.FillGradient({
      type: 'radial',
      center: { x: 0.5, y: 0.5 }, innerRadius: 0,
      outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
      colorStops: [
        { offset: 0, color: 'rgba(255, 240, 148, 0.88)' },
        { offset: 0.55, color: 'rgba(255, 210, 74, 0.36)' },
        { offset: 1, color: 'rgba(255, 210, 74, 0)' },
      ],
    });
    for (let i = 0; i < HUD_GLOW_POOL; i++) {
      const g = new PIXI.Graphics().circle(0, 0, 34).fill(this.glowGrad);
      g.blendMode = 'add';
      g.visible = false;
      this.addChild(g);
      this.glowPool.push({ g, active: false, t: 0 });
    }
    for (let i = 0; i < HUD_SPARK_POOL; i++) {
      const g = new PIXI.Graphics().star(0, 0, 4, 8, 2.8).fill(STUDIO_KIT.goldShine);
      g.visible = false;
      this.addChild(g);
      this.sparkPool.push({ g, active: false, vx: 0, vy: 0, t: 0 });
    }
  }
  /** Slides HUD nodes in from `dy` px above their placed position. Call after the layout placed them. */
  public slideIn(nodes: readonly PIXI.Container[], dy = -90): void {
    if (this.reduced) return;
    for (const node of nodes) {
      this.slides.push({ node, y: node.y, dy, t: 0 });
      node.y += dy;
    }
  }
  /** A coin landed on `chip`: punch its scale, flash a pooled radial glow pulse, and burst 6 pooled 4-point glints. */
  public arrive(chip: PIXI.Container, x: number, y: number): void {
    if (this.reduced) return;
    this.ensurePools();
    const cur = this.punches.get(chip);
    this.punches.set(chip, { t: 0, base: cur?.base ?? chip.scale.x });
    let glowSlot = this.glowPool[0];
    for (const slot of this.glowPool) {
      if (!slot.active) { glowSlot = slot; break; }
      if (slot.t > glowSlot.t) glowSlot = slot;
    }
    glowSlot.active = true;
    glowSlot.t = 0;
    glowSlot.g.visible = true;
    glowSlot.g.alpha = 1;
    glowSlot.g.position.set(x, y);
    glowSlot.g.scale.set(0.55);

    let spawned = 0;
    for (let pass = 0; pass < 2 && spawned < 6; pass++) {
      for (const s of this.sparkPool) {
        if (spawned >= 6) break;
        if (pass === 0 && s.active) continue;
        const a = -Math.PI / 2 + (spawned / 6) * Math.PI * 2, v = 74 + 34 * Math.random();
        s.active = true;
        s.t = 0;
        s.vx = Math.cos(a) * v;
        s.vy = Math.sin(a) * v;
        s.g.visible = true;
        s.g.alpha = 1;
        s.g.scale.set(1);
        s.g.position.set(x, y);
        spawned++;
      }
    }
  }
  public update(dt: number): void {
    for (let i = this.slides.length - 1; i >= 0; i--) {
      const s = this.slides[i];
      s.t = Math.min(1, s.t + dt / 0.5);
      s.node.y = s.y + s.dy * (1 - easeOutCubic(s.t));
      if (s.t === 1) this.slides.splice(i, 1);
    }
    if (this.punches.size) for (const [chip, p] of this.punches) {
      p.t = Math.min(1, p.t + dt / 0.26);
      chip.scale.set(p.base * (1 + 0.18 * Math.sin(p.t * Math.PI)));
      if (p.t === 1) this.punches.delete(chip);
    }
    for (const gl of this.glowPool) {
      if (!gl.active) continue;
      gl.t += dt / 0.32;
      const u = Math.min(1, gl.t);
      gl.g.scale.set(0.55 + easeOutCubic(u) * 0.95);
      gl.g.alpha = Math.max(0, 1 - u);
      if (gl.t >= 1) { gl.active = false; gl.g.visible = false; }
    }
    for (const s of this.sparkPool) {
      if (!s.active) continue;
      s.t += dt / 0.5;
      s.g.position.set(s.g.x + s.vx * dt, s.g.y + s.vy * dt);
      s.g.alpha = Math.max(0, 1 - s.t);
      s.g.scale.set(1 - 0.5 * Math.min(1, s.t));
      if (s.t >= 1) { s.active = false; s.g.visible = false; }
    }
  }
  public override destroy(options?: PIXI.DestroyOptions): void {
    this.glowGrad?.destroy();
    this.glowGrad = null;
    super.destroy(options ?? { children: true });
  }
}

/** Cube Land progression rule: the lobby stays closed through `STUDIO_DIRECT_NEXT_UNTIL_LEVEL`, so each win goes
 *  straight to the next level. After it, tapping Claim collects coins and returns to Home.
 *  11 is Cube Land's own number: its `MainMenuLevel` is 12, the first level with a lobby (read from the 0.6.9 build). */
export type StudioWinFlowMode = 'direct-next' | 'claim-to-home';
export const STUDIO_DIRECT_NEXT_UNTIL_LEVEL = 11;

export function resolveStudioWinFlow(
  level: number,
  directNextUntilLevel = STUDIO_DIRECT_NEXT_UNTIL_LEVEL,
): StudioWinFlowMode {
  return level <= directNextUntilLevel ? 'direct-next' : 'claim-to-home';
}

/** True once the player's current level is past the gameplay-only levels. Ask it at launch (lobby or straight into
 *  the level), when Settings opens in a level, and before any other route to Home. */
export function isStudioLobbyOpen(level: number, directNextUntilLevel = STUDIO_DIRECT_NEXT_UNTIL_LEVEL): boolean {
  return resolveStudioWinFlow(level, directNextUntilLevel) === 'claim-to-home';
}

export function studioWinCtaLabel(flow: StudioWinFlowMode): string {
  return flow === 'claim-to-home' ? STUDIO_COPY.claim : STUDIO_COPY.continue;
}

export type StudioResultMode = 'win' | 'fail';
export interface StudioResultSlots {
  /** Win: the reward's front-facing circular coin icon. Fail: the price's coin icon. About 34 px. */
  coin?: PIXI.Container;
  /** Win: forged circular front-facing coin texture for the balanced coin pile and HUD coin flight. */
  coinTexture?: PIXI.Texture;
  /** Win: forged crisp cleanly-cut high-res star texture for the 3-star row. */
  starTexture?: PIXI.Texture;
  /** Fail: the game's broken-heart or lost-item art, about 110 px. Defaults to Mosaic Pop broken heart. */
  loss?: PIXI.Container;
  /** The video icon on the "CLAIM 2X" ad button, about 26 px. Defaults to a drawn one. */
  adIcon?: PIXI.Container;
}
export interface StudioResultHudTarget {
  /** The HUD coin pill container to punch and glow when each coin arrives. */
  chip?: PIXI.Container;
  /** Target X in StudioResultCard local coordinates (top-left HUD coin pill centre). */
  x: number;
  /** Target Y in StudioResultCard local coordinates (top-left HUD coin pill centre). */
  y: number;
  /** Optional StudioHudFx instance to drive pill punch, radial glow, and arrival sparks. */
  hudFx?: StudioHudFx;
}
export interface StudioResultOptions {
  /** Win: earned stars. Wins always award 3 stars by default; pass 0 only for a starless mode. */
  stars?: 0 | 1 | 2 | 3;
  reward?: number;
  /** The level just played. Win: picks direct-next or Claim-to-Home. Fail: while the lobby is
   *  closed, hides the × and "You will lose a life"; Give Up restarts the level. */
  level?: number;
  /** Last level played with the lobby closed (default `STUDIO_DIRECT_NEXT_UNTIL_LEVEL`). */
  directNextUntilLevel?: number;
  /** Explicit override for 'direct-next' vs 'claim-to-home' flow. */
  flowMode?: StudioWinFlowMode;
  /** Win: balanced coin pile count shown on the win card (default 6, clamped 3..7). */
  coinPileCount?: number;
  /** Fail: what the extra moves cost, for example { label: '+5 Moves', price: STUDIO_PLAY_ON_PRICES[0] }. */
  continueOffer?: { label: string; price: number };
  /** Fail: false for a game with no lives; hides "You will lose a life". */
  lives?: boolean;
  /** Win: false hides "CLAIM 2X" at first. The studio's Cube Land baseline offers it from level 11 while a rewarded
   *  ad is ready (studio ad rules, not re-measured in this repo); keep it live with `bindDoubleOffer`. */
  doubleOffer?: boolean;
  /** Starter theme override ('royal-blue-gold' | 'bead-bay'); defaults to active studio theme. */
  theme?: StudioThemeId;
  /** Win: Juicy Sort climbing fireworks & willow bursts behind the card (default true). */
  fireworks?: boolean;
  /** Win: Juicy Sort glossy arched celebration shout ("Amazing!") played as a separate pre-end-card interstitial
   *  before the end card appears (default true -> "Amazing!"). Pass a custom word or false to hide. */
  celebrationShout?: boolean | string;
  /** Optional palette for the celebration shout ('golden-mango' | 'berry-gold' | 'coastal-sky' | 'sunset-coral'). */
  celebrationPalette?: StudioShoutPaletteKey | StudioShoutPalette;
  /** Win: play celebrationShout as a separate pre-end-card interstitial before revealing the card (default true). */
  preInterstitial?: boolean;
  /** Win: duration in seconds for the separate "Amazing!" pre-end-card interstitial (default 1.25). */
  interstitialSeconds?: number;
  /** Win: optional HUD coin pill target so tapping Continue/Claim flies sparkling coins to the HUD pill with SFX. */
  hudCoinTarget?: StudioResultHudTarget;
  /** Win: SFX hook for rapid pitir-pitir coin collect chimes ('coin-count-chime' | 'coin-hit-hud'). */
  onPlaySfx?: (cue: StudioCoinFlySfxCue) => void;
}

/** Cube Land's title glow burst, one play of 1 s: opacity and scale keyframes at (seconds, value). */
const GLOW_ALPHA = [[0, 0], [0.067, 1], [0.217, 0.4], [1, 0]] as const;
const GLOW_SCALE = [[0, 0.8], [0.333, 1.5], [1, 0.3]] as const;
function keyframe(keys: readonly (readonly [number, number])[], t: number): number {
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
    }
  }
  return keys[keys.length - 1][1];
}
/** Title type-in: one letter every 0.03 s, each scaling down from 2x over 0.3 s. Confetti starts at 1 s. */
const LETTER_GAP = 0.03, LETTER_SECONDS = 0.3, CONFETTI_AT = 1, CONFETTI_PER_SIDE = 100;
const CONFETTI_COLOURS = [STUDIO_KIT.gold, STUDIO_KIT.sky, STUDIO_KIT.red, STUDIO_KIT.green, 0xffffff];
const DEFAULT_INTERSTITIAL_SECONDS = 1.25;
const INTERSTITIAL_EXIT_SECONDS = 0.24;
/** Balanced 6-coin pyramid offsets (x, y) so the win coin pile feels rich without overcrowding. */
const COIN_PILE_OFFSETS: readonly (readonly [number, number])[] = Object.freeze([
  [-26, 8], [26, 8], [0, 10], [-14, -6], [14, -6], [0, -16], [0, 0],
]);

interface Confetto { s: PIXI.Sprite; vx: number; vy: number; spin: number; life: number }

/** The end card over the game: "Perfect!" on a win, "Out of Moves" on a fail.
 *  - Win opens with a separate animated "Amazing!" pre-end-card interstitial over Juicy Sort fireworks, then
 *    transitions cleanly to the win card (never cramming "Amazing!" into the card header).
 *  - Wins always award 3 bright earned stars (with animated StudioRewardSparkle glints), a balanced coin pile
 *    with real animated sparkles, and optional coin-to-HUD flight with pitir-pitir SFX + HUD pill punch/glow.
 *  - While the lobby is closed, wins use direct-next ("Continue"); later levels switch to Cube Land Claim-to-Home ("Claim").
 *  - Fail defaults to a Mosaic Pop broken-heart visual with extra-moves offer + Give Up + close button. */
export class StudioResultCard extends PIXI.Container {
  public onContinue: () => void = () => {};
  public onDouble: () => void = () => {};
  public onBuyMoves: () => void = () => {};
  public onGiveUp: () => void = () => {};
  public onClose: () => void = () => {};
  public readonly mode: StudioResultMode;
  public readonly flowMode: StudioWinFlowMode;
  private readonly scrim = new PIXI.Graphics();
  private readonly fireworks?: StudioFireworks;
  private readonly shout?: StudioCelebrationShout;
  private readonly cardLayer = new PIXI.Container();
  private readonly glow = new PIXI.Graphics();
  private readonly card = new PIXI.Graphics();
  private readonly ribbon = new PIXI.Graphics();
  private readonly title = new PIXI.Container();
  private readonly letters: PIXI.Text[] = [];
  private readonly titleWidth: number;
  private readonly body = new PIXI.Container();
  private readonly buttons: StudioButton[] = [];
  private readonly sparkleLayer = new PIXI.Container();
  private readonly sparkles: { fx: StudioRewardSparkle; on: PIXI.Container }[] = [];
  private readonly confettiLayer = new PIXI.Container();
  private readonly confetti: Confetto[] = [];
  private coinFly?: StudioCoinFly;
  private readonly interstitialDuration: number;
  private rewardNode?: PIXI.Container;
  private lossArt?: PIXI.Container;
  private glowFill: PIXI.FillGradient | null = null;
  private close?: PIXI.Graphics;
  private double?: StudioButton;
  private unwatchDouble?: () => void;
  private size?: { width: number; height: number };
  private readonly slots: StudioResultSlots;
  private readonly options: StudioResultOptions;
  private age = 0;
  private reduced = false;
  private confettiThrown = false;
  public constructor(mode: StudioResultMode, slots: StudioResultSlots = {}, options: StudioResultOptions = {}) {
    super();
    this.mode = mode;
    this.slots = slots;
    this.options = options;
    this.label = `studio-${mode}`;
    const spec = resolveStudioTheme(options.theme);
    const win = mode === 'win';
    this.flowMode = options.flowMode ?? (options.level !== undefined
      ? resolveStudioWinFlow(options.level, options.directNextUntilLevel)
      : 'direct-next');
    const useShout = win && options.celebrationShout !== false;
    const usePreInterstitial = useShout && options.preInterstitial !== false;
    this.interstitialDuration = usePreInterstitial
      ? Math.max(0.4, options.interstitialSeconds ?? DEFAULT_INTERSTITIAL_SECONDS)
      : 0;

    for (const ch of win ? STUDIO_COPY.win : STUDIO_COPY.fail) {
      const t = studioText(ch, win ? 48 : 34, win ? spec.palette.gold : spec.palette.text, spec.id);
      this.letters.push(t);
      this.title.addChild(t);
    }
    let x = 0;
    for (const t of this.letters) {
      const adv = t.width - (win ? 6 : 4); // the outline overlaps the next letter, as in one Text
      t.x = x + adv / 2;
      x += adv;
    }
    for (const t of this.letters) t.x -= x / 2;
    this.titleWidth = x; // the rest width; the letters start at 2x while they type in
    this.glow.alpha = 0;
    this.confettiLayer.eventMode = this.glow.eventMode = 'none';
    this.scrim.eventMode = 'static'; // swallows taps on the game behind
    this.addChild(this.scrim);
    if (win && options.fireworks !== false) {
      this.fireworks = new StudioFireworks();
      this.addChild(this.fireworks);
    }
    this.cardLayer.label = 'studio-result-card-layer';
    this.cardLayer.addChild(this.glow, this.card, this.ribbon, this.title, this.body, this.sparkleLayer);
    this.addChild(this.cardLayer);
    if (win) {
      this.buildWin();
    } else {
      this.buildFail();
    }
    if (useShout) {
      const word = typeof options.celebrationShout === 'string' ? options.celebrationShout : STUDIO_PRAISE_WORDS[0];
      this.shout = new StudioCelebrationShout({
        word,
        fontSize: 54,
        theme: spec.id,
        palette: options.celebrationPalette,
      });
      this.addChild(this.shout);
    }
    this.addChild(this.confettiLayer);
    this.update(0);
  }

  /** 'interstitial' while the separate "Amazing!" celebration plays; 'card' once the end card is shown. */
  public get phase(): 'interstitial' | 'card' {
    return !this.reduced && this.interstitialDuration > 0 && this.age < this.interstitialDuration
      ? 'interstitial'
      : 'card';
  }

  /** Immediately skips the pre-end-card "Amazing!" interstitial and opens the end card. */
  public skipInterstitial(): void {
    if (this.interstitialDuration > 0 && this.age < this.interstitialDuration) {
      this.age = this.interstitialDuration;
      this.update(0);
    }
  }

  private ensureCoinFly(): StudioCoinFly {
    if (!this.coinFly) {
      this.coinFly = new StudioCoinFly({
        count: this.options.coinPileCount ?? 6,
        coinTexture: this.slots.coinTexture,
        theme: resolveStudioTheme(this.options.theme).id,
      });
      this.coinFly.setReducedMotion(this.reduced);
      this.addChildAt(this.coinFly, Math.max(0, this.children.indexOf(this.confettiLayer)));
    }
    return this.coinFly;
  }

  /** Launches sparkling coins from the end-card reward pile to the HUD coin pill with pitir-pitir SFX and pill feedback. */
  public flyCoinsToHud(target: StudioResultHudTarget, onComplete?: () => void): void {
    if (this.mode !== 'win') {
      onComplete?.();
      return;
    }
    const fly = this.ensureCoinFly();
    const fromX = this.rewardNode?.x ?? (this.size ? this.size.width / 2 : 195);
    const fromY = this.rewardNode?.y ?? (this.size ? this.size.height / 2 : 422);
    fly.launch({
      fromX,
      fromY,
      toX: target.x,
      toY: target.y,
      count: this.options.coinPileCount ?? 6,
      onPlaySfx: (cue) => this.options.onPlaySfx?.(cue),
      onArrive: () => {
        if (target.chip && target.hudFx) {
          target.hudFx.arrive(target.chip, target.x, target.y);
        }
      },
      onComplete,
    });
  }

  private sparkle(on: PIXI.Container, size: number, count: number): void {
    const fx = new StudioRewardSparkle({ size, count });
    this.sparkles.push({ fx, on });
    this.sparkleLayer.addChild(fx);
  }

  /** Call every frame with the frame time in seconds: plays the Amazing interstitial, fireworks, card reveal, coin fly, and sparkles. */
  public update(dt: number): void {
    this.fireworks?.update(dt);
    this.coinFly?.update(dt);
    this.age += dt;

    // Phase 1: separate animated "Amazing!" pre-end-card interstitial before the end card opens.
    if (this.shout) {
      if (this.phase === 'interstitial') {
        this.shout.visible = true;
        this.shout.update(dt);
        const exitStart = Math.max(0.2, this.interstitialDuration - INTERSTITIAL_EXIT_SECONDS);
        const p = this.age > exitStart ? Math.min(1, (this.age - exitStart) / INTERSTITIAL_EXIT_SECONDS) : 0;
        this.shout.alpha = 1 - p;
        this.shout.scale.set(1 + p * 0.14);
        this.cardLayer.visible = false;
        return;
      }
      this.shout.visible = this.interstitialDuration === 0;
      if (this.shout.visible) this.shout.update(dt);
    }

    this.cardLayer.visible = true;
    for (const { fx } of this.sparkles) fx.update(dt);
    const cardAge = Math.max(0, this.age - this.interstitialDuration);
    const beforeCard = Math.max(0, cardAge - dt);
    const t = this.reduced ? Infinity : cardAge;
    // The type-in and glow end by about 1 s; past that only the first call after the end still paints.
    const openEnd = Math.max(1, this.letters.length * LETTER_GAP + LETTER_SECONDS);
    if (beforeCard <= openEnd || dt === 0) {
      for (let i = 0; i < this.letters.length; i++) {
        const l = this.letters[i], k = Math.min(1, Math.max(0, (t - i * LETTER_GAP) / LETTER_SECONDS));
        l.alpha = Math.min(1, k * 4);
        l.scale.set(2 - easeOutCubic(k));
      }
      this.glow.alpha = keyframe(GLOW_ALPHA, t);
      this.glow.scale.set(keyframe(GLOW_SCALE, t));
    }
    if (this.mode === 'win' && !this.reduced && !this.confettiThrown && cardAge >= CONFETTI_AT) {
      this.confettiThrown = true;
      this.throwConfetti();
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life += dt;
      c.vy += 900 * dt;
      c.vx *= 1 - 1.2 * dt;
      c.s.position.set(c.s.x + c.vx * dt, c.s.y + c.vy * dt);
      c.s.rotation += c.spin * dt;
      c.s.scale.y = 0.3 + 0.7 * Math.abs(Math.cos(c.life * c.spin * 1.5));
      if (c.life > 2.2) c.s.alpha = Math.max(0, 1 - (c.life - 2.2) / 0.6);
      if (c.life > 2.8 || (this.size && c.s.y > this.size.height + 20)) {
        c.s.destroy();
        this.confetti[i] = this.confetti[this.confetti.length - 1];
        this.confetti.pop();
      }
    }
  }

  private throwConfetti(): void {
    const width = this.size?.width ?? 390, startY = (this.size?.height ?? 844) * 0.3;
    for (const side of [-1, 1]) {
      for (let i = 0; i < CONFETTI_PER_SIDE; i++) {
        const s = new PIXI.Sprite(PIXI.Texture.WHITE);
        s.anchor.set(0.5);
        s.width = 6 + Math.random() * 5;
        s.height = 9 + Math.random() * 6;
        s.tint = CONFETTI_COLOURS[i % CONFETTI_COLOURS.length];
        s.position.set(side < 0 ? 0 : width, startY + Math.random() * 30);
        const a = (side < 0 ? -Math.PI / 4 : -Math.PI * 0.75) + (Math.random() - 0.5) * 0.8;
        const v = 350 + Math.random() * 500;
        this.confetti.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: (Math.random() - 0.5) * 14, life: Math.random() * 0.15 });
        this.confettiLayer.addChild(s);
      }
    }
  }

  /** Honour prefers-reduced-motion: skips the interstitial, shows the title at once, no burst/fireworks/confetti/glints. */
  public setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    for (const { fx } of this.sparkles) fx.setReducedMotion(reduced);
    this.fireworks?.setReducedMotion(reduced);
    this.shout?.setReducedMotion(reduced);
    this.coinFly?.setReducedMotion(reduced);
    this.update(0);
  }

  /** Win: shows or hides "CLAIM 2X" while the card is open. */
  public setDoubleOffer(shown: boolean): void {
    if (!this.double || this.double.visible === shown) return;
    this.double.visible = shown;
    if (this.size) this.resize(this.size.width, this.size.height);
  }

  /** Win: follows a readiness watcher, e.g. `card.bindDoubleOffer(cb => watchRewardedReady(cb, 'double'))`.
   *  The card stops the watcher when it is destroyed. */
  public bindDoubleOffer(watch: (onChange: (ready: boolean) => void) => () => void): void {
    this.unwatchDouble?.();
    this.unwatchDouble = watch(ready => this.setDoubleOffer(ready));
  }

  private button(label: string, kind: 'green' | 'red' | 'blue', press: () => void, icon?: PIXI.Container, width = 230): StudioButton {
    const b = new StudioButton(label, kind, { width, height: 60 }, icon, { breathe: kind === 'green', theme: this.options.theme });
    b.onPress = press;
    this.buttons.push(b);
    this.cardLayer.addChild(b);
    return b;
  }

  private buildWin(): void {
    const spec = resolveStudioTheme(this.options.theme);
    const p = spec.palette;
    // Wins always earn all 3 bright stars (never dimmed 1-of-3 or 2-of-3 stars); pass 0 only for starless games.
    const showStars = this.options.stars !== 0;
    if (showStars) {
      for (let i = 0; i < 3; i++) {
        let s: PIXI.Container;
        if (this.slots.starTexture) {
          const sp = new PIXI.Sprite(this.slots.starTexture);
          sp.anchor.set(0.5);
          fit(sp, 68, 68);
          s = sp;
        } else {
          s = new PIXI.Graphics().star(0, 0, 5, 34, 16).fill(p.gold)
            .stroke({ width: 4, color: spec.frameBorder });
        }
        s.label = `star-${i}`;
        this.body.addChild(s);
        this.sparkle(s, i === 1 ? 82 : 68, 3);
      }
    }
    // Balanced coin pile (default 6 circular front-facing coins) with real animated StudioRewardSparkle glints.
    const pile = new PIXI.Container();
    pile.label = 'coin-pile';
    const pileCount = Math.max(3, Math.min(COIN_PILE_OFFSETS.length, Math.round(this.options.coinPileCount ?? 6)));
    for (let i = 0; i < pileCount; i++) {
      const [ox, oy] = COIN_PILE_OFFSETS[i];
      const coin = studioCoinNode(30, this.slots.coinTexture, spec.id);
      coin.position.set(ox, oy);
      pile.addChild(coin);
    }
    this.body.addChild(pile);
    this.sparkle(pile, 72, 3);

    const reward = new PIXI.Container();
    reward.label = 'reward';
    const band = paintStudioRibbon(new PIXI.Graphics(), 0, 0, 150, 46, 'red', spec.id);
    const amount = studioText(`+${this.options.reward ?? 0}`, 30, undefined, spec.id);
    reward.addChild(band, amount);
    const coinArt = this.slots.coin ?? studioCoinNode(36, this.slots.coinTexture, spec.id);
    if (this.slots.coin) fit(coinArt, 36, 36);
    coinArt.x = -40;
    amount.x = 18;
    reward.addChild(coinArt);
    this.sparkle(coinArt, 36, 2);
    this.rewardNode = reward;
    this.body.addChild(reward);

    const primaryLabel = studioWinCtaLabel(this.flowMode);
    this.button(primaryLabel, 'green', () => {
      if (this.coinFly?.isFlying) return;
      if (this.options.hudCoinTarget) {
        this.flyCoinsToHud(this.options.hudCoinTarget, () => this.onContinue());
      } else {
        this.onContinue();
      }
    }, undefined, 140);
    this.double = this.button(STUDIO_COPY.watchAdDouble, 'blue', () => this.onDouble(),
      this.slots.adIcon ?? drawStudioAdIcon(26, this.options.theme), 140);
    this.double.visible = this.options.doubleOffer !== false;
  }

  private buildFail(): void {
    const spec = resolveStudioTheme(this.options.theme);
    this.lossArt = this.slots.loss ?? drawStudioBrokenHeartIcon(96, spec.id);
    this.body.addChild(this.lossArt);
    const { level, flowMode, directNextUntilLevel } = this.options;
    const lobbyClosed = flowMode ? flowMode === 'direct-next' : level !== undefined && !isStudioLobbyOpen(level, directNextUntilLevel);
    if (this.options.lives !== false && !lobbyClosed) this.body.addChild(studioText(STUDIO_COPY.loseLife, 22, undefined, spec.id));
    const offer = this.options.continueOffer;
    if (offer) this.button(`${offer.label}  ${offer.price}`, 'green', () => this.onBuyMoves(), this.slots.coin);
    this.button(STUDIO_COPY.giveUp, 'red', () => this.onGiveUp());
    if (lobbyClosed) return;
    this.close = studioCloseButton(20, () => this.onClose(), spec.id);
    this.cardLayer.addChild(this.close);
  }

  public resize(width: number, height: number): void {
    const firstResize = !this.size;
    this.size = { width, height };
    const spec = resolveStudioTheme(this.options.theme);
    this.scrim.clear().rect(0, 0, width, height).fill(spec.scrim.result);
    if (this.fireworks) {
      if (firstResize) this.fireworks.start(width, height);
      else this.fireworks.resize(width, height);
    }
    const win = this.mode === 'win';
    const hasStars = win && this.options.stars !== 0;
    const stackedShout = Boolean(this.shout && this.interstitialDuration === 0);
    const cw = Math.min(330, width - 40), ch = win ? (hasStars ? 426 : 336) : 440, cx = width / 2, cy = height / 2 + (stackedShout ? 34 : 10);
    const top = cy - ch / 2;
    if (this.shout) {
      this.shout.setMaxWidth(Math.min(340, width - 36));
      if (this.interstitialDuration > 0) {
        this.shout.position.set(cx, height * 0.42);
      } else {
        this.shout.position.set(cx, Math.max(66, top - 62));
      }
    }
    const rgb = win ? '255, 236, 150' : '255, 90, 80';
    this.glowFill ??= new PIXI.FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
      colorStops: [{ offset: 0, color: `rgba(${rgb}, ${win ? 0.9 : 0.85})` }, { offset: 1, color: `rgba(${rgb}, 0)` }],
    });
    this.glow.clear().circle(0, 0, cw * 0.6).fill(this.glowFill);
    this.glow.position.set(cx, top + 2);
    paintStudioPanel(this.card, cx - cw / 2, top, cw, ch, 22, spec.id);
    const band = cw * (win ? 0.78 : 0.74);
    paintStudioRibbon(this.ribbon, cx, top + 6, band, win ? 70 : 54, 'royal', spec.id);
    this.title.position.set(cx, top + 2);
    this.title.scale.set(Math.min(1, (band - 24) / this.titleWidth));
    let y = top + (win ? 100 : 110);
    for (const c of this.body.children) {
      if (c.label?.startsWith('star-')) {
        const i = Number(c.label.slice(5));
        const starBox = i === 1 ? 82 : 68;
        c.position.set(cx + (i - 1) * 78, y + (i === 1 ? -14 : 0));
        if (this.slots.starTexture) fit(c, starBox, starBox);
        else c.scale.set(i === 1 ? 1.2 : 1);
        if (i === 2) y += 84;
        continue;
      }
      if (c.label === 'coin-pile') {
        c.position.set(cx, y + 6);
        y += 58;
        continue;
      }
      if (c === this.lossArt) { fit(c, 120, 110); c.position.set(cx, y + 20); y += 100; continue; }
      c.position.set(cx, y);
      y += 64;
    }
    const shown = this.buttons.filter(b => b.visible);
    if (win) {
      // Claim/Continue and CLAIM 2X side by side (Cube Land); primary alone sits in the middle.
      const by = top + ch - 56, bw = Math.min(140, (cw - 34) / 2);
      shown.forEach((b, i) => {
        b.setWidth(bw);
        b.position.set(cx + (shown.length === 1 ? 0 : (i - 0.5) * (bw + 10)), by);
      });
    } else {
      y = Math.max(y + 10, top + ch - 30 - shown.length * 70);
      for (const b of shown) { b.position.set(cx, y + 30); y += 70; }
    }
    this.close?.position.set(cx + cw / 2 - 10, top - 26);
    for (const { fx, on } of this.sparkles) {
      let x = 0, y = 0; // the target's centre in card space, without waiting for a render
      for (let c: PIXI.Container | null = on; c && c !== this.cardLayer && c !== this; c = c.parent) {
        x = c.x + x * c.scale.x;
        y = c.y + y * c.scale.y;
      }
      fx.position.set(x, y);
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.unwatchDouble?.();
    this.unwatchDouble = undefined;
    for (const k of ['onContinue', 'onDouble', 'onBuyMoves', 'onGiveUp', 'onClose'] as const) this[k] = () => {};
    this.glowFill?.destroy();
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}

export interface StudioShopBundleSubItem {
  /** Game-owned booster, heart, or icon art centred on (0, 0). */
  icon?: PIXI.Container;
  /** Short badge quantity label such as "x3", "1h", or "No Ads". */
  amount: string;
}

export interface StudioShopBundleSlots {
  /** Main upper-showcase bundle hero art (chest, coin stack, or featured badge), centred on (0, 0). */
  heroArt?: PIXI.Container;
  /** Optional coin icon placed beside the gold coin total, centred on (0, 0). */
  coinIcon?: PIXI.Container;
  /** Secondary bundle items rendered as crisp pill chips in the lower deck (BottomPayArea). */
  items?: readonly StudioShopBundleSubItem[];
}

export interface StudioShopBundleOptions {
  /** Overlapping ribbon title, e.g. "Starter Pack", "No Ads Bundle", "Mega Chest". */
  title: string;
  /** Localised price or CTA string shown on the Buy button, e.g. "$2.99". */
  priceLabel: string;
  /** Distinct tier theme key ('royal-amber' | 'magenta-gold' | 'cyan-cobalt' | 'purple-lavender')
   *  or a custom StudioBundleTheme matched to docs/ART_DIRECTION.md. */
  theme: StudioBundleThemeInput;
  /** Optional hero coin reward shown inside the upper showcase (outlined white on light stages, #ffd300 gold on deep cyan). */
  coins?: number;
  /** Optional custom formatted coin string (overrides `coins`). */
  coinLabel?: string;
  /** Optional short corner callout badge such as "BEST VALUE" or "80% OFF". */
  badge?: string;
  /** CTA button colour (defaults to 'green' for unmistakable shop contrast). */
  buttonKind?: StudioButtonKind;
  /** Number of StudioRewardSparkle glints over the hero art (default 3, clamped to 3-4). */
  sparkleCount?: number;
}

/** Standard two-zone Shop bundle card (skills/game-design/shop-bundles.md):
 *  thick saturated outer frame, luminous upper showcase (ContentBg) with masked rotating radial light rays,
 *  overlapping themed top ribbon, high-contrast outlined coin readout, 3-4 hero StudioRewardSparkle glints,
 *  and a deeper/warmer lower deck (BottomPayArea) with sub-item pills and a >= 44 px Buy CTA.
 *  Call update(dt) each frame while the Shop is open. */
export class StudioShopBundleCard extends PIXI.Container {
  public onBuy: () => void = () => {};
  private readonly theme: StudioBundleTheme;
  private readonly card = new PIXI.Graphics();
  private readonly rays = new PIXI.Graphics();
  private readonly rayMask = new PIXI.Graphics();
  private readonly ribbon = new PIXI.Graphics();
  private readonly title: PIXI.Text;
  private readonly badge?: PIXI.Container;
  private readonly coin?: { row: PIXI.Container; text: PIXI.Text };
  private readonly sparkle: StudioRewardSparkle;
  private readonly pillsBg = new PIXI.Graphics();
  private readonly itemPills: { wrap: PIXI.Container; icon?: PIXI.Container; text: PIXI.Text }[] = [];
  private readonly buyButton: StudioButton;
  private readonly slots: StudioShopBundleSlots;
  private reducedMotion = false;
  private lastW = 0;
  private lastH = 0;

  public constructor(
    options: StudioShopBundleOptions,
    slots: StudioShopBundleSlots = {},
  ) {
    super();
    this.slots = slots;
    this.label = `studio-bundle-${typeof options.theme === 'string' ? options.theme : 'custom'}`;
    this.theme = resolveBundleTheme(options.theme);
    const count = Math.max(3, Math.min(4, Math.round(options.sparkleCount ?? 3)));
    this.title = studioText(options.title, 22, STUDIO_KIT.text);
    this.sparkle = new StudioRewardSparkle({ size: 96, count });

    const wedges = 10;
    const halfStep = Math.PI / (wedges * 2.3);
    for (let i = 0; i < wedges; i++) {
      const a = (i / wedges) * Math.PI * 2;
      this.rays.moveTo(0, 0)
        .lineTo(Math.cos(a - halfStep) * 100, Math.sin(a - halfStep) * 100)
        .lineTo(Math.cos(a + halfStep) * 100, Math.sin(a + halfStep) * 100)
        .closePath();
    }
    this.rays.fill(studioBundleGradients(this.theme).ray);
    this.rays.mask = this.rayMask;
    this.addChild(this.card, this.rayMask, this.rays);
    if (slots.heroArt) this.addChild(slots.heroArt);

    const coinLabel = options.coinLabel ?? (options.coins != null ? options.coins.toLocaleString('en-US') : undefined);
    if (coinLabel) {
      const row = new PIXI.Container();
      const text = studioText(coinLabel, 28, this.theme.coinText ?? STUDIO_KIT.text);
      if (slots.coinIcon) {
        fit(slots.coinIcon, 30, 30);
        row.addChild(slots.coinIcon);
      }
      row.addChild(text);
      this.coin = { row, text };
      this.addChild(row);
    }

    this.addChild(this.sparkle, this.ribbon, this.title);

    if (options.badge) {
      const wrap = new PIXI.Container();
      const text = studioText(options.badge, 12, STUDIO_KIT.text);
      const bw = Math.max(66, text.width + 18);
      const bh = 22;
      const bg = new PIXI.Graphics()
        .roundRect(-bw, -bh / 2, bw, bh, bh / 2)
        .fill(STUDIO_KIT.red)
        .stroke({ width: 2, color: STUDIO_KIT.coinGold });
      text.x = -bw / 2;
      wrap.addChild(bg, text);
      this.badge = wrap;
      this.addChild(wrap);
    }

    if (slots.items?.length) {
      this.addChild(this.pillsBg);
      for (const item of slots.items) {
        const wrap = new PIXI.Container();
        const text = studioText(item.amount, 15, STUDIO_KIT.text);
        if (item.icon) {
          fit(item.icon, 24, 24);
          wrap.addChild(item.icon);
        }
        wrap.addChild(text);
        this.itemPills.push({ wrap, icon: item.icon, text });
        this.addChild(wrap);
      }
    }

    this.buyButton = new StudioButton(
      options.priceLabel,
      options.buttonKind ?? 'green',
      { width: 184, height: 48 },
    );
    this.buyButton.onPress = () => this.onBuy();
    this.addChild(this.buyButton);
  }

  /** Call every frame with frame time in seconds: gently rotates rays and twinkles hero sparkles. */
  public update(dt: number): void {
    this.sparkle.update(dt);
    if (!this.reducedMotion) this.rays.rotation += dt * 0.28;
  }

  /** Honour prefers-reduced-motion: freezes ray rotation and sparkle glints. */
  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.sparkle.setReducedMotion(reduced);
  }

  /** Reflows the bundle card to `width` x `height` CSS pixels (top-left at 0, 0). */
  public resize(width: number, height?: number): void {
    const hasItems = this.itemPills.length > 0;
    const w = Math.max(240, width);
    const h = Math.max(hasItems ? 256 : 210, height ?? (hasItems ? 268 : 224));
    if (w === this.lastW && h === this.lastH) return;
    this.lastW = w;
    this.lastH = h;

    const splitRatio = hasItems ? 0.54 : 0.60;
    const { inset, innerW, innerR, splitY } = bundleCardMetrics(w, h, splitRatio, 22);
    const upperTop = inset + 18;
    const upperH = Math.max(70, splitY - upperTop);
    const upperMidY = upperTop + upperH / 2;

    paintStudioBundleCard(this.card, 0, 0, w, h, this.theme, 22, splitRatio);

    this.rayMask.clear().roundRect(inset, inset, innerW, splitY - inset, innerR).fill(0xffffff);
    this.rays.position.set(w / 2, upperMidY);
    this.rays.scale.set(Math.max(40, Math.round(Math.max(innerW * 0.65, upperH * 0.95))) / 100);

    const bandW = Math.min(w * 0.74, 248);
    paintStudioBundleRibbon(this.ribbon, w / 2, 4, bandW, 40, this.theme);
    this.title.position.set(w / 2, 2);
    fitText(this.title, bandW - 24);

    this.badge?.position.set(w - 12, 22);

    const hero = this.slots.heroArt;
    const both = Boolean(hero && this.coin);
    if (hero) {
      fit(hero, Math.min(both ? 104 : 132, innerW * (both ? 0.34 : 0.48)), Math.min(both ? 88 : 96, upperH * (both ? 0.82 : 0.86)));
      hero.position.set(both ? w * 0.34 : w / 2, upperMidY);
    }
    if (this.coin) {
      this.layoutCoinRow(this.coin, both ? w * 0.66 : w / 2, upperMidY, innerW * (both ? 0.42 : 0.72));
    }
    this.sparkle.position.set(hero ? hero.x : w / 2, upperMidY);

    const lowerTop = splitY + 8;
    const lowerBottom = h - inset - 8;
    if (hasItems) {
      const count = this.itemPills.length;
      const gap = 8;
      const pillW = Math.min(96, Math.floor((innerW - 20 - gap * (count - 1)) / count));
      const pillH = 38;
      const rowW = count * pillW + (count - 1) * gap;
      const startX = (w - rowW) / 2 + pillW / 2;
      const pillY = lowerTop + pillH / 2 + 2;
      this.pillsBg.clear();
      for (let i = 0; i < count; i++) {
        const px = startX + i * (pillW + gap);
        const pill = this.itemPills[i];
        pill.wrap.position.set(px, pillY);
        this.pillsBg.roundRect(px - pillW / 2, pillY - pillH / 2, pillW, pillH, 12);
        if (pill.icon) {
          pill.icon.position.set(-pillW / 2 + 18, 0);
          fitText(pill.text, Math.max(24, pillW - 38));
          pill.text.position.set(10, 0);
        } else {
          fitText(pill.text, pillW - 14);
          pill.text.position.set(0, 0);
        }
      }
      this.pillsBg.fill(this.theme.pillFill).stroke({ width: 2, color: this.theme.pillEdge });
      this.buyButton.position.set(w / 2, lowerBottom - 26);
    } else {
      this.buyButton.position.set(w / 2, (lowerTop + lowerBottom) / 2);
    }
  }

  private layoutCoinRow(coin: { row: PIXI.Container; text: PIXI.Text }, cx: number, cy: number, maxW: number): void {
    const icon = this.slots.coinIcon;
    if (icon) {
      fitText(coin.text, Math.max(48, maxW - 36));
      const totalW = 30 + 6 + coin.text.width;
      icon.position.set(-totalW / 2 + 15, 0);
      coin.text.position.set(icon.x + 15 + 6 + coin.text.width / 2, 0);
    } else {
      fitText(coin.text, maxW);
      coin.text.position.set(0, 0);
    }
    coin.row.position.set(cx, cy);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onBuy = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
