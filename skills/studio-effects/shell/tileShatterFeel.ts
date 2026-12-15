// ongame:studio-effects
/**
 * Studio tile shatter (reference: skills/studio-effects/references/tile-shatter-reference.png, m_dgxouzrg).
 * One burst draws a hole with cracks, cube chunks in the tile's colour, water drops, smoke puffs and, when the
 * breaker's direction is given, white speed streaks. No outlines and no flash, as in the reference.
 * Register it as feel:studio-tile-shatter. Pieces are pooled: burst() and update() allocate nothing per frame.
 */
import { Container, Graphics, GraphicsContext, type DestroyOptions } from 'pixi.js';

export const STUDIO_TILE_SHATTER_FEEL_ID = 'feel:studio-tile-shatter' as const;

// Colours measured on the reference. Chunk faces, the hole's side band and the cracks are grey and tinted with
// the tile colour: a chunk's top face is x1.08 of the tile, its faces x0.72 and x0.58 of the top, the band x0.6 of
// the tile and a crack x0.54.
const CHUNK_LIGHT = 1.08;
const FACE_L = 0xb8b8b8;
const FACE_R = 0x949494;
const BAND = 0x999999;
const CRACK = 0x8a8a8a;
const HOLE = 0x36383d;
const SMOKE = [0xc6c9d4, 0xdcdce3, 0xf0eff1]; // shade, mid, lit
const WATER = 0x22bdce;
const SHINE = 0xfafeff;

// Shapes are 1 unit wide, as flat point lists. A chunk is [silhouette, left face, top face].
const CHUNK_SHAPES = [
  [ // cube
    [-0.5, -0.18, 0.02, -0.5, 0.5, -0.22, 0.5, 0.18, -0.02, 0.5, -0.5, 0.22],
    [-0.5, -0.18, -0.02, 0.1, -0.02, 0.5, -0.5, 0.22],
    [-0.5, -0.18, 0.02, -0.5, 0.5, -0.22, -0.02, 0.1],
  ],
  [ // wedge
    [-0.5, -0.05, 0.3, -0.45, 0.5, -0.1, 0.5, 0.1, 0.05, 0.45, -0.5, 0.15],
    [-0.5, -0.05, 0.05, 0.2, 0.05, 0.45, -0.5, 0.15],
    [-0.5, -0.05, 0.3, -0.45, 0.5, -0.1, 0.05, 0.2],
  ],
  [ // rock
    [-0.45, -0.1, -0.1, -0.48, 0.4, -0.35, 0.5, 0.1, 0.15, 0.48, -0.35, 0.35],
    [-0.45, -0.1, -0.05, 0.05, 0.15, 0.48, -0.35, 0.35],
    [-0.45, -0.1, -0.1, -0.48, 0.4, -0.35, 0.3, 0, -0.05, 0.05],
  ],
];
/** One burst's chunks: [size as a fraction of the tile, shape]. */
const CHUNKS = [[0.42, 0], [0.36, 0], [0.28, 1], [0.24, 1], [0.16, 2], [0.13, 2], [0.1, 2]] as const;
/** Smoke puff circles per tone, as x, y, r triples. */
const PUFF = [
  [0.12, 0.1, 0.32, -0.2, 0.12, 0.26, 0.3, -0.05, 0.24],
  [0.05, 0.02, 0.3, -0.22, 0.04, 0.24, 0.25, -0.12, 0.22],
  [-0.02, -0.06, 0.26, -0.25, -0.02, 0.19, 0.18, -0.18, 0.18],
];
const HOLE_PTS = [-0.3, -0.06, -0.18, -0.24, 0.02, -0.2, 0.12, -0.3, 0.3, -0.12, 0.26, 0.1, 0.34, 0.22, 0.1, 0.28,
  -0.08, 0.2, -0.26, 0.24, -0.22, 0.06];
/** The far wall inside the hole, where the tile's thickness shows. */
const BAND_PTS = [-0.3, -0.06, -0.18, -0.24, 0.02, -0.2, 0.12, -0.3, 0.3, -0.12, 0.27, -0.03, 0.11, -0.19, 0.02, -0.11,
  -0.17, -0.15, -0.26, 0];
/** Cracks from the hole's edge: start, bend, end. */
const CRACKS = [
  [-0.3, -0.06, -0.46, -0.02, -0.62, -0.12],
  [-0.18, -0.24, -0.26, -0.4, -0.22, -0.56],
  [0.3, -0.12, 0.46, -0.2, 0.58, -0.16],
  [0.34, 0.22, 0.44, 0.36, 0.6, 0.4],
  [-0.26, 0.24, -0.4, 0.38, -0.44, 0.54],
];
const DROPS = 10; // the first 6 are teardrops, the rest round
const TEARS = 6;
const PUFFS = 5;
const STREAKS = 3;
const TAU = Math.PI * 2;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const channel = (color: number, shift: number, k: number) =>
  Math.min(255, Math.round(((color >> shift) & 255) * k)) << shift;
const mul = (color: number, k: number) => channel(color, 16, k) | channel(color, 8, k) | channel(color, 0, k);
/** A teardrop pointing along +x, 1 unit long at k = 1. */
const tear = (c: GraphicsContext, k: number, dy: number, color: number) => c
  .moveTo(-0.6 * k, dy)
  .bezierCurveTo(-0.3 * k, dy - 0.05 * k, -0.15 * k, dy - 0.3 * k, 0.1 * k, dy - 0.3 * k)
  .arc(0.1 * k, dy, 0.3 * k, -Math.PI / 2, Math.PI / 2)
  .bezierCurveTo(-0.15 * k, dy + 0.3 * k, -0.3 * k, dy + 0.05 * k, -0.6 * k, dy)
  .fill(color);

/** One pooled piece. t is its age in seconds (below 0 while it waits to start); life 0 means idle. */
type Bit = { g: Graphics; t: number; life: number; vx: number; vy: number; spin: number; size: number };

/** 1 until `from` of the piece's life, then a straight fade to 0. */
const fadeAfter = (b: Bit, from: number) => {
  const k = b.t / b.life;
  return k < from ? 1 : 1 - (k - from) / (1 - from);
};
/** Moves a started piece r out along angle a and sends it that way at speed, lifted up by lift. */
const fling = (b: Bit, a: number, r: number, speed: number, lift: number) => {
  const c = Math.cos(a);
  const n = Math.sin(a);
  b.g.position.set(b.g.x + c * r, b.g.y + n * r);
  b.vx = c * speed;
  b.vy = n * speed - lift;
};
const move = (b: Bit, dt: number) => {
  b.g.position.set(b.g.x + b.vx * dt, b.g.y + b.vy * dt);
};

export type StudioTileShatterOptions = {
  /** On-screen tile size in px; every piece is sized from it. */
  tileSize: number;
  /** Water drop colour; default the reference cyan. */
  dropColor?: number;
  /** Bursts that can play at once; a new burst reuses the oldest. Default 4. */
  maxBursts?: number;
};

export class StudioTileShatter extends Container {
  private readonly tile: number;
  private readonly maxBursts: number;
  private readonly tearDrop: GraphicsContext;
  private readonly contexts: GraphicsContext[];
  private readonly decals: Bit[];
  private readonly smoke: Bit[];
  private readonly chunks: Bit[];
  private readonly drops: Bit[];
  private readonly streaks: Bit[];
  private slot = 0;

  constructor(opts: StudioTileShatterOptions) {
    // Its own render group: a piece showing or hiding rebuilds only this group's draw list, not the scene's.
    super({ isRenderGroup: true });
    this.eventMode = 'none';
    this.tile = opts.tileSize;
    this.maxBursts = opts.maxBursts ?? 4;
    const water = opts.dropColor ?? WATER;
    const shapes = CHUNK_SHAPES.map(([body, left, top]) =>
      new GraphicsContext().poly(body).fill(FACE_R).poly(left).fill(FACE_L).poly(top).fill(0xffffff));
    this.tearDrop = tear(tear(new GraphicsContext(), 1, 0, mul(water, 0.9)), 0.9, -0.03, water)
      .ellipse(0.1, -0.12, 0.17, 0.09).fill(mul(water, 1.22))
      .ellipse(0.17, -0.15, 0.06, 0.035).fill(SHINE);
    const roundDrop = new GraphicsContext()
      .circle(0, 0, 0.5).fill(mul(water, 0.9))
      .circle(0, -0.04, 0.44).fill(water)
      .ellipse(-0.04, -0.2, 0.28, 0.14).fill(mul(water, 1.22))
      .ellipse(0.12, -0.24, 0.1, 0.06).fill(SHINE);
    const puff = new GraphicsContext();
    PUFF.forEach((circles, tone) => {
      for (let j = 0; j < circles.length; j += 3) puff.circle(circles[j], circles[j + 1], circles[j + 2]);
      puff.fill(SMOKE[tone]);
    });
    const streak = new GraphicsContext()
      .moveTo(-0.5, 0).lineTo(0.42, -0.045).quadraticCurveTo(0.5, 0, 0.42, 0.045).closePath().fill(0xffffff);
    const hole = new GraphicsContext().poly(HOLE_PTS).fill(HOLE);
    const band = new GraphicsContext().poly(BAND_PTS).fill(BAND);
    for (const [ax, ay, bx, by, cx, cy] of CRACKS) {
      band.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 0.035, color: CRACK, cap: 'round' })
        .moveTo(bx, by).lineTo(cx, cy).stroke({ width: 0.018, color: CRACK, cap: 'round' });
    }
    this.contexts = [...shapes, this.tearDrop, roundDrop, puff, streak, hole, band];

    // Back to front: decal, smoke, chunks, drops, streaks.
    const pool = (n: number, context: (i: number) => GraphicsContext): Bit[] => {
      const layer = this.addChild(new Container());
      return Array.from({ length: n * this.maxBursts }, (_, i) => {
        const g = layer.addChild(new Graphics(context(i)));
        g.visible = false;
        return { g, t: 0, life: 0, vx: 0, vy: 0, spin: 0, size: 1 };
      });
    };
    this.decals = pool(2, (i) => (i % 2 ? band : hole));
    this.smoke = pool(PUFFS, () => puff);
    this.chunks = pool(CHUNKS.length, (i) => shapes[CHUNKS[i % CHUNKS.length][1]]);
    this.drops = pool(DROPS, (i) => (i % DROPS < TEARS ? this.tearDrop : roundDrop));
    this.streaks = pool(STREAKS, () => streak);
  }

  /**
   * Break a tile at x, y in this container's space. tileColor is the tile's top colour (0xRRGGBB).
   * dir is the breaker's motion; give it for a fast break to add speed streaks behind the impact.
   */
  burst(x: number, y: number, tileColor: number, dir?: { x: number; y: number }): void {
    const T = this.tile;
    const s = this.slot;
    this.slot = (s + 1) % this.maxBursts;
    this.start(this.decals[s * 2], x, y, T, 0.6, 0);
    const band = this.start(this.decals[s * 2 + 1], x, y, T, 0.6, 0);
    band.g.tint = tileColor;
    const chunkTint = mul(tileColor, CHUNK_LIGHT);

    for (let i = 0; i < CHUNKS.length; i++) {
      const frac = CHUNKS[i][0];
      const b = this.start(this.chunks[s * CHUNKS.length + i], x, y, frac * T, rand(0.36, 0.52), 0);
      fling(b, (i / CHUNKS.length) * TAU + rand(-0.3, 0.3), 0.15 * T, rand(2.2, 4.2) * T * (1.25 - frac), 1.5 * T);
      b.spin = rand(-5, 5);
      b.g.tint = chunkTint;
      b.g.rotation = rand(-0.4, 0.4);
    }

    for (let i = 0; i < DROPS; i++) {
      const size = (i < TEARS ? rand(0.28, 0.45) : rand(0.1, 0.2)) * T;
      const b = this.start(this.drops[s * DROPS + i], x, y, size, rand(0.4, 0.6), rand(0.017, 0.05));
      fling(b, (i / DROPS) * TAU + 0.3 + rand(-0.25, 0.25), 0.2 * T, rand(3, 5.5) * T, 1.5 * T);
    }

    for (let i = 0; i < PUFFS; i++) {
      const b = this.start(this.smoke[s * PUFFS + i], x, y, rand(0.45, 0.7) * T, rand(0.35, 0.5), rand(0.033, 0.083));
      fling(b, rand(0, TAU), rand(0, 0.25) * T, rand(0.4, 1.2) * T, 0.6 * T);
    }

    const len = dir ? Math.hypot(dir.x, dir.y) : 0;
    if (!dir || !len) {
      // No direction, no streaks: hide the streaks of the burst this slot replaces.
      for (let i = 0; i < STREAKS; i++) this.start(this.streaks[s * STREAKS + i], x, y, 0, 0, 0);
      return;
    }
    const dx = dir.x / len;
    const dy = dir.y / len;
    for (let i = 0; i < STREAKS; i++) {
      const back = (0.55 + 0.1 * i) * T;
      const side = (i - 1) * 0.2 * T;
      const b = this.start(this.streaks[s * STREAKS + i], x - dx * back - dy * side, y - dy * back + dx * side,
        rand(0.9, 1.3) * T, rand(0.15, 0.22), 0);
      b.vx = dx * 1.5 * T;
      b.vy = dy * 1.5 * T;
      b.g.rotation = Math.atan2(dy, dx);
      b.g.scale.y = T;
    }
  }

  /** Advance every piece by dt seconds; call each frame. */
  update(dt: number): void {
    const T = this.tile;
    for (const b of this.decals) {
      if (this.age(b, dt)) b.g.alpha = fadeAfter(b, 0.65);
    }
    const drag = Math.exp(-4 * dt);
    for (const b of this.smoke) {
      if (!this.age(b, dt)) continue;
      b.vx *= drag;
      b.vy *= drag;
      move(b, dt);
      const k = b.t / b.life;
      b.g.scale.set(b.size * (0.55 + 0.6 * (1 - (1 - k) * (1 - k))));
      b.g.alpha = 1 - k * k;
    }
    for (const b of this.chunks) {
      if (!this.age(b, dt)) continue;
      b.vy += 9 * T * dt;
      move(b, dt);
      const fade = fadeAfter(b, 0.6);
      b.g.rotation += b.spin * dt;
      b.g.scale.set(b.size * (0.7 + 0.3 * fade));
      b.g.alpha = fade;
    }
    for (const b of this.drops) {
      if (!this.age(b, dt)) continue;
      b.vy += 10 * T * dt;
      move(b, dt);
      b.g.alpha = fadeAfter(b, 0.7);
      if (b.g.context === this.tearDrop) {
        // Head first along the flight; flipped when flying left so the shine stays on top.
        b.g.rotation = Math.atan2(b.vy, b.vx);
        b.g.scale.set(b.size, b.vx < 0 ? -b.size : b.size);
      }
    }
    for (const b of this.streaks) {
      if (!this.age(b, dt)) continue;
      move(b, dt);
      const k = b.t / b.life;
      b.g.scale.x = b.size * (1 - 0.4 * k);
      b.g.alpha = 0.9 * (1 - k);
    }
  }

  override destroy(options?: DestroyOptions): void {
    super.destroy(options);
    for (const c of this.contexts) c.destroy();
  }

  private start(b: Bit, x: number, y: number, size: number, life: number, delay: number): Bit {
    b.t = -delay;
    b.life = life;
    b.size = size;
    b.vx = b.vy = b.spin = 0;
    b.g.visible = false;
    b.g.alpha = 1;
    b.g.rotation = 0;
    b.g.position.set(x, y);
    b.g.scale.set(size);
    return b;
  }

  /** Ages a piece by dt; true while it is on screen. */
  private age(b: Bit, dt: number): boolean {
    if (b.life <= 0) return false;
    b.t += dt;
    if (b.t >= b.life) b.life = 0;
    b.g.visible = b.life > 0 && b.t >= 0;
    return b.g.visible;
  }
}
