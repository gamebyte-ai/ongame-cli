// ongame:soft-launch-end-card - written by the onGame soft-launch-end-card skill (apply.mjs). Change the skill, not this copy.
/** Pure timing, easing, layout and choreography evaluator for the soft-launch standard end card.
 *
 * Measured frame-by-frame from com.pg.slice reference footage (v_332x520b: 146 frames / 4.863 s,
 * v_wro3lhza: 62 frames / 2.070 s at 720x1558). Zero renderer dependencies so Pixi, Three, DOM,
 * Unity ports and unit tests share one source of truth.
 */

export const SOFT_LAUNCH_TIMING = Object.freeze({
  /** Dark scrim fades over paused gameplay from 0 -> scrimMaxAlpha. */
  scrimFadeMs: 233,
  scrimMaxAlpha: 0.86,

  /** Phase 1: game-specific dimensional logo intro (0 -> 1833 ms). */
  logoBackplateStartMs: 0,
  logoBackplateDurationMs: 167,
  logoFirstPassVfxStartMs: 0,
  logoFirstPassVfxDurationMs: 167,
  logoTopWordStartMs: 100,
  logoLetterStaggerMs: 38,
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
  coinsDurationMs: 467,
  coinCount: 8,
  coinStaggerMs: 42,
  coinDropMs: 190,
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
  logoMaxWidthRatio: 0.72,
  logoMaxHeightRatio: 0.24,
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
  firstVfxT: number;
  secondVfxT: number;
  ringProgress: number;
  glintProgress: number;
  rootScale: number;
  rootAlpha: number;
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

export function easeOutBounce(t: number): number {
  const x = clamp01(t);
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) { const u = x - 1.5 / d1; return n1 * u * u + 0.75; }
  if (x < 2.5 / d1) { const u = x - 2.25 / d1; return n1 * u * u + 0.9375; }
  const u = x - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

function popScale(t: number, overshoot: number): number {
  return t > 0 ? Math.max(0, easeOutBack(t, overshoot)) : 0;
}

/** Normalized progress within [startMs, startMs + durationMs]. */
export function segmentProgress(elapsedMs: number, startMs: number, durationMs: number): number {
  if (durationMs <= 0) return elapsedMs >= startMs ? 1 : 0;
  return clamp01((elapsedMs - startMs) / durationMs);
}

/** Evaluates a single character's dimensional letter-by-letter pop-in. Pass `out` to avoid allocation. */
export function evaluateLetterPop(
  elapsedMs: number,
  startMs: number,
  index: number,
  staggerMs: number,
  popMs: number,
  overshoot = 2.1,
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
    out.offsetY = 10;
    out.rotation = -0.14;
    return out;
  }
  const t = segmentProgress(elapsedMs, charStart, popMs);
  const eased = easeOutCubic(t);
  out.visible = true;
  out.scale = Math.max(0, easeOutBack(t, overshoot));
  out.alpha = clamp01(t * 3);
  out.offsetY = (1 - eased) * 10;
  out.rotation = (1 - eased) * 0.14 * (index % 2 === 0 ? -1 : 1);
  return out;
}

/** Evaluates Phase 1 (0 -> 1833 ms): the pre-end-card game-specific logo transition. Pass `out` to avoid allocation. */
export function evaluateLogoIntro(
  elapsedMs: number,
  reducedMotion = false,
  out: LogoIntroState = {
    phase: 'enter',
    active: false,
    backplateScale: 0,
    firstVfxT: 0,
    secondVfxT: 0,
    ringProgress: 0,
    glintProgress: 0,
    rootScale: 0,
    rootAlpha: 0,
  },
): LogoIntroState {
  const T = SOFT_LAUNCH_TIMING;

  if (elapsedMs >= T.logoEndMs) {
    out.phase = 'done';
    out.active = false;
    out.backplateScale = 0;
    out.firstVfxT = 1;
    out.secondVfxT = 1;
    out.ringProgress = 1;
    out.glintProgress = 1;
    out.rootScale = 0;
    out.rootAlpha = 0;
    return out;
  }

  if (reducedMotion) {
    const exitT = segmentProgress(elapsedMs, T.logoExitCollapseStartMs, T.logoExitCollapseMs);
    out.phase = elapsedMs >= T.logoExitAnticipationStartMs ? 'exit' : 'hold';
    out.active = true;
    out.backplateScale = 1;
    out.firstVfxT = 1;
    out.secondVfxT = 1;
    out.ringProgress = 1;
    out.glintProgress = 1;
    out.rootScale = 1;
    out.rootAlpha = 1 - exitT;
    return out;
  }

  const backplateT = segmentProgress(elapsedMs, T.logoBackplateStartMs, T.logoBackplateDurationMs);
  out.backplateScale = backplateT <= 0 ? 0 : 0.25 + 0.75 * easeOutBack(backplateT, 1.5);
  out.firstVfxT = segmentProgress(elapsedMs, T.logoFirstPassVfxStartMs, T.logoFirstPassVfxDurationMs);
  out.secondVfxT = segmentProgress(elapsedMs, T.logoSecondPassVfxStartMs, T.logoSecondPassVfxDurationMs);
  out.ringProgress = easeOutCubic(segmentProgress(elapsedMs, T.logoRingStartMs, T.logoRingDurationMs));
  out.glintProgress = segmentProgress(elapsedMs, T.logoGlintStartMs, T.logoGlintDurationMs);

  let phase: LogoIntroState['phase'] = 'enter';
  let rootScale = 1;
  let rootAlpha = 1;

  if (elapsedMs >= T.logoExitCollapseStartMs) {
    phase = 'exit';
    const ct = segmentProgress(elapsedMs, T.logoExitCollapseStartMs, T.logoExitCollapseMs);
    rootScale = Math.max(0, 1.16 * (1 - easeInBack(ct, 1.1)));
    rootAlpha = clamp01(1 - ct * 1.15);
  } else if (elapsedMs >= T.logoExitAnticipationStartMs) {
    phase = 'exit';
    const at = segmentProgress(elapsedMs, T.logoExitAnticipationStartMs, T.logoExitAnticipationMs);
    rootScale = 1 + 0.16 * easeOutCubic(at);
  } else if (elapsedMs >= T.logoRingStartMs + T.logoRingDurationMs) {
    phase = 'hold';
  }

  out.phase = phase;
  out.active = true;
  out.rootScale = rootScale;
  out.rootAlpha = rootAlpha;
  return out;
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
  const titleLine2Y = Math.max(titleLine1Y + titleFontSize * 1.18, yAt(SOFT_LAUNCH_LAYOUT.titleLine2Cy));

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
  const rewardLabelY = coinsY + Math.round(30 * Math.max(0.8, scale));
  const starsY = Math.max(titleLine2Y + titleFontSize * 0.82, Math.min(coinsY - 62 * Math.max(0.75, scale), yAt(SOFT_LAUNCH_LAYOUT.starsCy)));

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
