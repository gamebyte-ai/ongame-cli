// ongame:studio-effects
/**
 * Studio reward sparkle: glints that twinkle over a star or a coin, above all on the end card.
 * Every glint picks its own place on the target, size, wait, life and spin, so no two cycles look alike.
 * A glint pops in, turns and fades out, then waits and comes back somewhere else. Never a fixed loop.
 * Register it as feel:studio-reward-sparkle. Glints share one shape: update() allocates nothing.
 */
import { Container, Graphics, GraphicsContext, type DestroyOptions } from 'pixi.js';

export const STUDIO_REWARD_SPARKLE_FEEL_ID = 'feel:studio-reward-sparkle' as const;

export interface StudioRewardSparkleOptions {
  /** The target's on-screen width in px (the star or coin). Glints are sized and placed from it. */
  size: number;
  /** Glints on this target. Default 3; use 2 for a small coin. */
  count?: number;
  /** Glint colour. Default warm white. */
  color?: number;
  /** Random source in [0, 1). Default Math.random. */
  random?: () => number;
}

// A four-point glint, 1 unit from centre to tip, with thin waists so it reads as a star of light.
const GLINT_POINTS = [0, -1, 0.16, -0.16, 1, 0, 0.16, 0.16, 0, 1, -0.16, 0.16, -1, 0, -0.16, -0.16];
const WARM_WHITE = 0xfffbe6;

interface Glint { g: Graphics; wait: number; age: number; life: number; peak: number; spin: number }

export class StudioRewardSparkle extends Container {
  private readonly shape = new GraphicsContext().poly(GLINT_POINTS).fill(0xffffff);
  private readonly glints: Glint[] = [];
  private readonly random: () => number;
  private readonly size: number;
  private reduced = false;

  public constructor(options: StudioRewardSparkleOptions) {
    super();
    this.size = options.size;
    this.random = options.random ?? Math.random;
    for (let i = 0; i < (options.count ?? 3); i++) {
      const g = new Graphics(this.shape);
      g.tint = options.color ?? WARM_WHITE;
      this.addChild(g);
      const glint = { g, wait: 0, age: 0, life: 1, peak: 1, spin: 0 };
      this.respawn(glint);
      glint.wait *= 0.5; // the first glints arrive soon after the card opens
      this.glints.push(glint);
    }
  }

  /** Picks a new place, size, wait, life and spin for one glint. */
  private respawn(glint: Glint): void {
    const r = this.random;
    const angle = r() * Math.PI * 2, dist = Math.sqrt(r()) * this.size * 0.4;
    glint.g.position.set(Math.cos(angle) * dist, Math.sin(angle) * dist);
    glint.g.rotation = r() * Math.PI;
    glint.g.visible = false;
    glint.wait = 0.15 + r() * 1.1;
    glint.age = 0;
    glint.life = 0.45 + r() * 0.4;
    glint.peak = this.size * (0.14 + r() * 0.16);
    glint.spin = (r() < 0.5 ? -1 : 1) * (1 + r() * 1.5);
  }

  /** Call every frame with the frame time in seconds. */
  public update(dt: number): void {
    if (this.reduced) return;
    for (const glint of this.glints) {
      if (glint.wait > 0) { glint.wait -= dt; continue; }
      glint.age += dt;
      const t = glint.age / glint.life;
      if (t >= 1) { this.respawn(glint); continue; }
      const k = Math.sin(Math.PI * t); // 0 -> 1 -> 0
      glint.g.visible = true;
      glint.g.scale.set(glint.peak * k);
      glint.g.alpha = k;
      glint.g.rotation += glint.spin * dt;
    }
  }

  /** Honour prefers-reduced-motion: no glints at all. */
  public setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    if (reduced) for (const glint of this.glints) glint.g.visible = false;
  }

  public override destroy(options?: DestroyOptions): void {
    super.destroy(options ?? { children: true });
    this.shape.destroy();
  }
}
