// ongame:studio-effects
/**
 * Studio tutorial finger (reference: skills/studio-effects/references/tutorial-finger-reference.png, m_qwcwy3bn).
 * The glove is the house bitmap in tutorialFingerArt.ts; the three tap ticks are drawn here.
 * The container sits on the target. The fingertip touches it, pulls back along the finger and taps again.
 */
import { Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { STUDIO_GLOVE_AXIS, STUDIO_GLOVE_TIP, STUDIO_GLOVE_URI } from './tutorialFingerArt.js';

/** Glove height in px on a 390 px wide layout: about 22% of the screen width, as in the reference screens. */
const GLOVE_H = 110;
const TAP_S = 0.8;
/** Pull-back from the target in px, along the finger. */
const PULL = 7;
/** Measured on the reference: tick angles in degrees; radii, stroke and origin offset as fractions of GLOVE_H. */
const TICK_DEG = [-136, -90, -44];
const TICK_R0 = 0.078;
const TICK_R1 = 0.17;
const TICK_W = 0.03;
const TICK_DY = 0.023;

export type StudioTutorialFingerOptions = {
  /** Screen-space scale: 1 = designed at 390 px width. */
  scale?: number;
  reducedMotion?: boolean;
};

export class StudioTutorialFinger extends Container {
  private readonly glove = new Sprite(Texture.EMPTY);
  private readonly ticks = new Graphics();
  private reducedMotion: boolean;
  private t = 0;

  constructor(opts: StudioTutorialFingerOptions = {}) {
    super();
    this.scale.set(opts.scale ?? 1);
    this.reducedMotion = !!opts.reducedMotion;
    this.eventMode = 'none';
    this.glove.anchor.set(STUDIO_GLOVE_TIP.x, STUDIO_GLOVE_TIP.y);
    this.ticks.position.set(0, TICK_DY * GLOVE_H);
    for (const deg of TICK_DEG) {
      const c = Math.cos((deg * Math.PI) / 180) * GLOVE_H;
      const n = Math.sin((deg * Math.PI) / 180) * GLOVE_H;
      this.ticks.moveTo(c * TICK_R0, n * TICK_R0).lineTo(c * TICK_R1, n * TICK_R1);
    }
    this.ticks.stroke({ width: TICK_W * GLOVE_H, color: 0xffffff, cap: 'round' });
    this.addChild(this.ticks, this.glove);
    void Assets.load<Texture>(STUDIO_GLOVE_URI).then((tex) => {
      if (this.destroyed) return;
      this.glove.texture = tex;
      this.glove.scale.set(GLOVE_H / tex.height);
    });
    this.pose();
  }

  /** Put the fingertip on `target` in this container's parent space; call each frame with `dt` in seconds. */
  aimAt(targetX: number, targetY: number, dt: number): void {
    this.position.set(targetX, targetY);
    if (!this.reducedMotion) this.t = (this.t + dt) % TAP_S;
    this.pose();
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.pose();
  }

  /** press is 1 with the tip on the target and 0 at full pull-back; the ticks brighten with it. */
  private pose(): void {
    const press = this.reducedMotion ? 1 : 0.5 + 0.5 * Math.cos((this.t / TAP_S) * Math.PI * 2);
    const back = (1 - press) * PULL;
    this.glove.position.set(-STUDIO_GLOVE_AXIS.x * back, -STUDIO_GLOVE_AXIS.y * back);
    this.ticks.scale.set(0.85 + 0.15 * press);
    this.ticks.alpha = 0.4 + 0.6 * press;
  }
}
