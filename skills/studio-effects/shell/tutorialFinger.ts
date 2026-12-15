// ongame:studio-effects
/**
 * Studio-standard tutorial finger overlay (reference: skills/studio-effects/references/tutorial-finger-reference.png).
 * Drawn in code so every game matches the house style without a cold-generated asset.
 */
import { Container, Graphics } from 'pixi.js';

export const STUDIO_FINGER_COLORS = {
  fill: 0xf8fafc,
  shade: 0xe2e8f0,
  outline: 0x1e3a5f,
  tick: 0xffffff,
} as const;

/** Screen-space scale: 1 = designed at 390 px width. */
export type StudioTutorialFingerOptions = {
  scale?: number;
  reducedMotion?: boolean;
};

export class StudioTutorialFinger extends Container {
  private readonly g = new Graphics();
  private readonly ticks = new Graphics();
  private t = 0;
  private readonly scaleFactor: number;
  private reducedMotion: boolean;
  private bob = 0;

  constructor(opts: StudioTutorialFingerOptions = {}) {
    super();
    this.scaleFactor = opts.scale ?? 1;
    this.reducedMotion = !!opts.reducedMotion;
    this.eventMode = 'none';
    this.addChild(this.g, this.ticks);
    this.redraw();
  }

  /** Point the finger at `target` in this container's parent space; call each frame with `dt` in seconds. */
  aimAt(targetX: number, targetY: number, dt: number): void {
    const s = this.scaleFactor;
    const offsetX = -42 * s;
    const offsetY = -78 * s;
    if (!this.reducedMotion) {
      this.t += dt;
      this.bob = Math.sin(this.t * Math.PI * 2 / 0.8) * 3 * s;
      const pulse = 0.85 + 0.15 * (0.5 + 0.5 * Math.sin(this.t * Math.PI * 2 / 0.52));
      this.ticks.scale.set(pulse);
    } else {
      this.bob = 0;
      this.ticks.scale.set(1);
    }
    this.position.set(targetX + offsetX, targetY + offsetY + this.bob);
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    if (on) this.ticks.scale.set(1);
  }

  private redraw(): void {
    const s = this.scaleFactor;
    const g = this.g;
    g.clear();
    const outline = 3 * s;
    g.setStrokeStyle({ width: outline, color: STUDIO_FINGER_COLORS.outline, join: 'round', cap: 'round' });

    // Palm
    g.circle(0, 0, 22 * s);
    g.fill({ color: STUDIO_FINGER_COLORS.fill });
    g.stroke();

    // Index finger
    g.roundRect(18 * s, -38 * s, 14 * s, 46 * s, 8 * s);
    g.fill({ color: STUDIO_FINGER_COLORS.fill });
    g.stroke();
    g.roundRect(20 * s, -36 * s, 10 * s, 20 * s, 4 * s);
    g.fill({ color: STUDIO_FINGER_COLORS.shade, alpha: 0.35 });

    // Curled fingers (simplified bumps)
    for (const [x, y, r] of [[-8, 8, 10], [8, 12, 9], [20, 6, 8]] as const) {
      g.circle(x * s, y * s, r * s);
      g.fill({ color: STUDIO_FINGER_COLORS.fill });
      g.stroke();
    }

    // Thumb
    g.roundRect(-26 * s, 4 * s, 18 * s, 12 * s, 6 * s);
    g.fill({ color: STUDIO_FINGER_COLORS.fill });
    g.stroke();

    const t = this.ticks;
    t.clear();
    t.setStrokeStyle({ width: 2.5 * s, color: STUDIO_FINGER_COLORS.tick, cap: 'round' });
    const tipX = 25 * s;
    const tipY = -40 * s;
    for (let i = 0; i < 3; i++) {
      const a = (-0.4 + i * 0.4) - Math.PI / 2;
      const len = (10 + i * 2) * s;
      t.moveTo(tipX, tipY);
      t.lineTo(tipX + Math.cos(a) * len, tipY + Math.sin(a) * len);
      t.stroke();
    }
  }
}