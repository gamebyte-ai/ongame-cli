// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** Royal Blue and Gold studio UI kit: colours, copy and the painters every kit screen shares.
 *
 * Game-neutral by design: no logo, mascot, scenery or game icon lives here. A game drops its own logo,
 * backdrop, avatar and icons into the screens' slots (studioScreens.ts) and tab icons (studioNavSkin.ts).
 * Every fade is one shape with one FillGradient (skills/gradients/SKILL.md). Gradients are made once and reused.
 */
import * as PIXI from 'pixi.js';

export const STUDIO_KIT = Object.freeze({
  navy: 0x0b2a78, royal: 0x1a55d6, sky: 0x4a95ff, rim: 0xeaf3ff,
  gold: 0xffcf3f, goldDeep: 0xc9820f, goldShine: 0xfff3b8, goldEdge: 0x8a5208,
  coinGold: 0xffd300,
  green: 0x45cf3d, greenDeep: 0x1f8d24, red: 0xf0524a, redDeep: 0xae2222,
  blue: 0x3b93ff, blueDeep: 0x1650bf, text: 0xffffff, outline: 0x0a2160,
});

export const STUDIO_FONT = '"onGame Curve", "OnGame Play", "Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

let loadedStudioFont: Promise<void> | undefined;

/** Await before measuring Pixi text. Load both faces in parallel and never register a late face. */
export function loadStudioFont(url = 'fonts/ongame-play-v1.ttf', timeoutMs = 1800): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return Promise.resolve();
  return loadedStudioFont ??= Promise.all([
    ['onGame Curve', 'fonts/onGameCurve-Regular.woff2', '100 900'],
    ['OnGame Play', url, '900'],
  ].map(async ([family, path, weight]) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const assetUrl = new URL(path, document.baseURI).href;
      const face = new FontFace(family, `url(${JSON.stringify(assetUrl)})`, { weight });
      const deadline = new Promise<undefined>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      });
      const ready = await Promise.race([face.load(), deadline]);
      if (ready) document.fonts.add(ready);
    } catch {
      // One missing face does not prevent the other face from loading.
    } finally {
      clearTimeout(timer);
    }
  })).then(() => undefined);
}

/** Default words. The win title is "Perfect!" (Can, i_8alwsuur), never "Level Complete!". Localise freely. */
export const STUDIO_COPY = Object.freeze({
  loading: 'Loading...', play: 'PLAY', level: 'LEVEL', win: 'Perfect!', fail: 'Out of Moves',
  continue: 'Continue', claim: 'Claim', quit: 'Quit', retry: 'Retry', watchAdDouble: 'Watch ad: x2', giveUp: 'Give Up', loseLife: 'You will lose a life',
  settings: 'Settings', music: 'Music', sound: 'Sound', vibration: 'Vibration', on: 'ON', off: 'OFF', livesFull: 'Full',
  support: 'Support', privacy: 'Privacy',
  rateUs: 'Rate Us', rateUsPrompt: 'Enjoying the Game?',
});

/** Cube Land's play-on ladder on the Fail card: the 1st, 2nd and 3rd extra-moves offer in one level, in coins.
 *  After the third, offer no more moves (pass no `continueOffer`). */
export const STUDIO_PLAY_ON_PRICES = Object.freeze([900, 1900, 2900] as const);

/** Full-screen dims measured from Cube Land: popups (Settings and most others) and the win/fail cards. */
export const STUDIO_SCRIM = Object.freeze({
  popup: { color: 0x112648, alpha: 0.98 },
  result: { color: 0x0d1e37, alpha: 0.96 },
});

/** Starter themes shipped in studio-ui-kit: Royal Blue & Gold (default, m_rys3xgrp) and Bead Bay (sunlit coastal, m_0id2xpk1). */
export type StudioThemeId = 'royal-blue-gold' | 'bead-bay';

export interface StudioPalette {
  readonly navy: number;
  readonly royal: number;
  readonly sky: number;
  readonly rim: number;
  readonly gold: number;
  readonly goldDeep: number;
  readonly goldShine: number;
  readonly goldEdge: number;
  readonly coinGold: number;
  readonly green: number;
  readonly greenDeep: number;
  readonly red: number;
  readonly redDeep: number;
  readonly blue: number;
  readonly blueDeep: number;
  readonly text: number;
  readonly outline: number;
}

export interface StudioScrimSpec {
  readonly popup: { readonly color: number; readonly alpha: number };
  readonly result: { readonly color: number; readonly alpha: number };
}

/** Sunlit coastal Bead Bay starter palette extracted from gamebyte-ai/src-bead-bay-963211c0f2
 *  (src/meta/sky.ts, src/meta/navbar.ts, src/shell/tokens.ts, docs/ART_DIRECTION.md). */
export const BEAD_BAY_KIT = Object.freeze({
  navy: 0x186890, royal: 0x3d91c8, sky: 0x83d9fa, rim: 0xfff9e9,
  gold: 0xf7c948, goldDeep: 0xd69828, goldShine: 0xfff4dc, goldEdge: 0x693315,
  coinGold: 0xffd300,
  green: 0x66d44a, greenDeep: 0x1e9418, red: 0xf07a6a, redDeep: 0xc94f40,
  blue: 0x4eb0dd, blueDeep: 0x2f7fd8, text: 0xffffff, outline: 0x693315,
  // Bead Bay coastal surface & sky accents
  skyMid: 0xcce6df, skyHorizon: 0xf5e6c2, skyBottom: 0xa6e3fc, skyGlow: 0xffeab6,
  surface: 0xfff9e9, surfaceDeep: 0xf3ddb0, driftwood: 0xefcfa4, driftwoodDeep: 0xd9b98c,
  turquoise: 0x4cc3c9, awningTeal: 0x3aa6a6, ink: 0x693315,
  navSelectedTop: 0x73cfed, navSelectedDeep: 0x54b0de, navCaptionOutline: 0x186890,
});

export const BEAD_BAY_SCRIM: StudioScrimSpec = Object.freeze({
  popup: { color: 0x0d2b40, alpha: 0.94 },
  result: { color: 0x0a2235, alpha: 0.92 },
});

export const BEAD_BAY_FONT = '"onGame Curve", "OnGame Play", "Fredoka", "Baloo 2", "Arial Rounded MT Bold", system-ui, sans-serif';

export interface StudioThemeNavSpec {
  readonly selected: number;
  readonly selectedDeep?: number;
  readonly rimWidth: number;
  readonly bottomLip?: { readonly color: number; readonly alpha: number };
  readonly captionOutline: number;
}

export interface StudioThemePopupSpec {
  readonly header: number;
  readonly headerAlpha: number;
  readonly rim: number;
  readonly headerDivider: number;
  readonly rowDivider: number;
  readonly rowDividerAlpha: number;
  readonly iconAccent: number;
  readonly footerText: number;
  readonly closeSubtleFill: number;
  readonly closeSubtleFillAlpha: number;
  readonly closeSubtleStroke: number;
  readonly closeSubtleStrokeAlpha: number;
  readonly closeSubtleCross: number;
  readonly closeSubtleCrossAlpha: number;
}

export interface StudioThemeBackdropSpec {
  readonly type: 'linear' | 'radial';
  readonly centerY?: number;
  readonly outerRadius?: number;
  readonly stops: readonly { readonly offset: number; readonly color: number }[];
  readonly glow?: {
    readonly centerY: number;
    readonly radiusX: number;
    readonly radiusY: number;
    readonly outerRadius: number;
    readonly stops: readonly { readonly offset: number; readonly color: string }[];
  };
}

export interface StudioThemeSpec {
  readonly id: StudioThemeId;
  readonly label: string;
  readonly palette: StudioPalette;
  readonly fontFamily: string;
  readonly scrim: StudioScrimSpec;
  readonly backdrop: StudioThemeBackdropSpec;
  readonly frameStops: readonly number[];
  readonly panelStops: readonly number[];
  readonly barStops: readonly number[];
  readonly panelInnerStrokeAlpha: number;
  readonly ribbonGloss: boolean;
  readonly frameBorder: number;
  readonly ribbonBorder: number;
  readonly closeFill: number;
  readonly popup: StudioThemePopupSpec;
  readonly nav: StudioThemeNavSpec;
  readonly defaultShoutPalette: 'golden-mango' | 'coastal-sky';
}

export const STUDIO_THEMES: Readonly<Record<StudioThemeId, StudioThemeSpec>> = Object.freeze({
  'royal-blue-gold': Object.freeze({
    id: 'royal-blue-gold',
    label: 'Royal Blue & Gold',
    palette: STUDIO_KIT,
    fontFamily: STUDIO_FONT,
    scrim: STUDIO_SCRIM,
    backdrop: Object.freeze({
      type: 'radial' as const,
      centerY: 0.38,
      outerRadius: 0.75,
      stops: [
        { offset: 0, color: STUDIO_KIT.sky },
        { offset: 0.55, color: STUDIO_KIT.royal },
        { offset: 1, color: STUDIO_KIT.navy },
      ],
    }),
    frameStops: [STUDIO_KIT.goldShine, STUDIO_KIT.gold, STUDIO_KIT.goldDeep],
    panelStops: [STUDIO_KIT.royal, STUDIO_KIT.navy],
    barStops: [STUDIO_KIT.sky, STUDIO_KIT.royal],
    panelInnerStrokeAlpha: 0.6,
    ribbonGloss: false,
    frameBorder: STUDIO_KIT.goldEdge,
    ribbonBorder: STUDIO_KIT.gold,
    closeFill: 0xd8285a,
    popup: Object.freeze({
      header: STUDIO_KIT.navy,
      headerAlpha: 0.75,
      rim: STUDIO_KIT.gold,
      headerDivider: STUDIO_KIT.gold,
      rowDivider: STUDIO_KIT.rim,
      rowDividerAlpha: 0.25,
      iconAccent: STUDIO_KIT.rim,
      footerText: STUDIO_KIT.rim,
      closeSubtleFill: STUDIO_KIT.navy,
      closeSubtleFillAlpha: 0.28,
      closeSubtleStroke: STUDIO_KIT.rim,
      closeSubtleStrokeAlpha: 0.32,
      closeSubtleCross: STUDIO_KIT.rim,
      closeSubtleCrossAlpha: 0.72,
    }),
    nav: Object.freeze({
      selected: STUDIO_KIT.sky,
      rimWidth: 3,
      captionOutline: STUDIO_KIT.outline,
    }),
    defaultShoutPalette: 'golden-mango',
  }),
  'bead-bay': Object.freeze({
    id: 'bead-bay',
    label: 'Bead Bay',
    palette: BEAD_BAY_KIT,
    fontFamily: BEAD_BAY_FONT,
    scrim: BEAD_BAY_SCRIM,
    backdrop: Object.freeze({
      type: 'linear' as const,
      stops: [
        { offset: 0, color: BEAD_BAY_KIT.sky },
        { offset: 0.3, color: BEAD_BAY_KIT.skyMid },
        { offset: 0.52, color: BEAD_BAY_KIT.skyHorizon },
        { offset: 0.78, color: 0xc8e8e8 },
        { offset: 1, color: BEAD_BAY_KIT.skyBottom },
      ],
      glow: Object.freeze({
        centerY: 0.48,
        radiusX: 0.58,
        radiusY: 0.44,
        outerRadius: 0.65,
        stops: [
          { offset: 0, color: 'rgba(255, 247, 222, 0.78)' },
          { offset: 0.42, color: 'rgba(255, 234, 182, 0.48)' },
          { offset: 1, color: 'rgba(255, 234, 182, 0)' },
        ],
      }),
    }),
    frameStops: [BEAD_BAY_KIT.goldShine, BEAD_BAY_KIT.driftwood, BEAD_BAY_KIT.driftwoodDeep],
    panelStops: [BEAD_BAY_KIT.surface, BEAD_BAY_KIT.surfaceDeep],
    barStops: [BEAD_BAY_KIT.blue, BEAD_BAY_KIT.royal],
    panelInnerStrokeAlpha: 0.35,
    ribbonGloss: true,
    frameBorder: BEAD_BAY_KIT.goldEdge,
    ribbonBorder: BEAD_BAY_KIT.rim,
    closeFill: BEAD_BAY_KIT.red,
    popup: Object.freeze({
      header: BEAD_BAY_KIT.royal,
      headerAlpha: 0.96,
      rim: BEAD_BAY_KIT.driftwoodDeep,
      headerDivider: BEAD_BAY_KIT.driftwood,
      rowDivider: BEAD_BAY_KIT.driftwoodDeep,
      rowDividerAlpha: 0.55,
      iconAccent: BEAD_BAY_KIT.turquoise,
      footerText: BEAD_BAY_KIT.ink,
      closeSubtleFill: BEAD_BAY_KIT.navy,
      closeSubtleFillAlpha: 0.26,
      closeSubtleStroke: BEAD_BAY_KIT.rim,
      closeSubtleStrokeAlpha: 0.34,
      closeSubtleCross: BEAD_BAY_KIT.rim,
      closeSubtleCrossAlpha: 0.75,
    }),
    nav: Object.freeze({
      selected: BEAD_BAY_KIT.navSelectedTop,
      selectedDeep: BEAD_BAY_KIT.navSelectedDeep,
      rimWidth: 3.5,
      bottomLip: Object.freeze({ color: BEAD_BAY_KIT.driftwood, alpha: 0.7 }),
      captionOutline: BEAD_BAY_KIT.navCaptionOutline,
    }),
    defaultShoutPalette: 'coastal-sky',
  }),
});

let activeThemeId: StudioThemeId = 'royal-blue-gold';

/** Switches the active starter theme for subsequent studio-ui-kit screens, popups, nav skin, and painters. */
export function setStudioTheme(theme: StudioThemeId): StudioThemeSpec {
  activeThemeId = theme;
  return STUDIO_THEMES[activeThemeId];
}

/** Returns the active starter theme id ('royal-blue-gold' by default). */
export function getStudioThemeId(): StudioThemeId {
  return activeThemeId;
}

/** Returns the active starter theme specification. */
export function getStudioTheme(): StudioThemeSpec {
  return STUDIO_THEMES[activeThemeId];
}

/** Resolves an explicit theme id or falls back to the active starter theme. */
export function resolveStudioTheme(theme?: StudioThemeId): StudioThemeSpec {
  return STUDIO_THEMES[theme ?? activeThemeId];
}

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeOutQuad = (t: number): number => 1 - (1 - t) * (1 - t);

export type StudioButtonKind = 'green' | 'red' | 'blue' | 'gold';
function buttonColours(p: StudioPalette): Record<StudioButtonKind, readonly [number, number]> {
  return {
    green: [p.green, p.greenDeep], red: [p.red, p.redDeep],
    blue: [p.blue, p.blueDeep], gold: [p.gold, p.goldDeep],
  };
}

const vertical = (stops: readonly number[]): PIXI.FillGradient => new PIXI.FillGradient({
  type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
  colorStops: stops.map((color, i) => ({ offset: i / (stops.length - 1), color })),
});

export interface StudioGradientSet {
  readonly backdrop: PIXI.FillGradient;
  readonly backdropGlow?: PIXI.FillGradient;
  readonly frame: PIXI.FillGradient;
  readonly panel: PIXI.FillGradient;
  readonly bar: PIXI.FillGradient;
  readonly navActive?: PIXI.FillGradient;
  readonly green: PIXI.FillGradient;
  readonly red: PIXI.FillGradient;
  readonly blue: PIXI.FillGradient;
  readonly gold: PIXI.FillGradient;
}
const sharedGradients: Partial<Record<StudioThemeId, StudioGradientSet>> = {};
/** The kit's gradients for `theme` (defaults to the active theme), made on first use and shared by every screen. */
export function studioGradients(theme?: StudioThemeId): StudioGradientSet {
  const spec = resolveStudioTheme(theme);
  let set = sharedGradients[spec.id];
  if (!set) {
    const p = spec.palette;
    const buttons = Object.fromEntries(
      Object.entries(buttonColours(p)).map(([k, [top, deep]]) => [k, vertical([top, deep])]),
    ) as Record<StudioButtonKind, PIXI.FillGradient>;
    const bd = spec.backdrop;
    const backdrop = bd.type === 'linear'
      ? new PIXI.FillGradient({
        type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
        colorStops: bd.stops.map((s) => ({ offset: s.offset, color: s.color })),
      })
      : new PIXI.FillGradient({
        type: 'radial',
        center: { x: 0.5, y: bd.centerY ?? 0.38 }, innerRadius: 0,
        outerCenter: { x: 0.5, y: bd.centerY ?? 0.38 }, outerRadius: bd.outerRadius ?? 0.75,
        colorStops: bd.stops.map((s) => ({ offset: s.offset, color: s.color })),
      });
    const backdropGlow = bd.glow
      ? new PIXI.FillGradient({
        type: 'radial',
        center: { x: 0.5, y: bd.glow.centerY }, innerRadius: 0,
        outerCenter: { x: 0.5, y: bd.glow.centerY }, outerRadius: bd.glow.outerRadius,
        colorStops: bd.glow.stops.map((s) => ({ offset: s.offset, color: s.color })),
      })
      : undefined;
    const navActive = spec.nav.selectedDeep !== undefined
      ? vertical([spec.nav.selected, spec.nav.selectedDeep])
      : undefined;
    set = {
      backdrop,
      backdropGlow,
      frame: vertical(spec.frameStops),
      panel: vertical(spec.panelStops),
      bar: vertical(spec.barStops),
      navActive,
      ...buttons,
    };
    sharedGradients[spec.id] = set;
  }
  return set;
}

/** The kit's full-screen themed backdrop (Royal Blue radial or Bead Bay sunlit coastal sky), behind a game's own backdrop art or on its own. */
export function paintStudioBackdrop(g: PIXI.Graphics, width: number, height: number, theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  g.clear().rect(0, 0, width, height).fill(gr.backdrop);
  const glow = spec.backdrop.glow;
  if (glow && gr.backdropGlow) {
    g.ellipse(width * 0.5, height * glow.centerY, width * glow.radiusX, height * glow.radiusY).fill(gr.backdropGlow);
  }
  return g;
}

/** A themed framed panel: gold-framed royal panel or driftwood-framed Bead Bay cream panel. (x, y) is the top-left corner. */
export function paintStudioPanel(g: PIXI.Graphics, x: number, y: number, w: number, h: number, radius = 22, theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  return g.clear()
    .roundRect(x, y, w, h, radius).fill(gr.frame).stroke({ width: 3, color: spec.frameBorder })
    .roundRect(x + 9, y + 9, w - 18, h - 18, radius - 7).fill(gr.panel).stroke({ width: 2, color: spec.frameBorder, alpha: spec.panelInnerStrokeAlpha });
}

interface RibbonStyle {
  readonly band: PIXI.FillGradient;
  readonly tail: number;
  readonly tailStroke: number;
  readonly tailStrokeWidth: number;
  readonly bandStroke: number;
  readonly bandStrokeWidth: number;
  readonly tailWidthFactor: number;
  readonly dropFactor: number;
  readonly notchFactor: number;
  readonly overlap: number;
  readonly radiusFactor: number;
  readonly gloss: boolean;
}

function drawRibbon(g: PIXI.Graphics, cx: number, cy: number, w: number, h: number, s: RibbonStyle): PIXI.Graphics {
  const x0 = cx - w / 2, x1 = cx + w / 2, top = cy - h / 2;
  const tailW = h * s.tailWidthFactor, drop = h * s.dropFactor;
  g.clear();
  for (const side of [-1, 1]) {
    const edge = side < 0 ? x0 : x1;
    const tip = edge + side * tailW;
    g.poly([
      edge - side * s.overlap, top + drop, tip, top + drop, tip - side * h * s.notchFactor, top + drop + h / 2,
      tip, top + drop + h, edge - side * s.overlap, top + drop + h,
    ]).fill(s.tail).stroke({ width: s.tailStrokeWidth, color: s.tailStroke });
  }
  g.roundRect(x0, top, w, h, h * s.radiusFactor).fill(s.band).stroke({ width: s.bandStrokeWidth, color: s.bandStroke });
  if (s.gloss) {
    g.roundRect(x0 + 8, top + 4, Math.max(8, w - 16), h * 0.3, h * 0.14).fill({ color: 0xffffff, alpha: 0.24 });
  }
  return g;
}

/** A title ribbon centred on (cx, cy): a band with folded tails behind it. */
export function paintStudioRibbon(g: PIXI.Graphics, cx: number, cy: number, w: number, h: number, kind: 'royal' | 'red' = 'royal', theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  const p = spec.palette;
  return drawRibbon(g, cx, cy, w, h, {
    band: kind === 'red' ? gr.red : gr.bar,
    tail: kind === 'red' ? p.redDeep : p.navy,
    tailStroke: spec.frameBorder,
    tailStrokeWidth: 3,
    bandStroke: spec.ribbonBorder,
    bandStrokeWidth: 4,
    tailWidthFactor: 0.6,
    dropFactor: 0.28,
    notchFactor: 0.3,
    overlap: 10,
    radiusFactor: 0.22,
    gloss: spec.ribbonGloss,
  });
}

export type StudioBundleThemeKey = 'royal-amber' | 'magenta-gold' | 'cyan-cobalt' | 'purple-lavender' | 'coastal-sand';

export interface StudioBundleTheme {
  readonly frame: number;
  readonly frameEdge: number;
  readonly topLight: number;
  readonly topDeep: number;
  readonly bottomTop: number;
  readonly bottomDeep: number;
  readonly ribbonTop: number;
  readonly ribbonDeep: number;
  readonly ribbonTail: number;
  readonly ribbonStroke: number;
  readonly pillFill: number;
  readonly pillEdge: number;
  /** Hex colour for radial showcase rays, e.g. `0xfff4b2`. */
  readonly rayColor: number;
  /** Optional override for the hero coin readout fill (defaults to STUDIO_KIT.text #ffffff). */
  readonly coinText?: number;
}

export type StudioBundleThemeInput = StudioBundleThemeKey | StudioBundleTheme;

/** Four distinct Shop bundle card themes measured from Cube Land's BundleBgTop/Bottom and Ribon
 *  textures (see skills/game-design/shop-bundles.md): pair each stacked bundle with its own tier
 *  theme, or pass a custom StudioBundleTheme to match docs/ART_DIRECTION.md without editing kit files. */
export const STUDIO_BUNDLE_THEMES: Readonly<Record<StudioBundleThemeKey, StudioBundleTheme>> = Object.freeze({
  'royal-amber': Object.freeze({
    frame: 0x2b72fb, frameEdge: 0x214af3,
    topLight: 0xfdfcca, topDeep: 0xf1e583,
    bottomTop: 0xfbda81, bottomDeep: 0xd69c2d,
    ribbonTop: 0x3794fd, ribbonDeep: 0x287df5, ribbonTail: 0x1b4fb8, ribbonStroke: 0xfdfcca,
    pillFill: 0x1b45a8, pillEdge: 0x7cb6ff,
    rayColor: 0xfff4b2,
  }),
  'magenta-gold': Object.freeze({
    frame: 0xd22aeb, frameEdge: 0x8d13a8,
    topLight: 0xf6d525, topDeep: 0xdbb012,
    bottomTop: 0xffbe05, bottomDeep: 0xd88906,
    ribbonTop: 0xc13bfe, ribbonDeep: 0x9e20f7, ribbonTail: 0x6b10ad, ribbonStroke: 0xf6d525,
    pillFill: 0x6b10ad, pillEdge: 0xf6d525,
    rayColor: 0xfff8c4,
  }),
  'cyan-cobalt': Object.freeze({
    frame: 0x0962c5, frameEdge: 0x063b82,
    topLight: 0x08ccfb, topDeep: 0x0494f6,
    bottomTop: 0x0966e9, bottomDeep: 0x0650e4,
    ribbonTop: 0x3794fd, ribbonDeep: 0x287df5, ribbonTail: 0x063b82, ribbonStroke: 0x29d7ff,
    pillFill: 0x053580, pillEdge: 0x29d7ff,
    rayColor: 0xc8f8ff,
    coinText: STUDIO_KIT.coinGold,
  }),
  'purple-lavender': Object.freeze({
    frame: 0x982bfb, frameEdge: 0x5b12a8,
    topLight: 0xe7cafd, topDeep: 0xb783f1,
    bottomTop: 0xbb81fb, bottomDeep: 0x712ad6,
    ribbonTop: 0xc13bfe, ribbonDeep: 0x9e20f7, ribbonTail: 0x5b12a8, ribbonStroke: 0xe7cafd,
    pillFill: 0x4a148c, pillEdge: 0xe7cafd,
    rayColor: 0xf4e0ff,
  }),
  'coastal-sand': Object.freeze({
    frame: BEAD_BAY_KIT.turquoise, frameEdge: BEAD_BAY_KIT.navy,
    topLight: BEAD_BAY_KIT.surface, topDeep: BEAD_BAY_KIT.surfaceDeep,
    bottomTop: BEAD_BAY_KIT.driftwood, bottomDeep: BEAD_BAY_KIT.driftwoodDeep,
    ribbonTop: BEAD_BAY_KIT.blue, ribbonDeep: BEAD_BAY_KIT.royal, ribbonTail: BEAD_BAY_KIT.navy, ribbonStroke: BEAD_BAY_KIT.rim,
    pillFill: BEAD_BAY_KIT.awningTeal, pillEdge: BEAD_BAY_KIT.rim,
    rayColor: BEAD_BAY_KIT.skyGlow,
    coinText: BEAD_BAY_KIT.ink,
  }),
});

export function resolveBundleTheme(theme: StudioBundleThemeInput): StudioBundleTheme {
  return typeof theme === 'string' ? STUDIO_BUNDLE_THEMES[theme] : theme;
}

interface StudioBundleGradientSet {
  readonly top: PIXI.FillGradient;
  readonly bottom: PIXI.FillGradient;
  readonly ribbon: PIXI.FillGradient;
  readonly ray: PIXI.FillGradient;
}
const bundleGradientCache = new WeakMap<StudioBundleTheme, StudioBundleGradientSet>();

/** Cached single-shape FillGradients (vertical zones, ribbon, radial showcase rays) per bundle theme. */
export function studioBundleGradients(theme: StudioBundleThemeInput): StudioBundleGradientSet {
  const t = resolveBundleTheme(theme);
  let set = bundleGradientCache.get(t);
  if (!set) {
    const rgb = `${(t.rayColor >> 16) & 0xff}, ${(t.rayColor >> 8) & 0xff}, ${t.rayColor & 0xff}`;
    set = {
      top: vertical([t.topLight, t.topDeep]),
      bottom: vertical([t.bottomTop, t.bottomDeep]),
      ribbon: vertical([t.ribbonTop, t.ribbonDeep]),
      ray: new PIXI.FillGradient({
        type: 'radial',
        center: { x: 0.5, y: 0.5 },
        innerRadius: 0,
        outerCenter: { x: 0.5, y: 0.5 },
        outerRadius: 0.5,
        colorStops: [
          { offset: 0, color: `rgba(${rgb}, 0.42)` },
          { offset: 0.55, color: `rgba(${rgb}, 0.16)` },
          { offset: 1, color: `rgba(${rgb}, 0)` },
        ],
      }),
    };
    bundleGradientCache.set(t, set);
  }
  return set;
}

export interface StudioBundleCardMetrics {
  readonly inset: number;
  readonly innerW: number;
  readonly innerH: number;
  readonly innerR: number;
  readonly splitY: number;
}

/** Shared inner geometry for the two-zone Shop bundle card and its masked ray stage. */
export function bundleCardMetrics(w: number, h: number, splitRatio = 0.56, radius = 22): StudioBundleCardMetrics {
  const inset = 8;
  const innerW = Math.max(16, w - inset * 2);
  const innerH = Math.max(24, h - inset * 2);
  const innerR = Math.max(8, radius - inset);
  const splitY = inset + Math.round(innerH * Math.min(0.75, Math.max(0.35, splitRatio)));
  return { inset, innerW, innerH, innerR, splitY };
}

/** Two-zone Shop bundle container: thick saturated outer frame, luminous upper showcase (ContentBg),
 *  deeper or warmer lower deck (BottomPayArea), and a crisp specular divider line between zones. */
export function paintStudioBundleCard(
  g: PIXI.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: StudioBundleThemeInput,
  radius = 22,
  splitRatio = 0.56,
): PIXI.Graphics {
  const t = resolveBundleTheme(theme);
  const gr = studioBundleGradients(t);
  const { inset, innerW, innerH, innerR, splitY } = bundleCardMetrics(w, h, splitRatio, radius);
  const innerX = x + inset;
  const innerY = y + inset;
  const deckY = y + splitY;
  const bottomY = innerY + innerH;
  const br = Math.min(innerR, Math.max(0, bottomY - deckY));

  return g.clear()
    .roundRect(x, y, w, h, radius).fill(t.frame).stroke({ width: 3.5, color: t.frameEdge })
    .roundRect(innerX, innerY, innerW, innerH, innerR).fill(gr.top)
    .moveTo(innerX, deckY)
    .lineTo(innerX + innerW, deckY)
    .lineTo(innerX + innerW, bottomY - br)
    .quadraticCurveTo(innerX + innerW, bottomY, innerX + innerW - br, bottomY)
    .lineTo(innerX + br, bottomY)
    .quadraticCurveTo(innerX, bottomY, innerX, bottomY - br)
    .closePath()
    .fill(gr.bottom)
    .moveTo(innerX + 2, deckY).lineTo(innerX + innerW - 2, deckY).stroke({ width: 1.5, color: 0xffffff, alpha: 0.22 })
    .roundRect(innerX, innerY, innerW, innerH, innerR).stroke({ width: 2, color: t.frameEdge, alpha: 0.55 });
}

/** Overlapping top banner ribbon for a Shop bundle card, styled in the bundle's tier theme. */
export function paintStudioBundleRibbon(
  g: PIXI.Graphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  theme: StudioBundleThemeInput,
): PIXI.Graphics {
  const t = resolveBundleTheme(theme);
  const gr = studioBundleGradients(t);
  return drawRibbon(g, cx, cy, w, h, {
    band: gr.ribbon,
    tail: t.ribbonTail,
    tailStroke: t.frameEdge,
    tailStrokeWidth: 2.5,
    bandStroke: t.ribbonStroke,
    bandStrokeWidth: 3.5,
    tailWidthFactor: 0.52,
    dropFactor: 0.24,
    notchFactor: 0.26,
    overlap: 8,
    radiusFactor: 0.24,
    gloss: true,
  });
}

/** A popup card: one piece with a framed rim and a distinct header band across its top (Cube Land's Popup_ card:
 *  one piece, no second card inside). (x, y) is the top-left corner; `headerH` is the band's height. */
export function paintStudioPopupFrame(g: PIXI.Graphics, x: number, y: number, w: number, h: number, headerH: number, theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  const r = Math.max(12, w * 0.05);
  return g.clear()
    .roundRect(x, y, w, h, r).fill(gr.panel)
    .moveTo(x, y + headerH).lineTo(x, y + r).quadraticCurveTo(x, y, x + r, y)
    .lineTo(x + w - r, y).quadraticCurveTo(x + w, y, x + w, y + r).lineTo(x + w, y + headerH).closePath()
    .fill({ color: spec.popup.header, alpha: spec.popup.headerAlpha })
    .moveTo(x + 4, y + headerH).lineTo(x + w - 4, y + headerH).stroke({ width: 2, color: spec.popup.headerDivider, alpha: 0.65 })
    .roundRect(x, y, w, h, r).stroke({ width: 4, color: spec.popup.rim });
}

export type StudioCloseStyle = 'standard' | 'subtle';

/** Round close button of radius `r` on (0, 0) with a >= 44 px hit circle.
 *  `'standard'` draws the overhanging raspberry/coral disc; `'subtle'` draws a quiet translucent top-right ×
 *  for conversion popups (Rate Us, rewarded offers, refills) so the primary CTA remains the sole focal action. */
export function studioCloseButton(
  r: number,
  onPress: () => void,
  theme?: StudioThemeId,
  style: StudioCloseStyle = 'standard',
): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const a = r * 0.36;
  const g = new PIXI.Graphics().circle(0, 0, r);
  if (style === 'subtle') {
    const p = spec.popup;
    g.fill({ color: p.closeSubtleFill, alpha: p.closeSubtleFillAlpha })
      .stroke({ width: 1.5, color: p.closeSubtleStroke, alpha: p.closeSubtleStrokeAlpha })
      .moveTo(-a, -a).lineTo(a, a).moveTo(a, -a).lineTo(-a, a)
      .stroke({ width: Math.max(2.2, r * 0.16), color: p.closeSubtleCross, alpha: p.closeSubtleCrossAlpha, cap: 'round' });
  } else {
    g.fill(spec.closeFill)
      .stroke({ width: Math.max(2, r * 0.16), color: spec.palette.outline })
      .moveTo(-a, -a).lineTo(a, a).moveTo(a, -a).lineTo(-a, a)
      .stroke({ width: Math.max(3, r * 0.24), color: 0xfff3d6, cap: 'round' });
  }
  g.label = style === 'subtle' ? 'close-subtle' : 'close';
  g.eventMode = 'static';
  g.cursor = 'pointer';
  g.hitArea = new PIXI.Circle(0, 0, Math.max(22, r + (style === 'subtle' ? 6 : 4)));
  g.on('pointertap', onPress);
  return g;
}

/** Convenience wrapper for `studioCloseButton(..., 'subtle')` used on conversion popups. */
export function studioSubtleCloseButton(r: number, onPress: () => void, theme?: StudioThemeId): PIXI.Graphics {
  return studioCloseButton(r, onPress, theme, 'subtle');
}

/** Crisp 5-point gold star icon centred on (0, 0) for rating and reward popups when forged star art is omitted. */
export function drawStudioStarIcon(radius = 22, theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  const r = Math.max(8, radius);
  const g = new PIXI.Graphics();
  g.label = 'studio-star-icon';
  g.star(0, 0, 5, r, r * 0.46)
    .fill(gr.gold)
    .stroke({ width: Math.max(2, r * 0.13), color: spec.palette.outline, join: 'round' });
  return g;
}

/** Creates a centred 5-point star node of `size` CSS px: fits `texture` when given, else draws the gold fallback. */
export function studioStarNode(size: number, texture?: PIXI.Texture, theme?: StudioThemeId): PIXI.Container {
  if (texture) {
    const sp = new PIXI.Sprite(texture);
    sp.anchor.set(0.5);
    fit(sp, size, size);
    return sp;
  }
  return drawStudioStarIcon(size * 0.5, theme);
}

/** Strictly circular front-facing gold coin icon (never a stretched ellipse, never a flat `$` sign).
 *  Use as a crisp fallback when a game's forged circular coin texture is not provided yet. */
export function drawStudioCoinIcon(radius = 18, theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  const r = Math.max(8, radius);
  const g = new PIXI.Graphics();
  g.label = 'studio-coin-icon';
  g.circle(0, 0, r).fill(gr.gold).stroke({ width: Math.max(2, r * 0.14), color: spec.palette.outline });
  g.circle(0, 0, r * 0.72).stroke({ width: Math.max(1.5, r * 0.1), color: spec.palette.goldDeep });
  g.star(0, 0, 4, r * 0.44, r * 0.18).fill(spec.palette.goldShine);
  return g;
}

/** Crisp symmetrical heart icon centred on (0, 0) so a lives count text sits dead-centre inside it. */
export function drawStudioHeartIcon(size = 38, theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  const s = size * 0.5;
  const g = new PIXI.Graphics();
  g.label = 'studio-heart-icon';
  g.moveTo(0, s * 0.86)
    .bezierCurveTo(-s * 1.12, s * 0.2, -s * 1.06, -s * 0.78, -s * 0.44, -s * 0.78)
    .bezierCurveTo(-s * 0.14, -s * 0.78, 0, -s * 0.5, 0, -s * 0.34)
    .bezierCurveTo(0, -s * 0.5, s * 0.14, -s * 0.78, s * 0.44, -s * 0.78)
    .bezierCurveTo(s * 1.06, -s * 0.78, s * 1.12, s * 0.2, 0, s * 0.86)
    .closePath()
    .fill(gr.red)
    .stroke({ width: Math.max(2.5, size * 0.08), color: spec.palette.outline, join: 'round' });
  return g;
}

/** Mosaic Pop style broken-heart emblem centred on (0, 0) for Lose and Quit screens. */
export function drawStudioBrokenHeartIcon(size = 92, theme?: StudioThemeId): PIXI.Graphics {
  const spec = resolveStudioTheme(theme);
  const gr = studioGradients(spec.id);
  const s = size * 0.5;
  const gap = s * 0.09;
  const strokeW = Math.max(3, size * 0.055);
  const g = new PIXI.Graphics();
  g.label = 'broken-heart-icon';
  // Left cracked half
  g.moveTo(-gap, s * 0.84)
    .bezierCurveTo(-s * 1.12, s * 0.18, -s * 1.08, -s * 0.8, -s * 0.46, -s * 0.8)
    .bezierCurveTo(-s * 0.18, -s * 0.8, -gap, -s * 0.52, -gap, -s * 0.36)
    .lineTo(-gap - s * 0.14, -s * 0.06)
    .lineTo(-gap + s * 0.04, s * 0.18)
    .lineTo(-gap - s * 0.12, s * 0.46)
    .closePath()
    .fill(gr.red)
    .stroke({ width: strokeW, color: spec.palette.outline, join: 'round' });
  // Right cracked half
  g.moveTo(gap, s * 0.84)
    .lineTo(gap - s * 0.02, s * 0.44)
    .lineTo(gap + s * 0.14, s * 0.16)
    .lineTo(gap - s * 0.04, -s * 0.08)
    .lineTo(gap, -s * 0.36)
    .bezierCurveTo(gap, -s * 0.52, s * 0.18, -s * 0.8, s * 0.46, -s * 0.8)
    .bezierCurveTo(s * 1.08, -s * 0.8, s * 1.12, s * 0.18, gap, s * 0.84)
    .closePath()
    .fill(gr.red)
    .stroke({ width: strokeW, color: spec.palette.outline, join: 'round' });
  return g;
}

/** Creates a centred coin node of `diameter` CSS px: fits `texture` when given, else draws the circular fallback. */
export function studioCoinNode(diameter: number, texture?: PIXI.Texture, theme?: StudioThemeId): PIXI.Container {
  if (texture) {
    const sp = new PIXI.Sprite(texture);
    sp.anchor.set(0.5);
    fit(sp, diameter, diameter);
    return sp;
  }
  return drawStudioCoinIcon(diameter * 0.5, theme);
}

/** Scales `art` to fit a box `w` x `h` around its centre. */
export function fit(art: PIXI.Container, w: number, h: number): void {
  art.scale.set(1);
  const b = art.getLocalBounds();
  art.scale.set(Math.min(w / Math.max(1, b.width), h / Math.max(1, b.height)));
}

/** Scales `text` down to fit within `maxW` CSS pixels without enlarging past 1x. */
export function fitText(text: PIXI.Container, maxW: number): void {
  text.scale.set(1);
  text.scale.set(Math.min(1, maxW / Math.max(1, text.width)));
}

/** Big outlined kit text with a dark stroke and drop shadow; `size` is the font size in px. */
export function studioText(text: string, size: number, fill?: number, theme?: StudioThemeId): PIXI.Text {
  const spec = resolveStudioTheme(theme);
  const t = new PIXI.Text({ text, style: {
    fontFamily: spec.fontFamily, fontSize: size, fontWeight: '900', fill: fill ?? spec.palette.text, align: 'center',
    stroke: { color: spec.palette.outline, width: Math.max(2, size * 0.14), join: 'round' },
    dropShadow: { color: spec.palette.outline, alpha: 0.5, distance: Math.max(1, size * 0.06), angle: Math.PI / 2, blur: 0 },
  } });
  t.anchor.set(0.5);
  return t;
}

/** Press tint and disabled tint, measured from Cube Land's buttons (no press scale). */
const PRESS_SHADE = 0.784, PRESS_SECONDS = 0.1;
/** Idle breathe on a main button (CTA). The curve is code-only in Cube Land, so these two are inferred. */
const BREATHE_SCALE = 0.05, BREATHE_SECONDS = 1.2;

/** A glossy kit pill button centred on its position. Its hit area is at least 44 px tall.
 *  `icon` (game-owned, centred on 0,0) sits left of the label, for example a video icon on "Watch ad: x2".
 *  A press darkens it to 78% in 0.1 s; it never shrinks. `breathe: true` gives a main button (PLAY, Continue)
 *  its slow idle pulse. It animates on PIXI.Ticker.shared, so there is nothing to call each frame. */
export class StudioButton extends PIXI.Container {
  public onPress: () => void = () => {};
  private readonly face = new PIXI.Graphics();
  private readonly caption: PIXI.Text;
  private readonly h: number;
  private readonly kind: StudioButtonKind;
  private readonly icon?: PIXI.Container;
  private readonly themeId?: StudioThemeId;
  private pressed = false;
  private enabled = true;
  private breathing = false;
  private shade = 1;
  private phase = 0;
  private running = false;
  public constructor(label: string, kind: StudioButtonKind, size = { width: 220, height: 64 },
    icon?: PIXI.Container, opts: { breathe?: boolean; theme?: StudioThemeId } = {}) {
    super();
    this.kind = kind;
    this.icon = icon;
    this.h = size.height;
    this.themeId = opts.theme;
    this.label = `button-${label}`;
    this.caption = studioText(label, Math.round(this.h * 0.42), undefined, opts.theme);
    this.addChild(this.face, this.caption);
    if (icon) this.addChild(icon);
    this.setWidth(size.width);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    const press = (down: boolean) => () => { this.pressed = down; this.animate(); };
    this.on('pointerdown', press(true));
    this.on('pointerupoutside', press(false));
    this.on('pointerup', press(false));
    this.on('pointertap', () => this.onPress());
    this.setBreathe(opts.breathe ?? false);
  }

  /** Repaints the button at a new width, e.g. when its card narrows on a small phone. */
  public setWidth(w: number): void {
    const spec = resolveStudioTheme(this.themeId);
    const colours = buttonColours(spec.palette);
    const h = this.h, lip = Math.round(h * 0.1);
    this.face.clear().roundRect(-w / 2, -h / 2 + lip, w, h - lip, h * 0.3).fill(colours[this.kind][1])
      .roundRect(-w / 2, -h / 2, w, h - lip, h * 0.3).fill(studioGradients(spec.id)[this.kind]).stroke({ width: 3, color: spec.frameBorder })
      .roundRect(-w / 2 + 8, -h / 2 + 5, w - 16, (h - lip) * 0.36, h * 0.18).fill({ color: 0xffffff, alpha: 0.28 });
    const gap = this.icon ? this.icon.width + 8 : 0;
    fitText(this.caption, w - 24 - gap);
    this.caption.position.set(gap / 2, -lip / 2);
    this.icon?.position.set(this.caption.x - this.caption.width / 2 - 8 - this.icon.width / 2, -lip / 2);
    const hitH = Math.max(44, h);
    this.hitArea = new PIXI.Rectangle(-w / 2, -hitH / 2, w, hitH);
  }

  /** Starts or stops the idle pulse. Stop it when the player asks for reduced motion. */
  public setBreathe(on: boolean): void {
    this.breathing = on;
    if (on) this.animate(); else this.scale.set(1);
  }

  /** A disabled button stays visible at 78% shade and half alpha, and takes no taps. */
  public setEnabled(on: boolean): void {
    this.enabled = on;
    this.alpha = on ? 1 : 0.5;
    this.eventMode = on ? 'static' : 'none';
    if (!on) this.pressed = false;
    this.animate();
  }

  private animate(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    PIXI.Ticker.shared.add(this.step, this);
  }

  private step(ticker: PIXI.Ticker): void {
    const dt = ticker.deltaMS / 1000;
    const goal = this.pressed || !this.enabled ? PRESS_SHADE : 1;
    const move = (dt * (1 - PRESS_SHADE)) / PRESS_SECONDS;
    this.shade = goal < this.shade ? Math.max(goal, this.shade - move) : Math.min(goal, this.shade + move);
    const v = Math.round(this.shade * 255);
    this.tint = (v << 16) | (v << 8) | v;
    if (this.breathing) {
      this.phase = (this.phase + dt / BREATHE_SECONDS) % 1;
      this.scale.set(1 + BREATHE_SCALE * 0.5 * (1 - Math.cos(this.phase * Math.PI * 2)));
    } else if (this.shade === goal) {
      PIXI.Ticker.shared.remove(this.step, this);
      this.running = false;
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    PIXI.Ticker.shared.remove(this.step, this);
    this.onPress = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
