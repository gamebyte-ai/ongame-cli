// ongame:soft-launch-end-card - written by the onGame soft-launch-end-card skill (apply.mjs). Change the skill, not this copy.
/** Pure timing, easing, layout, kerning, and choreography evaluator for the soft-launch standard end card.
 *
 * Measured frame-by-frame from com.pg.slice reference footage (v_332x520b: 146 frames / 4.863 s,
 * v_wro3lhza: 62 frames / 2.070 s at 720x1558), extended with slap-impact splash FX, non-overlapping
 * letter kerning, deliberate exit motion, and multi-bounce stacking coin physics. Zero renderer
 * dependencies so Pixi, Three, DOM, Unity ports and unit tests share one source of truth.
 */

export const SOFT_LAUNCH_TIMING = Object.freeze({
  /** Dark scrim fades over paused gameplay from 0 -> scrimMaxAlpha. */
  scrimFadeMs: 233,
  scrimMaxAlpha: 0.86,

  /** Phase 1: pre-end-card celebration interstitial ("Amazing!" or logo intro, 0 -> 1833 ms). */
  amazingStartMs: 0,
  amazingExitStartMs: 1560,
  amazingEndMs: 1833,
  logoImpactSlapMs: 150,
  logoImpactFlashMs: 260,
  logoSplashSpreadMs: 420,
  logoImpactParticleMs: 560,
  logoBackplateStartMs: 0,
  logoBackplateDurationMs: 167,
  logoFirstPassVfxStartMs: 0,
  logoFirstPassVfxDurationMs: 167,
  logoTopWordStartMs: 140,
  logoLetterStaggerMs: 36,
  logoLetterPopMs: 140,
  logoSecondPassVfxStartMs: 333,
  logoSecondPassVfxDurationMs: 100,
  logoBottomWordStartMs: 433,
  logoRingStartMs: 567,
  logoRingDurationMs: 200,
  logoGlintStartMs: 733,
  logoGlintDurationMs: 133,
  logoExitAnticipationStartMs: 1667,
  logoExitAnticipationMs: 67,
  logoExitCollapseStartMs: 1733,
  logoExitCollapseMs: 100,
  logoEndMs: 1833,

  /** Phase 2: standard soft-launch end card (1833 ms -> settled ~3500 ms). */
  coinsStartMs: 1833,
  coinsDurationMs: 726,
  coinCount: 6,
  coinStaggerMs: 48,
  coinDropMs: 420,
  rewardCountPopStartMs: 2300,
  rewardCountPopMs: 67,

  /** Two-line "Level N / Completed" title pops letter-by-letter concurrently. */
  titleStartMs: 2200,
  titleLetterStaggerMs: 40,
  titleLetterPopMs: 120,

  /** Optional 3-star row when a game uses star ratings. */
  starsStartMs: 2433,
  starStaggerMs: 110,
  starPopMs: 150,

  /** Milestone icon pops first; pill bar expands right-to-left out from behind it. */
  milestoneIconStartMs: 2500,
  milestoneIconPopMs: 167,
  milestoneBarStartMs: 2700,
  milestoneBarRevealMs: 133,

  /** Primary CTA ("Continue") pops in; optional 2X rewarded ad CTA follows 80 ms later. */
  ctaPopStartMs: 2833,
  ctaPopMs: 133,
  secondaryCtaDelayMs: 80,

  /** Milestone progress bar increments from previous value to new value. */
  milestoneFillStartMs: 3333,
  milestoneFillDurationMs: 134,

  /** Celebratory background fireworks behind logo intro and end card. */
  fireworkStartMs: 167,
  fireworkIntervalMs: 460,
  endCardFireworkStartMs: 2700,
  settledMs: 3500,
});

/** Normalized viewport anchors measured from settled reference frame (720x1558). */
export const SOFT_LAUNCH_LAYOUT = Object.freeze({
  logoCy: 0.39,
  logoMaxWidthRatio: 0.76,
  logoMaxHeightRatio: 0.25,
  titleLine1Cy: 0.172,
  titleLine2Cy: 0.258,
  starsCy: 0.375,
  coinsCy: 0.509,
  milestoneCy: 0.692,
  milestoneBarWidthRatio: 0.61,
  milestoneBarHeightRatio: 0.028,
  ctaCy: 0.785,
  ctaWidthRatio: 0.44,
  secondaryCtaCy: 0.87,
});

export interface CoinStackSlot {
  /** Pile index (0 = left, 1 = right, 2 = center hero pile). */
  readonly pile: number;
  /** Bottom-to-top rank inside the pile (0 = base coin). */
  readonly rank: number;
  /** Settled X offset relative to coinsLayer center (at scale 1). */
  readonly x: number;
  /** Settled Y offset relative to coinsLayer center (at scale 1). */
  readonly y: number;
  /** Horizontal launch offset so coins arc organically into each pile. */
  readonly spawnOffsetX: number;
  /** Vertical drop height above settled Y (positive px, subtracted at launch). */
  readonly dropHeight: number;
  /** Initial airborne spin in radians. */
  readonly initialSpin: number;
}

/** Deterministic balanced 3-pile bottom-to-top coin stack (6 coins: never overcrowded) so upper coins bounce on lower ones. */
export const COIN_STACK_LAYOUT: readonly CoinStackSlot[] = Object.freeze([
  Object.freeze({ pile: 0, rank: 0, x: -34, y: 12, spawnOffsetX: -24, dropHeight: 205, initialSpin: -0.42 }),
  Object.freeze({ pile: 1, rank: 0, x: 34, y: 12, spawnOffsetX: 24, dropHeight: 215, initialSpin: 0.44 }),
  Object.freeze({ pile: 2, rank: 0, x: 0, y: 16, spawnOffsetX: -10, dropHeight: 222, initialSpin: -0.34 }),
  Object.freeze({ pile: 0, rank: 1, x: -34, y: 0, spawnOffsetX: -16, dropHeight: 218, initialSpin: 0.38 }),
  Object.freeze({ pile: 1, rank: 1, x: 34, y: 0, spawnOffsetX: 18, dropHeight: 222, initialSpin: -0.4 }),
  Object.freeze({ pile: 2, rank: 1, x: 0, y: 2, spawnOffsetX: 12, dropHeight: 234, initialSpin: 0.36 }),
]);

/** Cube Land progression rule: the lobby stays closed on early levels, so each win goes straight to the next level;
 *  after `SOFT_LAUNCH_DIRECT_NEXT_UNTIL_LEVEL`, tapping Claim collects coins and returns to Home. */
export type SoftLaunchWinFlowMode = 'direct-next' | 'claim-to-home';
export const SOFT_LAUNCH_DIRECT_NEXT_UNTIL_LEVEL = 11;

export function resolveSoftLaunchWinFlow(
  level: number,
  directNextUntilLevel = SOFT_LAUNCH_DIRECT_NEXT_UNTIL_LEVEL,
): SoftLaunchWinFlowMode {
  return level <= directNextUntilLevel ? 'direct-next' : 'claim-to-home';
}

export function softLaunchCtaLabelForFlow(mode: SoftLaunchWinFlowMode): string {
  return mode === 'claim-to-home' ? 'Claim' : 'Continue';
}

export function defaultSoftLaunchCtaLabel(
  level: number,
  directNextUntilLevel = SOFT_LAUNCH_DIRECT_NEXT_UNTIL_LEVEL,
): string {
  return softLaunchCtaLabelForFlow(resolveSoftLaunchWinFlow(level, directNextUntilLevel));
}

/** Precomputed index of the coin directly above each slot in the same pile (-1 if top of pile). */
const COIN_ABOVE_INDEX: readonly number[] = Object.freeze(
  COIN_STACK_LAYOUT.map((slot, i) => {
    for (let j = i + 1; j < COIN_STACK_LAYOUT.length; j += 1) {
      if (COIN_STACK_LAYOUT[j].pile === slot.pile && COIN_STACK_LAYOUT[j].rank === slot.rank + 1) {
        return j;
      }
    }
    return -1;
  }),
);

export interface EndCardInsets {
  top?: number;
  bottom?: number;
}

export interface EndCardLayout {
  width: number;
  height: number;
  cx: number;
  scale: number;
  logoCy: number;
  logoMaxWidth: number;
  logoMaxHeight: number;
  titleLine1Y: number;
  titleLine2Y: number;
  titleFontSize: number;
  starsY: number;
  coinsY: number;
  rewardLabelY: number;
  milestoneY: number;
  milestoneBarX: number;
  milestoneBarWidth: number;
  milestoneBarHeight: number;
  milestoneIconX: number;
  milestoneIconSize: number;
  ctaY: number;
  ctaWidth: number;
  ctaHeight: number;
  secondaryCtaY: number;
  secondaryCtaWidth: number;
  secondaryCtaHeight: number;
}

export interface LetterLineLayout {
  /** Horizontal centers of each character relative to the line center (0). */
  offsets: number[];
  /** Unscaled line width including stroke & tracking clearance. */
  totalWidth: number;
  /** Uniform scale (<= 1) to fit within maxWidth without compressing letter spacing. */
  fitScale: number;
}

export interface TwoLineLogoMetrics {
  topFontSize: number;
  bottomFontSize: number;
  topY: number;
  bottomY: number;
  /** Minimum guaranteed vertical gap between visual line bounds in px. */
  lineGap: number;
}

export interface LetterPopState {
  visible: boolean;
  scale: number;
  alpha: number;
  offsetY: number;
  rotation: number;
}

export interface LogoIntroState {
  phase: 'enter' | 'hold' | 'exit' | 'done';
  active: boolean;
  backplateScale: number;
  /** 0 -> 1 slap impact slam progress (0 -> logoImpactSlapMs). */
  impactProgress: number;
  /** 0 -> 1 radial splash/particles spread progress (0 -> logoSplashSpreadMs). */
  splashSpread: number;
  /** Horizontal squash/stretch multiplier on slap impact (widens on hit, settles to 1). */
  impactSquashX: number;
  /** Vertical squash/stretch multiplier on slap impact (flattens on hit, settles to 1). */
  impactSquashY: number;
  /** Decaying impact micro-shake offset in px. */
  impactShakeX: number;
  impactShakeY: number;
  firstVfxT: number;
  secondVfxT: number;
  ringProgress: number;
  glintProgress: number;
  rootScale: number;
  rootAlpha: number;
  /** Deliberate exit vertical lift/dip in px during anticipation & collapse. */
  exitOffsetY: number;
  /** Deliberate exit whip tilt in radians during anticipation & collapse. */
  exitRotation: number;
  /** 0 -> 1 exit shockwave/particle burst progress during collapse. */
  exitBurstProgress: number;
}

export interface CoinDropState {
  visible: boolean;
  /** Local X in coinsLayer coordinates (at scale 1). */
  x: number;
  /** Local Y in coinsLayer coordinates (at scale 1; includes bounce height + stack clink dip). */
  y: number;
  /** Horizontal squash/stretch multiplier (widens on bounce impact, settles to 1). */
  scaleX: number;
  /** Vertical squash/stretch multiplier (flattens on bounce impact, settles to 1). */
  scaleY: number;
  rotation: number;
  alpha: number;
  /** Number of stack impacts completed (0 = airborne first fall, 1..3 = post-bounce). */
  bounceCount: number;
  /** 0 -> 1 sparkle glint peak right on bounce contact. */
  impactFlash: number;
}

export interface EndCardEvalOptions {
  milestoneFrom?: number;
  milestoneTo?: number;
  milestoneTotal?: number;
  hasSecondaryCta?: boolean;
  reducedMotion?: boolean;
}

export interface EndCardState {
  active: boolean;
  scrimAlpha: number;
  coinProgress: number;
  rewardScale: number;
  rewardAlpha: number;
  milestoneIconScale: number;
  milestoneBarScaleX: number;
  milestoneFillFraction: number;
  milestoneShownValue: number;
  milestonePulse: number;
  ctaScale: number;
  ctaInteractive: boolean;
  secondaryCtaScale: number;
  secondaryCtaInteractive: boolean;
  fireworksActive: boolean;
  fireworksSpawning: boolean;
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const x = clamp01(t) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

export function easeInBack(t: number, overshoot = 1.70158): number {
  const x = clamp01(t);
  return (overshoot + 1) * x * x * x - overshoot * x * x;
}

function popScale(t: number, overshoot: number): number {
  return t > 0 ? Math.max(0, easeOutBack(t, overshoot)) : 0;
}

function impactPulse(u: number, center: number, halfWidth: number): number {
  const dist = Math.abs(u - center);
  if (dist >= halfWidth) return 0;
  const x = 1 - dist / halfWidth;
  return x * x;
}

/** Normalized progress within [startMs, startMs + durationMs]. */
export function segmentProgress(elapsedMs: number, startMs: number, durationMs: number): number {
  if (durationMs <= 0) return elapsedMs >= startMs ? 1 : 0;
  return clamp01((elapsedMs - startMs) / durationMs);
}

const NARROW_GLYPHS = new Set(['I', 'i', 'l', '1', '!', '.', '|', "'", 'j', 't']);

/** Computes non-overlapping horizontal centers for letter-by-letter display text.
 *  Guarantees at least `trackingPx` clearance between every pair of adjacent non-space glyphs
 *  (accounting for thick rounded strokes) and uniformly scales the line to fit `maxWidth`
 *  instead of compressing kerning.
 */
export function computeLetterLineLayout(
  text: string,
  measuredWidths: readonly number[],
  fontSize: number,
  strokeWidth: number,
  maxWidth = Infinity,
): LetterLineLayout {
  const trackingPx = Math.max(2, Math.round(strokeWidth * 0.45 + fontSize * 0.05));
  const chars = Array.from(text);
  const offsets: number[] = [];
  let cursor = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const measured = measuredWidths[i] ?? 0;
    let slotW: number;
    if (ch === ' ') {
      slotW = Math.max(fontSize * 0.36, measured);
    } else {
      const floorRatio = NARROW_GLYPHS.has(ch) ? 0.30 : 0.46;
      const minW = fontSize * floorRatio + strokeWidth * 0.5;
      slotW = Math.max(minW, measured > 0 ? measured : fontSize * 0.64 + strokeWidth * 0.5);
    }
    if (i > 0 && ch !== ' ' && chars[i - 1] !== ' ') {
      cursor += trackingPx;
    }
    offsets.push(cursor + slotW / 2);
    cursor += slotW;
  }

  const half = cursor / 2;
  for (let i = 0; i < offsets.length; i++) offsets[i] -= half;

  const fitScale = maxWidth > 0 && Number.isFinite(maxWidth) && cursor > maxWidth
    ? maxWidth / cursor
    : 1;

  return { offsets, totalWidth: cursor, fitScale };
}

/** Computes non-overlapping vertical positions and font sizes for a two-line logo inside `maxHeight`. */
export function computeTwoLineLogoMetrics(
  baseFontSize: number,
  hasBottomWord: boolean,
  maxHeight: number,
): TwoLineLogoMetrics {
  if (!hasBottomWord) {
    const singleMax = Math.max(20, Math.floor(maxHeight / 1.25));
    const topFontSize = Math.min(baseFontSize, singleMax);
    return { topFontSize, bottomFontSize: 0, topY: 0, bottomY: 0, lineGap: 0 };
  }
  const bottomRatio = 0.92;
  const visualHeightFactor = 1.22; // cap height + thick round stroke + drop shadow
  const gapFactor = 0.12;
  const totalUnitH = (1 + bottomRatio) * visualHeightFactor + gapFactor;
  const maxAllowedBase = Math.max(18, Math.floor(maxHeight / totalUnitH));
  const topFontSize = Math.min(baseFontSize, maxAllowedBase);
  const bottomFontSize = Math.round(topFontSize * bottomRatio);
  const topVisualH = topFontSize * visualHeightFactor;
  const bottomVisualH = bottomFontSize * visualHeightFactor;
  const lineGap = Math.max(4, Math.round(topFontSize * gapFactor));
  const centerDist = (topVisualH + bottomVisualH) / 2 + lineGap;
  const topY = -centerDist * (bottomVisualH / (topVisualH + bottomVisualH));
  const bottomY = centerDist + topY;
  return { topFontSize, bottomFontSize, topY, bottomY, lineGap };
}

/** Evaluates a single character's dimensional letter-by-letter pop-in ("pıtır pıtır"). Pass `out` to avoid allocation. */
export function evaluateLetterPop(
  elapsedMs: number,
  startMs: number,
  index: number,
  staggerMs: number,
  popMs: number,
  overshoot = 2.25,
  reducedMotion = false,
  out: LetterPopState = { visible: false, scale: 0, alpha: 0, offsetY: 0, rotation: 0 },
): LetterPopState {
  const charStart = startMs + index * staggerMs;
  if (reducedMotion) {
    const visible = elapsedMs >= startMs;
    out.visible = visible;
    out.scale = visible ? 1 : 0;
    out.alpha = visible ? 1 : 0;
    out.offsetY = 0;
    out.rotation = 0;
    return out;
  }
  if (elapsedMs < charStart) {
    out.visible = false;
    out.scale = 0;
    out.alpha = 0;
    out.offsetY = 12;
    out.rotation = -0.15;
    return out;
  }
  const t = segmentProgress(elapsedMs, charStart, popMs);
  const eased = easeOutCubic(t);
  out.visible = true;
  out.scale = Math.max(0, easeOutBack(t, overshoot));
  out.alpha = clamp01(t * 3.2);
  out.offsetY = (1 - eased) * 12;
  out.rotation = (1 - eased) * 0.15 * (index % 2 === 0 ? -1 : 1);
  return out;
}

/** Evaluates Phase 1 (0 -> 1833 ms): slap-impact splash FX, staggered logo intro, hold, and deliberate exit. */
export function evaluateLogoIntro(
  elapsedMs: number,
  reducedMotion = false,
  out: LogoIntroState = {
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
  },
): LogoIntroState {
  const T = SOFT_LAUNCH_TIMING;

  if (elapsedMs >= T.logoEndMs) {
    out.phase = 'done';
    out.active = false;
    out.backplateScale = 0;
    out.impactProgress = 1;
    out.splashSpread = 1;
    out.impactSquashX = 1;
    out.impactSquashY = 1;
    out.impactShakeX = 0;
    out.impactShakeY = 0;
    out.firstVfxT = 1;
    out.secondVfxT = 1;
    out.ringProgress = 1;
    out.glintProgress = 1;
    out.rootScale = 0;
    out.rootAlpha = 0;
    out.exitOffsetY = -38;
    out.exitRotation = 0.27;
    out.exitBurstProgress = 1;
    return out;
  }

  if (reducedMotion) {
    const exitT = segmentProgress(elapsedMs, T.logoExitCollapseStartMs, T.logoExitCollapseMs);
    out.phase = elapsedMs >= T.logoExitAnticipationStartMs ? 'exit' : 'hold';
    out.active = true;
    out.backplateScale = 1;
    out.impactProgress = 1;
    out.splashSpread = 1;
    out.impactSquashX = 1;
    out.impactSquashY = 1;
    out.impactShakeX = 0;
    out.impactShakeY = 0;
    out.firstVfxT = 1;
    out.secondVfxT = 1;
    out.ringProgress = 1;
    out.glintProgress = 1;
    out.rootScale = 1;
    out.rootAlpha = 1 - exitT;
    out.exitOffsetY = 0;
    out.exitRotation = 0;
    out.exitBurstProgress = 0;
    return out;
  }

  const backplateT = segmentProgress(elapsedMs, T.logoBackplateStartMs, T.logoBackplateDurationMs);
  out.backplateScale = backplateT <= 0 ? 0 : 0.25 + 0.75 * easeOutBack(backplateT, 1.7);
  out.impactProgress = segmentProgress(elapsedMs, 0, T.logoImpactSlapMs);
  out.splashSpread = easeOutCubic(segmentProgress(elapsedMs, 0, T.logoSplashSpreadMs));

  // Slap squash-and-stretch right as the splash hits the screen (widens horizontally, compresses vertically, rebounds).
  const squashT = segmentProgress(elapsedMs, 20, 240);
  if (squashT > 0 && squashT < 1) {
    const decay = (1 - squashT) * (1 - squashT);
    const wave = Math.sin(squashT * Math.PI * 2.5) * decay;
    out.impactSquashX = 1 + 0.34 * wave;
    out.impactSquashY = 1 - 0.28 * wave;
  } else {
    out.impactSquashX = 1;
    out.impactSquashY = 1;
  }

  const shakeT = segmentProgress(elapsedMs, 20, 190);
  if (shakeT > 0 && shakeT < 1) {
    const shakeDecay = (1 - shakeT) * (1 - shakeT);
    out.impactShakeX = Math.sin(elapsedMs * 0.095) * 6 * shakeDecay;
    out.impactShakeY = Math.cos(elapsedMs * 0.125) * 4.5 * shakeDecay;
  } else {
    out.impactShakeX = 0;
    out.impactShakeY = 0;
  }

  out.firstVfxT = segmentProgress(elapsedMs, T.logoFirstPassVfxStartMs, T.logoFirstPassVfxDurationMs);
  out.secondVfxT = segmentProgress(elapsedMs, T.logoSecondPassVfxStartMs, T.logoSecondPassVfxDurationMs);
  out.ringProgress = easeOutCubic(segmentProgress(elapsedMs, T.logoRingStartMs, T.logoRingDurationMs));
  out.glintProgress = segmentProgress(elapsedMs, T.logoGlintStartMs, T.logoGlintDurationMs);

  let phase: LogoIntroState['phase'] = 'enter';
  let rootScale = 1;
  let rootAlpha = 1;
  let exitOffsetY = 0;
  let exitRotation = 0;
  let exitBurstProgress = 0;

  if (elapsedMs >= T.logoExitCollapseStartMs) {
    phase = 'exit';
    const ct = segmentProgress(elapsedMs, T.logoExitCollapseStartMs, T.logoExitCollapseMs);
    rootScale = Math.max(0, 1.16 * (1 - easeInBack(ct, 1.2)));
    rootAlpha = clamp01(1 - ct * 1.15);
    exitOffsetY = 6 - 44 * ct * ct;
    exitRotation = -0.07 + 0.34 * easeOutCubic(ct);
    exitBurstProgress = ct;
  } else if (elapsedMs >= T.logoExitAnticipationStartMs) {
    phase = 'exit';
    const at = segmentProgress(elapsedMs, T.logoExitAnticipationStartMs, T.logoExitAnticipationMs);
    const easedAt = easeOutCubic(at);
    rootScale = 1 + 0.16 * easedAt;
    exitOffsetY = 6 * easedAt;
    exitRotation = -0.07 * easedAt;
  } else if (elapsedMs >= T.logoRingStartMs + T.logoRingDurationMs) {
    phase = 'hold';
  }

  out.phase = phase;
  out.active = true;
  out.rootScale = rootScale;
  out.rootAlpha = rootAlpha;
  out.exitOffsetY = exitOffsetY;
  out.exitRotation = exitRotation;
  out.exitBurstProgress = exitBurstProgress;
  return out;
}

const COIN_HIT_1 = 0.42;
const COIN_HIT_2 = 0.72;
const COIN_HIT_3 = 0.90;

/** Evaluates gravity fall, 3-bounce restitution, squash-stretch, spin, and pile-clink reaction for one coin. */
export function evaluateCoinDrop(
  elapsedMs: number,
  coinIndex: number,
  reducedMotion = false,
  out: CoinDropState = {
    visible: false,
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    alpha: 0,
    bounceCount: 0,
    impactFlash: 0,
  },
): CoinDropState {
  const slot = COIN_STACK_LAYOUT[coinIndex % COIN_STACK_LAYOUT.length];
  const T = SOFT_LAUNCH_TIMING;
  const startMs = T.coinsStartMs + coinIndex * T.coinStaggerMs;

  if (reducedMotion) {
    const visible = elapsedMs >= T.coinsStartMs;
    out.visible = visible;
    out.x = slot.x;
    out.y = slot.y;
    out.scaleX = 1;
    out.scaleY = 1;
    out.rotation = 0;
    out.alpha = visible ? 1 : 0;
    out.bounceCount = visible ? 3 : 0;
    out.impactFlash = 0;
    return out;
  }

  if (elapsedMs < startMs) {
    out.visible = false;
    out.x = slot.x + slot.spawnOffsetX;
    out.y = slot.y - slot.dropHeight;
    out.scaleX = 0.9;
    out.scaleY = 1.12;
    out.rotation = slot.initialSpin;
    out.alpha = 0;
    out.bounceCount = 0;
    out.impactFlash = 0;
    return out;
  }

  const u = segmentProgress(elapsedMs, startMs, T.coinDropMs);
  let height = 0;
  let bounceCount = 3;
  let stretchX = 1;
  let stretchY = 1;

  if (u < COIN_HIT_1) {
    const s = u / COIN_HIT_1;
    height = slot.dropHeight * (1 - s * s);
    bounceCount = 0;
    stretchX = 0.96 - 0.06 * s;
    stretchY = 1.04 + 0.12 * s;
  } else if (u < COIN_HIT_2) {
    const s = (u - COIN_HIT_1) / (COIN_HIT_2 - COIN_HIT_1);
    height = slot.dropHeight * 0.26 * (4 * s * (1 - s));
    bounceCount = 1;
  } else if (u < COIN_HIT_3) {
    const s = (u - COIN_HIT_2) / (COIN_HIT_3 - COIN_HIT_2);
    height = slot.dropHeight * 0.085 * (4 * s * (1 - s));
    bounceCount = 2;
  } else if (u < 1) {
    const s = (u - COIN_HIT_3) / (1 - COIN_HIT_3);
    height = slot.dropHeight * 0.022 * (4 * s * (1 - s));
    bounceCount = 3;
  }

  const p1 = impactPulse(u, COIN_HIT_1, 0.09);
  const p2 = impactPulse(u, COIN_HIT_2, 0.07);
  const p3 = impactPulse(u, COIN_HIT_3, 0.05);
  const squash = p1 * 0.24 + p2 * 0.12 + p3 * 0.05;

  // Stack clink reaction when the next coin directly above in the same pile strikes this pile.
  const slotIdx = coinIndex % COIN_STACK_LAYOUT.length;
  const aboveIdx = COIN_ABOVE_INDEX[slotIdx];
  let clink = 0;
  if (aboveIdx >= 0) {
    const aboveU = segmentProgress(elapsedMs, T.coinsStartMs + aboveIdx * T.coinStaggerMs, T.coinDropMs);
    clink = impactPulse(aboveU, COIN_HIT_1, 0.085);
  }

  const horizT = clamp01(u / COIN_HIT_2);
  const xOffset = slot.spawnOffsetX * (1 - easeOutCubic(horizT)) * (1 - horizT * 0.35);
  const wobbleDecay = clamp01(1 - u / 0.94);
  const bounceSign = bounceCount % 2 === 0 ? 1 : -0.65;

  out.visible = true;
  out.x = slot.x + xOffset;
  out.y = slot.y - height + clink * 2.8;
  out.scaleX = stretchX + squash + clink * 0.12;
  out.scaleY = Math.max(0.68, stretchY - squash * 0.92 - clink * 0.1);
  out.rotation = slot.initialSpin * wobbleDecay * wobbleDecay * bounceSign;
  out.alpha = clamp01(u * 6);
  out.bounceCount = bounceCount;
  out.impactFlash = Math.min(1, p1 + p2 * 0.65);
  return out;
}

/** Evaluates the live coin reward count-up as coins land and bounce onto the stack. */
export function evaluateRewardTally(elapsedMs: number, rewardCoins: number, reducedMotion = false): number {
  const total = Math.max(0, Math.round(rewardCoins));
  if (total === 0 || reducedMotion) return total;
  const T = SOFT_LAUNCH_TIMING;
  if (elapsedMs < T.coinsStartMs) return 0;
  if (elapsedMs >= T.rewardCountPopStartMs + T.rewardCountPopMs) return total;

  let landedFraction = 0;
  const count = COIN_STACK_LAYOUT.length;
  for (let i = 0; i < count; i++) {
    const hit1Ms = T.coinsStartMs + i * T.coinStaggerMs + T.coinDropMs * COIN_HIT_1;
    landedFraction += segmentProgress(elapsedMs, hit1Ms - 45, 70);
  }
  return Math.min(total, Math.round((landedFraction / count) * total));
}

/** Evaluates Phase 2 (1833 ms+): standard soft-launch end card choreography. Pass `out` to avoid allocation. */
export function evaluateEndCard(
  elapsedMs: number,
  options: EndCardEvalOptions = {},
  out: EndCardState = {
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
  },
): EndCardState {
  const T = SOFT_LAUNCH_TIMING;
  const reduced = Boolean(options.reducedMotion);
  const total = Math.max(1, options.milestoneTotal ?? 10);
  const from = Math.max(0, Math.min(total, options.milestoneFrom ?? 0));
  const to = Math.max(0, Math.min(total, options.milestoneTo ?? from));
  const scrimAlpha = reduced
    ? T.scrimMaxAlpha
    : T.scrimMaxAlpha * easeOutCubic(segmentProgress(elapsedMs, 0, T.scrimFadeMs));

  if (reduced) {
    const active = elapsedMs >= T.logoEndMs;
    const hasSec = Boolean(options.hasSecondaryCta);
    out.active = active;
    out.scrimAlpha = scrimAlpha;
    out.coinProgress = active ? 1 : 0;
    out.rewardScale = active ? 1 : 0;
    out.rewardAlpha = active ? 1 : 0;
    out.milestoneIconScale = active ? 1 : 0;
    out.milestoneBarScaleX = active ? 1 : 0;
    out.milestoneFillFraction = to / total;
    out.milestoneShownValue = to;
    out.milestonePulse = 0;
    out.ctaScale = active ? 1 : 0;
    out.ctaInteractive = active;
    out.secondaryCtaScale = active && hasSec ? 1 : 0;
    out.secondaryCtaInteractive = active && hasSec;
    out.fireworksActive = false;
    out.fireworksSpawning = false;
    return out;
  }

  const active = elapsedMs >= T.coinsStartMs;
  const rewardT = segmentProgress(elapsedMs, T.rewardCountPopStartMs, T.rewardCountPopMs);
  const iconT = segmentProgress(elapsedMs, T.milestoneIconStartMs, T.milestoneIconPopMs);
  const barT = segmentProgress(elapsedMs, T.milestoneBarStartMs, T.milestoneBarRevealMs);
  const fillT = easeOutCubic(segmentProgress(elapsedMs, T.milestoneFillStartMs, T.milestoneFillDurationMs));
  const ctaT = segmentProgress(elapsedMs, T.ctaPopStartMs, T.ctaPopMs);
  const secT = options.hasSecondaryCta
    ? segmentProgress(elapsedMs, T.ctaPopStartMs + T.secondaryCtaDelayMs, T.ctaPopMs)
    : 0;
  const inFireworkGap = elapsedMs > T.logoExitAnticipationStartMs && elapsedMs < T.endCardFireworkStartMs;

  out.active = active;
  out.scrimAlpha = scrimAlpha;
  out.coinProgress = segmentProgress(elapsedMs, T.coinsStartMs, T.coinsDurationMs);
  out.rewardScale = popScale(rewardT, 2.2);
  out.rewardAlpha = clamp01(rewardT * 2.5);
  out.milestoneIconScale = popScale(iconT, 2.0);
  out.milestoneBarScaleX = popScale(barT, 1.35);
  out.milestoneFillFraction = (from + (to - from) * fillT) / total;
  out.milestoneShownValue = fillT >= 0.5 ? to : from;
  out.milestonePulse = fillT > 0 && fillT < 1 ? Math.sin(fillT * Math.PI) : 0;
  out.ctaScale = popScale(ctaT, 1.8);
  out.ctaInteractive = ctaT >= 0.65;
  out.secondaryCtaScale = popScale(secT, 1.8);
  out.secondaryCtaInteractive = Boolean(options.hasSecondaryCta) && secT >= 0.65;
  out.fireworksActive = elapsedMs >= T.fireworkStartMs;
  out.fireworksSpawning = out.fireworksActive && !inFireworkGap;
  return out;
}

/** Computes responsive viewport coordinates while guaranteeing phone-safe spacing and >= 44 px hit targets. */
export function computeEndCardLayout(width: number, height: number, insets: EndCardInsets = {}): EndCardLayout {
  const safeTop = Math.max(0, insets.top ?? 0);
  const safeBottom = Math.max(0, insets.bottom ?? 0);
  const usableH = Math.max(320, height - safeTop - safeBottom);
  const cx = width / 2;
  const scale = Math.min(width / 390, usableH / 844);
  const yAt = (ratio: number): number => safeTop + usableH * ratio;

  const titleFontSize = Math.round(Math.max(28, Math.min(54, width * 0.115)));
  const titleLine1Y = yAt(SOFT_LAUNCH_LAYOUT.titleLine1Cy);
  const titleLine2Y = Math.max(titleLine1Y + titleFontSize * 1.24, yAt(SOFT_LAUNCH_LAYOUT.titleLine2Cy));

  const ctaWidth = Math.round(Math.max(188, Math.min(300, width * SOFT_LAUNCH_LAYOUT.ctaWidthRatio)));
  const ctaHeight = Math.round(Math.max(52, Math.min(68, usableH * 0.068)));
  const secondaryCtaWidth = Math.round(Math.max(204, Math.min(310, ctaWidth * 1.06)));
  const secondaryCtaHeight = Math.round(Math.max(48, Math.min(60, ctaHeight * 0.9)));

  const milestoneIconSize = Math.round(Math.max(44, Math.min(68, width * 0.145)));
  const milestoneBarWidth = Math.round(Math.max(170, Math.min(360, width * SOFT_LAUNCH_LAYOUT.milestoneBarWidthRatio)));
  const milestoneBarHeight = Math.round(Math.max(22, Math.min(34, usableH * SOFT_LAUNCH_LAYOUT.milestoneBarHeightRatio)));
  const milestoneIconX = Math.min(width - milestoneIconSize * 0.65, cx + milestoneBarWidth * 0.5 + milestoneIconSize * 0.12);
  const milestoneBarX = milestoneIconX - milestoneIconSize * 0.18 - milestoneBarWidth;

  const ctaY = Math.min(height - safeBottom - ctaHeight * 0.65, yAt(SOFT_LAUNCH_LAYOUT.ctaCy));
  const secondaryCtaY = Math.min(
    height - safeBottom - secondaryCtaHeight * 0.6,
    Math.max(ctaY + ctaHeight * 0.5 + secondaryCtaHeight * 0.5 + 12, yAt(SOFT_LAUNCH_LAYOUT.secondaryCtaCy)),
  );
  const milestoneY = Math.min(ctaY - ctaHeight * 0.5 - milestoneIconSize * 0.65 - 12, yAt(SOFT_LAUNCH_LAYOUT.milestoneCy));
  const coinsY = Math.min(milestoneY - milestoneIconSize * 0.5 - 56 * Math.max(0.75, scale), yAt(SOFT_LAUNCH_LAYOUT.coinsCy));
  const rewardLabelY = coinsY + Math.round(34 * Math.max(0.8, scale));
  const starsY = Math.max(titleLine2Y + titleFontSize * 0.86, Math.min(coinsY - 64 * Math.max(0.75, scale), yAt(SOFT_LAUNCH_LAYOUT.starsCy)));

  return {
    width,
    height,
    cx,
    scale: Math.max(0.65, Math.min(1.6, scale)),
    logoCy: yAt(SOFT_LAUNCH_LAYOUT.logoCy),
    logoMaxWidth: width * SOFT_LAUNCH_LAYOUT.logoMaxWidthRatio,
    logoMaxHeight: usableH * SOFT_LAUNCH_LAYOUT.logoMaxHeightRatio,
    titleLine1Y,
    titleLine2Y,
    titleFontSize,
    starsY,
    coinsY,
    rewardLabelY,
    milestoneY,
    milestoneBarX,
    milestoneBarWidth,
    milestoneBarHeight,
    milestoneIconX,
    milestoneIconSize,
    ctaY,
    ctaWidth,
    ctaHeight,
    secondaryCtaY,
    secondaryCtaWidth,
    secondaryCtaHeight,
  };
}
