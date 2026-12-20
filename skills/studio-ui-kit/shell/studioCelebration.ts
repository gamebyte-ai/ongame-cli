// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** Juicy Sort celebration VFX extracted from gamebyte-ai/src-juicy-sort-30b59ecae1
 *  (src/view/party.ts, src/view/shout.ts, src/view/praise.ts).
 *
 *  - StudioFireworks: climbing rockets with curved trails, multi-color 24-star bursts and 20-star
 *    golden willow bursts, 8-segment tapered trails, radial FillGradient burst flashes, and 4-point glints.
 *  - StudioCelebrationShout: glossy arched praise shout ("Amazing!", "Awesome!", "Great!", "Wonderful!",
 *    "Fantastic!", "Beautiful!") with staggered letter jump-in, squash-stretch settle, idle float/sway,
 *    breathing radial FillGradient halo, and periodic diagonal shine sweep.
 *
 *  Both honour setReducedMotion(true) and perform zero per-frame allocations inside update(dt).
 */
import * as PIXI from 'pixi.js';
import { easeOutQuad, resolveStudioTheme, studioCoinNode, type StudioThemeId } from './studioKitTheme.js';

/** Eight vivid firework burst colours measured from Juicy Sort (src/view/party.ts). */
export const STUDIO_FIREWORK_TONES: readonly number[] = Object.freeze([
  0xff4a4f, 0xffc92e, 0x4b8bff, 0xff5fb0, 0xff9330, 0xb56bff, 0x7fdc3c, 0x3fe0d0,
]);

/** Praise word cycle measured from Juicy Sort (src/view/praise.ts). */
export const STUDIO_PRAISE_WORDS: readonly string[] = Object.freeze([
  'Amazing!', 'Awesome!', 'Great!', 'Wonderful!', 'Fantastic!', 'Beautiful!',
]);

export interface StudioShoutPalette {
  readonly faceTop: number;
  readonly faceMid: number;
  readonly faceBottom: number;
  readonly stroke: number;
  readonly shadow: number;
  readonly halo: string;
}

export const STUDIO_SHOUT_PALETTES: Readonly<Record<'golden-mango' | 'berry-gold' | 'coastal-sky' | 'sunset-coral', StudioShoutPalette>> = Object.freeze({
  'golden-mango': Object.freeze({
    faceTop: 0xfff8b8, faceMid: 0xffcf3f, faceBottom: 0xff7b1c,
    stroke: 0x6b2508, shadow: 0x3a1204, halo: '255, 224, 118',
  }),
  'berry-gold': Object.freeze({
    faceTop: 0xffe0f2, faceMid: 0xff6bb5, faceBottom: 0xc9268a,
    stroke: 0x4f0a3e, shadow: 0x2c0524, halo: '255, 168, 220',
  }),
  'coastal-sky': Object.freeze({
    faceTop: 0xfff9d6, faceMid: 0x73e0ff, faceBottom: 0x2282d6,
    stroke: 0x184b7a, shadow: 0x0c2845, halo: '255, 240, 178',
  }),
  'sunset-coral': Object.freeze({
    faceTop: 0xfff0c4, faceMid: 0xff8d64, faceBottom: 0xd9384a,
    stroke: 0x692218, shadow: 0x3b100b, halo: '255, 206, 152',
  }),
});

export type StudioShoutPaletteKey = keyof typeof STUDIO_SHOUT_PALETTES;

const TRAIL_SEG = 8;
const TRAIL_STEP = 0.042;
const ROCKET_DURATION = 0.62;
const WILLOW_GOLD = 0xffc65a;
const ROCKET_HEAD = 0xffe2a0;
const DRAG_WILLOW = 2.1;
const DRAG_NORMAL = 2.5;
const MAX_ROCKETS = 8;
const MAX_STARS = 180;
const MAX_GLINTS = 48;
const MAX_FLASHES = 8;

interface FireworkRocket {
  active: boolean;
  x0: number; y0: number; x1: number; y1: number; bend: number;
  t: number; dur: number; willow: boolean;
  pts: Float32Array;
  sample: number;
}

interface FireworkStar {
  active: boolean;
  x: number; y: number; vx: number; vy: number;
  willow: boolean; gravity: number;
  t: number; life: number; size: number; color: number;
  pts: Float32Array;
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

export interface StudioFireworksOptions {
  /** Override burst palette (defaults to STUDIO_FIREWORK_TONES). */
  tones?: readonly number[];
  /** Auto-launch cadence in seconds when started (default [0.34, 0.72]). */
  cadence?: readonly [number, number];
  /** Share of golden willow bursts (0..1, default 0.32). */
  willowChance?: number;
  /** Optional safe band to aim rockets into (normalized 0..1 width/height). */
  burstZone?: { minX: number; maxX: number; minY: number; maxY: number };
}

/** Juicy Sort fireworks emitter: curved climbing rockets, multi-color star bursts + golden willow bursts,
 *  8-segment tapered trails, radial FillGradient flash halos, and 4-point glints. */
export class StudioFireworks extends PIXI.Container {
  private readonly tones: readonly number[];
  private readonly cadence: readonly [number, number];
  private readonly willowChance: number;
  private readonly zone: { minX: number; maxX: number; minY: number; maxY: number };
  private readonly trailsG = new PIXI.Graphics();
  private readonly sparksG = new PIXI.Graphics();
  private readonly flashLayer = new PIXI.Container();
  private readonly flashFills = new Map<number, PIXI.FillGradient>();
  private readonly rockets: FireworkRocket[] = [];
  private readonly stars: FireworkStar[] = [];
  private readonly glints: FireworkGlint[] = [];
  private readonly flashes: FireworkFlash[] = [];
  private readonly strokeStyle = { width: 1, color: 0xffffff, alpha: 1, cap: 'round' as const };
  private readonly fillStyle = { color: 0xffffff, alpha: 1 };
  private widthPx = 390;
  private heightPx = 844;
  private active = false;
  private reduced = false;
  private dirty = false;
  private timer = 0;

  public constructor(opts: StudioFireworksOptions = {}) {
    super();
    this.label = 'studio-fireworks';
    this.eventMode = 'none';
    this.tones = opts.tones?.length ? opts.tones : STUDIO_FIREWORK_TONES;
    this.cadence = opts.cadence ?? [0.34, 0.72];
    this.willowChance = opts.willowChance ?? 0.32;
    this.zone = opts.burstZone ?? { minX: 0.14, maxX: 0.86, minY: 0.14, maxY: 0.44 };
    this.trailsG.blendMode = 'add';
    this.sparksG.blendMode = 'add';
    this.addChild(this.flashLayer, this.trailsG, this.sparksG);

    for (let i = 0; i < MAX_ROCKETS; i++) {
      this.rockets.push({
        active: false, x0: 0, y0: 0, x1: 0, y1: 0, bend: 0, t: 0, dur: ROCKET_DURATION,
        willow: false, pts: new Float32Array(TRAIL_SEG * 2), sample: 0,
      });
    }
    for (let i = 0; i < MAX_STARS; i++) {
      this.stars.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, willow: false, gravity: 190,
        t: 0, life: 1, size: 6, color: 0xffffff, pts: new Float32Array(TRAIL_SEG * 2), sample: 0,
      });
    }
    for (let i = 0; i < MAX_GLINTS; i++) {
      this.glints.push({ active: false, x: 0, y: 0, t: 0, life: 0.4, size: 10, rot: 0, color: 0xffffff });
    }
    for (let i = 0; i < MAX_FLASHES; i++) {
      const g = new PIXI.Graphics();
      g.blendMode = 'add';
      g.visible = false;
      this.flashLayer.addChild(g);
      this.flashes.push({ active: false, g, t: 0, life: 0.42, maxScale: 1.05 });
    }
  }

  public resize(width: number, height: number): void {
    this.widthPx = Math.max(1, width);
    this.heightPx = Math.max(1, height);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    if (reduced) this.clearEffects();
  }

  /** Starts periodic rocket launches and fires an immediate opening salvo of 2 rockets. */
  public start(width?: number, height?: number): void {
    if (width !== undefined && height !== undefined) this.resize(width, height);
    this.active = true;
    this.timer = 0.25;
    if (!this.reduced) {
      this.launchRandom(false);
      this.launchRandom(true);
    }
  }

  /** Stops automatic rocket launches while letting existing bursts fade naturally. */
  public stop(): void {
    this.active = false;
  }

  /** Clears all active rockets, sparks, trails and flashes immediately. */
  public clearEffects(): void {
    for (const r of this.rockets) r.active = false;
    for (const s of this.stars) s.active = false;
    for (const g of this.glints) g.active = false;
    for (const f of this.flashes) {
      f.active = false;
      f.g.visible = false;
    }
    if (this.dirty) {
      this.trailsG.clear();
      this.sparksG.clear();
      this.dirty = false;
    }
  }

  /** Launches a climbing rocket toward (tx, ty). */
  public launch(tx: number, ty: number, willow = Math.random() < this.willowChance): void {
    if (this.reduced) return;
    let slot: FireworkRocket | null = null;
    for (const r of this.rockets) {
      if (!r.active) { slot = r; break; }
    }
    if (!slot) return;
    const x0 = tx + (Math.random() - 0.5) * Math.min(120, this.widthPx * 0.28);
    const y0 = this.heightPx + 24;
    slot.active = true;
    slot.x0 = x0;
    slot.y0 = y0;
    slot.x1 = tx;
    slot.y1 = ty;
    slot.bend = (Math.random() - 0.5) * 90;
    slot.t = 0;
    slot.dur = ROCKET_DURATION;
    slot.willow = willow;
    slot.sample = 0;
    for (let i = 0; i < TRAIL_SEG; i++) {
      slot.pts[i * 2] = x0;
      slot.pts[i * 2 + 1] = y0;
    }
  }

  /** Triggers a firework burst immediately at (x, y) without a climbing rocket. */
  public burst(x: number, y: number, willow = false): void {
    if (this.reduced) return;
    const primary = willow ? WILLOW_GOLD : this.tones[Math.floor(Math.random() * this.tones.length)];
    const secondary = willow ? 0xfff0b2 : this.tones[Math.floor(Math.random() * this.tones.length)];
    const count = willow ? 20 : 24;
    const lifeBase = willow ? 1.55 : 0.92;
    const gravity = willow ? 245 : 190;

    let spawned = 0;
    for (let si = 0; si < this.stars.length && spawned < count; si++) {
      const s = this.stars[si];
      if (s.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const speed = (willow ? 120 : 145) + Math.random() * (willow ? 115 : 140);
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed - (willow ? 24 : 18);
      s.willow = willow;
      s.gravity = gravity;
      s.t = 0;
      s.life = lifeBase + Math.random() * 0.32;
      s.size = (willow ? 5.2 : 6.4) + Math.random() * 2.4;
      s.color = willow ? (spawned % 4 === 0 ? 0xfff3c4 : WILLOW_GOLD) : (spawned % 3 === 0 ? secondary : primary);
      s.sample = 0;
      for (let k = 0; k < TRAIL_SEG; k++) {
        s.pts[k * 2] = x;
        s.pts[k * 2 + 1] = y;
      }
      spawned += 1;
    }

    // 4-point glints near burst core
    let glintsSpawned = 0;
    for (let gi = 0; gi < this.glints.length && glintsSpawned < 6; gi++) {
      const gl = this.glints[gi];
      if (gl.active) continue;
      const a = Math.random() * Math.PI * 2;
      const r = 10 + Math.random() * 34;
      gl.active = true;
      gl.x = x + Math.cos(a) * r;
      gl.y = y + Math.sin(a) * r;
      gl.t = 0;
      gl.life = 0.36 + Math.random() * 0.22;
      gl.size = 8 + Math.random() * 6;
      gl.rot = Math.random() * Math.PI;
      gl.color = glintsSpawned % 2 === 0 ? 0xffffff : primary;
      glintsSpawned += 1;
    }

    this.spawnFlash(x, y, primary, willow ? 96 : 84);
  }

  public get activeParticleCount(): number {
    let n = 0;
    for (const r of this.rockets) if (r.active) n += 1;
    for (const s of this.stars) if (s.active) n += 1;
    for (const g of this.glints) if (g.active) n += 1;
    return n;
  }

  public update(dt: number): void {
    if (this.reduced || dt <= 0) return;
    const step = Math.min(dt, 0.05);

    if (this.active) {
      this.timer -= step;
      if (this.timer <= 0) {
        this.launchRandom();
        const [lo, hi] = this.cadence;
        this.timer = lo + Math.random() * Math.max(0.05, hi - lo);
      }
    }

    let anyDrawn = false;

    // Advance rockets
    for (const r of this.rockets) {
      if (!r.active) continue;
      r.t += step;
      const k = Math.min(1, r.t / r.dur);
      const ease = easeOutQuad(k);
      const px = r.x0 + (r.x1 - r.x0) * ease + Math.sin(k * Math.PI) * r.bend;
      const py = r.y0 + (r.y1 - r.y0) * ease;
      this.sampleTrail(r, px, py, step);
      if (k >= 1) {
        r.active = false;
        this.burst(r.x1, r.y1, r.willow);
      } else {
        anyDrawn = true;
      }
    }

    // Advance star sparks (hoist loop-invariant drag damping)
    const dampWillow = Math.exp(-DRAG_WILLOW * step);
    const dampNormal = Math.exp(-DRAG_NORMAL * step);
    for (const s of this.stars) {
      if (!s.active) continue;
      s.t += step;
      if (s.t >= s.life) {
        s.active = false;
        continue;
      }
      const damp = s.willow ? dampWillow : dampNormal;
      s.vx *= damp;
      s.vy = s.vy * damp + s.gravity * step;
      s.x += s.vx * step;
      s.y += s.vy * step;
      this.sampleTrail(s, s.x, s.y, step);
      anyDrawn = true;
    }

    // Advance glints
    for (const g of this.glints) {
      if (!g.active) continue;
      g.t += step;
      if (g.t >= g.life) g.active = false;
      else anyDrawn = true;
    }

    // Advance radial flashes
    for (const f of this.flashes) {
      if (!f.active) continue;
      f.t += step;
      const k = Math.min(1, f.t / f.life);
      f.g.scale.set(0.35 + f.maxScale * easeOutQuad(k));
      f.g.alpha = (1 - k) * (1 - k) * 0.85;
      if (k >= 1) {
        f.active = false;
        f.g.visible = false;
      }
    }

    if (anyDrawn) {
      this.redraw();
      this.dirty = true;
    } else if (this.dirty) {
      this.trailsG.clear();
      this.sparksG.clear();
      this.dirty = false;
    }
  }

  private launchRandom(willow?: boolean): void {
    const tx = this.widthPx * (this.zone.minX + Math.random() * (this.zone.maxX - this.zone.minX));
    const ty = this.heightPx * (this.zone.minY + Math.random() * (this.zone.maxY - this.zone.minY));
    this.launch(tx, ty, willow ?? Math.random() < this.willowChance);
  }

  private sampleTrail(item: { pts: Float32Array; sample: number }, x: number, y: number, step: number): void {
    item.sample += step;
    if (item.sample >= TRAIL_STEP) {
      item.sample -= TRAIL_STEP;
      const pts = item.pts;
      for (let i = pts.length - 2; i >= 2; i -= 2) {
        pts[i] = pts[i - 2];
        pts[i + 1] = pts[i - 1];
      }
    }
    item.pts[0] = x;
    item.pts[1] = y;
  }

  private strokeTrail(pts: Float32Array, maxWidth: number, color: number, maxAlpha: number, minWidth = 0): void {
    const st = this.strokeStyle;
    st.color = color;
    for (let i = 0; i < TRAIL_SEG - 1; i++) {
      const frac = 1 - i / (TRAIL_SEG - 1);
      st.width = Math.max(minWidth, maxWidth * frac);
      st.alpha = maxAlpha * frac;
      this.trailsG.moveTo(pts[i * 2], pts[i * 2 + 1]).lineTo(pts[(i + 1) * 2], pts[(i + 1) * 2 + 1]).stroke(st);
    }
  }

  private spawnFlash(x: number, y: number, color: number, radius: number): void {
    let slot: FireworkFlash | null = null;
    for (const f of this.flashes) {
      if (!f.active) { slot = f; break; }
    }
    if (!slot) return;
    let fill = this.flashFills.get(color);
    if (!fill) {
      const r = (color >> 16) & 0xff, gr = (color >> 8) & 0xff, b = color & 0xff;
      fill = new PIXI.FillGradient({
        type: 'radial',
        center: { x: 0.5, y: 0.5 }, innerRadius: 0,
        outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
        colorStops: [
          { offset: 0, color: 'rgba(255, 255, 255, 0.95)' },
          { offset: 0.35, color: `rgba(${r}, ${gr}, ${b}, 0.65)` },
          { offset: 1, color: `rgba(${r}, ${gr}, ${b}, 0)` },
        ],
      });
      this.flashFills.set(color, fill);
    }
    slot.active = true;
    slot.t = 0;
    slot.life = 0.42;
    slot.maxScale = 1.05;
    slot.g.clear().circle(0, 0, radius).fill(fill);
    slot.g.position.set(x, y);
    slot.g.scale.set(0.35);
    slot.g.alpha = 0.85;
    slot.g.visible = true;
  }

  private redraw(): void {
    this.trailsG.clear();
    this.sparksG.clear();
    const fs = this.fillStyle;

    // Climbing rockets + tapered trails
    for (const r of this.rockets) {
      if (!r.active) continue;
      this.strokeTrail(r.pts, 4.5, ROCKET_HEAD, 0.65);
      this.sparksG.circle(r.pts[0], r.pts[1], 4.2).fill(0xffffff);
    }

    // Star bursts + 8-segment curved trails
    for (const s of this.stars) {
      if (!s.active) continue;
      const fade = Math.max(0, 1 - s.t / s.life);
      const alpha = fade * fade;
      if (alpha <= 0.01) continue;
      this.strokeTrail(s.pts, s.size * 0.55, s.color, alpha * 0.72, 1);
      const rad = s.size * (0.45 + 0.55 * fade);
      fs.color = s.color; fs.alpha = alpha;
      this.sparksG.star(s.x, s.y, 4, rad, rad * 0.36).fill(fs);
      fs.color = 0xffffff; fs.alpha = alpha * 0.9;
      this.sparksG.circle(s.x, s.y, rad * 0.32).fill(fs);
    }

    // 4-point glints
    for (const gl of this.glints) {
      if (!gl.active) continue;
      const env = Math.sin((gl.t / gl.life) * Math.PI);
      const rad = gl.size * env;
      if (rad <= 0.4) continue;
      fs.color = gl.color; fs.alpha = env * 0.95;
      this.sparksG.star(gl.x, gl.y, 4, rad, rad * 0.25, gl.rot).fill(fs);
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.active = false;
    for (const fill of this.flashFills.values()) fill.destroy();
    this.flashFills.clear();
    super.destroy(options ?? { children: true });
  }
}

const SHOUT_GAP = 0.045;
const SHOUT_LETTER_DUR = 0.40;
const SHOUT_SETTLE_DUR = 0.32;
const SHOUT_SHINE_PERIOD = 3.4;
const SHOUT_SHINE_DUR = 0.8;

function easeOutBack(t: number, overshoot = 1.85): number {
  const u = t - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
}

export interface StudioCelebrationShoutOptions {
  /** Word to show (defaults to 'Amazing!'). */
  word?: string;
  /** Font size in CSS px (default 54). */
  fontSize?: number;
  /** Palette preset key or custom palette (defaults to 'golden-mango', or 'coastal-sky' when theme is 'bead-bay'). */
  palette?: StudioShoutPaletteKey | StudioShoutPalette;
  /** Starter theme for font family (defaults to active studio theme). */
  theme?: StudioThemeId;
  /** Maximum width in CSS px to fit the word inside (default 340). */
  maxWidth?: number;
  /** Optional curvature height in px for the letter arch (default 14). */
  archPx?: number;
}

interface ShoutLetter {
  node: PIXI.Text;
  tx: number;
  ty: number;
  rot: number;
  fromSide: number;
}

/** Juicy Sort arched victory shout ("Amazing!", "Awesome!", etc.) with vertical FillGradient glossy letters,
 *  staggered jump-in, squash-stretch settle, gentle idle float/sway, breathing halo, and diagonal shine sweep. */
export class StudioCelebrationShout extends PIXI.Container {
  private readonly halo = new PIXI.Graphics();
  private readonly wordLayer = new PIXI.Container();
  private readonly shineLayer = new PIXI.Graphics();
  private readonly shineMask = new PIXI.Graphics();
  private readonly letters: ShoutLetter[] = [];
  private haloFill: PIXI.FillGradient | null = null;
  private faceFill: PIXI.FillGradient | null = null;
  private shineFill: PIXI.FillGradient | null = null;
  private wordText = 'Amazing!';
  private wordWidth = 200;
  private maxWidth: number;
  private fontSize: number;
  private archPx: number;
  private themeId?: StudioThemeId;
  private palette: StudioShoutPalette;
  private age = 0;
  private settleStart = 0;
  private lettersSettled = false;
  private reduced = false;
  private praiseIndex = 0;

  public constructor(opts: StudioCelebrationShoutOptions = {}) {
    super();
    this.label = 'studio-celebration-shout';
    this.eventMode = 'none';
    this.themeId = opts.theme;
    this.fontSize = opts.fontSize ?? 54;
    this.maxWidth = opts.maxWidth ?? 340;
    this.archPx = opts.archPx ?? 14;
    const spec = resolveStudioTheme(opts.theme);
    const palInput = opts.palette ?? spec.defaultShoutPalette;
    this.palette = typeof palInput === 'string' ? STUDIO_SHOUT_PALETTES[palInput] : palInput;

    this.halo.blendMode = 'add';
    this.shineLayer.blendMode = 'add';
    this.shineLayer.mask = this.shineMask;
    this.addChild(this.halo, this.wordLayer, this.shineMask, this.shineLayer);
    this.show(opts.word ?? STUDIO_PRAISE_WORDS[0]);
  }

  public get currentWord(): string {
    return this.wordText;
  }

  public get letterCount(): number {
    return this.letters.length;
  }

  /** Picks the next praise word from Juicy Sort's cycle ("Amazing!", "Awesome!", "Great!", ...) and replays it. */
  public pickPraise(index?: number): string {
    const idx = index !== undefined
      ? ((index % STUDIO_PRAISE_WORDS.length) + STUDIO_PRAISE_WORDS.length) % STUDIO_PRAISE_WORDS.length
      : (this.praiseIndex++ % STUDIO_PRAISE_WORDS.length);
    const word = STUDIO_PRAISE_WORDS[idx];
    this.show(word);
    return word;
  }

  /** Builds and plays the arched celebration shout for `word`. */
  public show(word: string, palette?: StudioShoutPaletteKey | StudioShoutPalette): void {
    this.wordText = word;
    if (palette) {
      this.palette = typeof palette === 'string' ? STUDIO_SHOUT_PALETTES[palette] : palette;
      this.haloFill?.destroy(); this.haloFill = null;
      this.faceFill?.destroy(); this.faceFill = null;
    }
    this.rebuildWord();
    this.age = 0;
    this.lettersSettled = false;
    this.visible = true;
    this.update(0);
  }

  public hide(): void {
    this.visible = false;
  }

  public setMaxWidth(maxWidth: number): void {
    this.maxWidth = Math.max(120, maxWidth);
    const s = Math.min(1, this.maxWidth / Math.max(1, this.wordWidth));
    this.wordLayer.scale.set(s);
    this.shineMask.scale.set(s);
    this.shineLayer.scale.set(s);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    this.lettersSettled = false;
    this.update(0);
  }

  public update(dt: number): void {
    if (!this.visible) return;
    if (dt > 0) this.age += Math.min(dt, 0.05);

    const t = this.reduced ? this.settleStart + SHOUT_SETTLE_DUR : this.age;
    // Staggered arched letter jump-in (skip once all letters reach resting state)
    if (!this.lettersSettled) {
      let allDone = true;
      for (let i = 0; i < this.letters.length; i++) {
        const l = this.letters[i];
        const raw = (t - i * SHOUT_GAP) / SHOUT_LETTER_DUR;
        const k = Math.min(1, Math.max(0, raw));
        if (k < 1) allDone = false;
        const pop = easeOutBack(k, 1.85);
        l.node.alpha = Math.min(1, k * 4.5);
        l.node.scale.set(Math.max(0.01, pop));
        const inv = 1 - k;
        l.node.position.set(l.tx + l.fromSide * 26 * inv * inv, l.ty - 34 * inv * inv);
        l.node.rotation = l.rot + l.fromSide * 0.22 * inv;
      }
      if (allDone) this.lettersSettled = true;
    }

    // Post-landing squash-stretch settle & idle float/sway
    const baseScale = Math.min(1, this.maxWidth / Math.max(1, this.wordWidth));
    let sx = 1, sy = 1, dy = 0, rot = 0;
    if (!this.reduced && t >= this.settleStart) {
      const after = t - this.settleStart;
      if (after < SHOUT_SETTLE_DUR) {
        const k = after / SHOUT_SETTLE_DUR;
        const w = Math.sin(k * Math.PI * 2) * (1 - k) * 0.07;
        sx = 1 + w;
        sy = 1 - w;
      } else {
        const idle = after - SHOUT_SETTLE_DUR;
        dy = Math.sin(idle * 2.3) * 5;
        rot = Math.sin(idle * 1.7) * 0.014;
      }
    }
    this.wordLayer.scale.set(baseScale * sx, baseScale * sy);
    this.wordLayer.position.set(0, dy);
    this.wordLayer.rotation = rot;

    // Breathing golden halo
    const pulse = this.reduced ? 0.72 : 0.72 + 0.13 * Math.sin(t * 2.6);
    this.halo.alpha = Math.min(1, t * 4) * pulse;
    this.halo.scale.set(0.96 + (pulse - 0.72) * 0.35);

    // Periodic diagonal shine sweep
    if (!this.reduced && t >= this.settleStart) {
      const cycle = (t - this.settleStart) % SHOUT_SHINE_PERIOD;
      if (cycle < SHOUT_SHINE_DUR) {
        const p = cycle / SHOUT_SHINE_DUR;
        this.shineLayer.visible = true;
        this.shineLayer.x = (-0.65 + p * 1.3) * this.wordWidth;
        this.shineLayer.y = dy;
        this.shineLayer.rotation = rot;
        this.shineMask.position.set(0, dy);
        this.shineMask.rotation = rot;
        return;
      }
    }
    this.shineLayer.visible = false;
  }

  private rebuildWord(): void {
    for (const child of this.wordLayer.removeChildren()) child.destroy({ children: true });
    this.letters.length = 0;

    const spec = resolveStudioTheme(this.themeId);
    const pal = this.palette;

    this.faceFill ??= new PIXI.FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: pal.faceTop },
        { offset: 0.48, color: pal.faceMid },
        { offset: 1, color: pal.faceBottom },
      ],
    });
    this.haloFill ??= new PIXI.FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0,
      outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
      colorStops: [
        { offset: 0, color: `rgba(${pal.halo}, 0.72)` },
        { offset: 0.55, color: `rgba(${pal.halo}, 0.24)` },
        { offset: 1, color: `rgba(${pal.halo}, 0)` },
      ],
    });
    this.shineFill ??= new PIXI.FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 },
      colorStops: [
        { offset: 0, color: 'rgba(255, 255, 255, 0)' },
        { offset: 0.5, color: 'rgba(255, 255, 255, 0.55)' },
        { offset: 1, color: 'rgba(255, 255, 255, 0)' },
      ],
    });

    const chars = [...this.wordText];
    const items: { node: PIXI.Text; width: number }[] = [];
    for (const ch of chars) {
      const glyph = new PIXI.Text({
        text: ch,
        style: {
          fontFamily: spec.fontFamily,
          fontSize: this.fontSize,
          fontWeight: '900',
          fill: this.faceFill,
          stroke: { color: pal.stroke, width: Math.max(4, this.fontSize * 0.16), join: 'round' },
          dropShadow: { color: pal.shadow, alpha: 0.65, distance: Math.max(3, this.fontSize * 0.08), angle: Math.PI / 2, blur: 0 },
        },
      });
      glyph.anchor.set(0.5);
      const advance = ch === ' ' ? this.fontSize * 0.34 : Math.max(this.fontSize * 0.44, glyph.width - this.fontSize * 0.12);
      items.push({ node: glyph, width: advance });
    }

    const totalW = items.reduce((sum, it) => sum + it.width, 0);
    this.wordWidth = Math.max(60, totalW + 24);
    let cursor = -totalW / 2;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const cx = cursor + it.width / 2;
      const norm = totalW > 0 ? cx / (totalW / 2) : 0; // -1..1
      const cy = this.archPx * norm * norm - this.archPx * 0.35;
      const rot = norm * 0.11;
      it.node.position.set(cx, cy);
      it.node.rotation = rot;
      this.wordLayer.addChild(it.node);
      this.letters.push({ node: it.node, tx: cx, ty: cy, rot, fromSide: norm < 0 ? -1 : 1 });
      cursor += it.width;
    }

    this.settleStart = Math.max(0.1, (this.letters.length - 1) * SHOUT_GAP + SHOUT_LETTER_DUR);

    const haloRx = Math.max(120, this.wordWidth * 0.68);
    const haloRy = Math.max(54, this.fontSize * 1.15);
    this.halo.clear().ellipse(0, 0, haloRx, haloRy).fill(this.haloFill);

    const maskH = this.fontSize * 1.45;
    this.shineMask.clear().roundRect(-this.wordWidth / 2, -maskH / 2, this.wordWidth, maskH, maskH * 0.35).fill(0xffffff);
    const bandW = Math.max(44, this.fontSize * 1.05);
    this.shineLayer.clear().poly([
      -bandW * 0.6, -maskH * 0.7,
      bandW * 0.25, -maskH * 0.7,
      bandW * 0.6, maskH * 0.7,
      -bandW * 0.25, maskH * 0.7,
    ]).fill(this.shineFill);

    this.setMaxWidth(this.maxWidth);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.haloFill?.destroy();
    this.faceFill?.destroy();
    this.shineFill?.destroy();
    this.haloFill = this.faceFill = this.shineFill = null;
    super.destroy(options ?? { children: true });
  }
}

export type StudioCoinFlySfxCue = 'coin-count-chime' | 'coin-hit-hud';

export interface StudioCoinFlyOptions {
  /** Balanced number of flying coins (default 6, clamped 3..8 so the flight stays crisp and readable). */
  count?: number;
  /** Optional forged circular front-facing coin texture; defaults to drawStudioCoinIcon. */
  coinTexture?: PIXI.Texture;
  /** Display diameter in px (default 30). */
  coinSize?: number;
  /** Delay between staggered launches in seconds (default 0.055 for rapid pitir-pitir cadence). */
  stagger?: number;
  /** Flight duration per coin in seconds (default 0.52). */
  duration?: number;
  /** Theme id used by the circular fallback coin. */
  theme?: StudioThemeId;
}

export interface StudioCoinFlyLaunchParams {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  count?: number;
  onPlaySfx?: (cue: StudioCoinFlySfxCue, index: number, total: number) => void;
  onArrive?: (index: number, total: number) => void;
  onComplete?: () => void;
}

interface FlyingCoin {
  node: PIXI.Container;
  glint: PIXI.Graphics;
  active: boolean;
  launched: boolean;
  delay: number;
  t: number;
  dur: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  baseScale: number;
}

const MAX_FLY_COINS = 8;

function quadBezier(p0: number, pc: number, p1: number, t: number): number {
  const inv = 1 - t;
  return inv * inv * p0 + 2 * inv * t * pc + t * t * p1;
}

/** Balanced end-card coin flight to the HUD coin pill with trailing 4-point sparkle glints and pitir-pitir SFX hooks.
 *  Zero per-frame allocations inside update(dt). Honours setReducedMotion(true). */
export class StudioCoinFly extends PIXI.Container {
  private readonly coins: FlyingCoin[] = [];
  private readonly defaultCount: number;
  private readonly stagger: number;
  private readonly duration: number;
  private reduced = false;
  private running = false;
  private total = 0;
  private remaining = 0;
  private onPlaySfx?: (cue: StudioCoinFlySfxCue, index: number, total: number) => void;
  private onArrive?: (index: number, total: number) => void;
  private onComplete?: () => void;

  public constructor(opts: StudioCoinFlyOptions = {}) {
    super();
    this.label = 'studio-coin-fly';
    this.eventMode = 'none';
    this.defaultCount = Math.max(3, Math.min(MAX_FLY_COINS, Math.round(opts.count ?? 6)));
    this.stagger = Math.max(0.025, opts.stagger ?? 0.055);
    this.duration = Math.max(0.22, opts.duration ?? 0.52);
    const coinSize = Math.max(18, opts.coinSize ?? 30);

    for (let i = 0; i < MAX_FLY_COINS; i++) {
      const glint = new PIXI.Graphics().star(0, 0, 4, 1, 0.25).fill(0xfffbe6);
      glint.visible = false;
      this.addChild(glint);

      const node = studioCoinNode(coinSize, opts.coinTexture, opts.theme);
      node.visible = false;
      this.addChild(node);

      this.coins.push({
        node, glint, active: false, launched: false, delay: 0, t: 0, dur: this.duration,
        x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0, baseScale: node.scale.x,
      });
    }
  }

  public get isFlying(): boolean {
    return this.running;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  private finishLaunch(): void {
    const done = this.onComplete;
    this.onPlaySfx = undefined;
    this.onArrive = undefined;
    this.onComplete = undefined;
    done?.();
  }

  /** Launches a staggered arc of sparkling coins from (fromX, fromY) to the HUD pill (toX, toY). */
  public launch(params: StudioCoinFlyLaunchParams): void {
    const total = Math.max(3, Math.min(MAX_FLY_COINS, Math.round(params.count ?? this.defaultCount)));
    this.total = total;
    this.onPlaySfx = params.onPlaySfx;
    this.onArrive = params.onArrive;
    this.onComplete = params.onComplete;

    if (this.reduced) {
      this.running = false;
      this.remaining = 0;
      for (const c of this.coins) {
        c.active = false;
        c.node.visible = false;
        c.glint.visible = false;
      }
      this.onPlaySfx?.('coin-hit-hud', total - 1, total);
      this.onArrive?.(total - 1, total);
      this.finishLaunch();
      return;
    }

    this.running = true;
    this.remaining = total;
    for (let i = 0; i < MAX_FLY_COINS; i++) {
      const c = this.coins[i];
      if (i >= total) {
        c.active = false;
        c.node.visible = false;
        c.glint.visible = false;
        continue;
      }
      const spread = (i - (total - 1) * 0.5) * 14;
      const arcSide = (i % 2 === 0 ? -1 : 1) * (36 + (i % 3) * 18);
      c.active = true;
      c.launched = false;
      c.delay = i * this.stagger;
      c.t = 0;
      c.dur = this.duration + (i % 2) * 0.04;
      c.x0 = params.fromX + spread;
      c.y0 = params.fromY + ((i % 3) - 1) * 8;
      c.x1 = params.toX;
      c.y1 = params.toY;
      c.cx = (c.x0 + c.x1) * 0.5 + arcSide;
      c.cy = Math.min(c.y0, c.y1) - 56 - (i % 3) * 18;
      c.node.visible = false;
      c.glint.visible = false;
    }
  }

  public update(dt: number): void {
    if (!this.running) return;
    const step = Math.max(0, Math.min(0.05, dt));
    for (let i = 0; i < this.total; i++) {
      const c = this.coins[i];
      if (!c.active) continue;
      if (c.delay > 0) {
        c.delay -= step;
        if (c.delay > 0) continue;
      }
      if (!c.launched) {
        c.launched = true;
        c.node.visible = true;
        c.glint.visible = true;
        this.onPlaySfx?.('coin-count-chime', i, this.total);
      }
      c.t += step;
      const raw = Math.min(1, c.t / c.dur);
      const u = easeOutQuad(raw);
      const pop = 1 + Math.sin(raw * Math.PI) * 0.22;
      c.node.position.set(quadBezier(c.x0, c.cx, c.x1, u), quadBezier(c.y0, c.cy, c.y1, u));
      c.node.scale.set(c.baseScale * pop);
      c.node.rotation = raw * 0.65 * (i % 2 === 0 ? 1 : -1);

      // Trailing sparkle glint slightly behind the flying coin
      const uTrail = Math.max(0, u - 0.1);
      c.glint.position.set(quadBezier(c.x0, c.cx, c.x1, uTrail), quadBezier(c.y0, c.cy, c.y1, uTrail));
      const twinkle = Math.sin(raw * Math.PI * 3) * 0.5 + 0.5;
      c.glint.scale.set(4 + twinkle * 7);
      c.glint.rotation = raw * 5 + i;
      c.glint.alpha = (1 - raw * 0.45) * (0.45 + twinkle * 0.55);

      if (raw >= 1) {
        c.active = false;
        c.node.visible = false;
        c.glint.visible = false;
        this.remaining--;
        this.onPlaySfx?.('coin-hit-hud', i, this.total);
        this.onArrive?.(i, this.total);
      }
    }

    if (this.remaining <= 0) {
      this.running = false;
      this.finishLaunch();
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.running = false;
    this.onPlaySfx = undefined;
    this.onArrive = undefined;
    this.onComplete = undefined;
    super.destroy(options ?? { children: true });
  }
}
