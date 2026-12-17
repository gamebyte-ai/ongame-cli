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

export const STUDIO_FONT = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

/** Default words. The win title is "Perfect!" (Can, i_8alwsuur), never "Level Complete!". Localise freely. */
export const STUDIO_COPY = Object.freeze({
  loading: 'Loading...', play: 'PLAY', level: 'LEVEL', win: 'Perfect!', fail: 'Out of Moves',
  continue: 'Continue', watchAdDouble: 'Watch ad: x2', giveUp: 'Give Up', loseLife: 'You will lose a life',
});

export type StudioButtonKind = 'green' | 'red' | 'blue' | 'gold';
const BUTTON_COLOURS: Record<StudioButtonKind, readonly [number, number]> = {
  green: [STUDIO_KIT.green, STUDIO_KIT.greenDeep], red: [STUDIO_KIT.red, STUDIO_KIT.redDeep],
  blue: [STUDIO_KIT.blue, STUDIO_KIT.blueDeep], gold: [STUDIO_KIT.gold, STUDIO_KIT.goldDeep],
};

const vertical = (stops: readonly number[]): PIXI.FillGradient => new PIXI.FillGradient({
  type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
  colorStops: stops.map((color, i) => ({ offset: i / (stops.length - 1), color })),
});

type StudioGradientKey = 'backdrop' | 'frame' | 'panel' | 'bar' | StudioButtonKind;
let shared: Record<StudioGradientKey, PIXI.FillGradient> | null = null;
/** The kit's gradients, made on first use and shared by every screen. */
export function studioGradients(): Record<StudioGradientKey, PIXI.FillGradient> {
  shared ??= {
    backdrop: new PIXI.FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.38 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.38 }, outerRadius: 0.75,
      colorStops: [{ offset: 0, color: STUDIO_KIT.sky }, { offset: 0.55, color: STUDIO_KIT.royal }, { offset: 1, color: STUDIO_KIT.navy }],
    }),
    frame: vertical([STUDIO_KIT.goldShine, STUDIO_KIT.gold, STUDIO_KIT.goldDeep]),
    panel: vertical([STUDIO_KIT.royal, STUDIO_KIT.navy]),
    bar: vertical([STUDIO_KIT.sky, STUDIO_KIT.royal]),
    ...(Object.fromEntries(Object.entries(BUTTON_COLOURS).map(([k, [top, deep]]) => [k, vertical([top, deep])])) as Record<StudioButtonKind, PIXI.FillGradient>),
  };
  return shared;
}

/** The kit's full-screen royal blue backdrop, behind a game's own backdrop art or on its own. */
export function paintStudioBackdrop(g: PIXI.Graphics, width: number, height: number): PIXI.Graphics {
  return g.clear().rect(0, 0, width, height).fill(studioGradients().backdrop);
}

/** A gold-framed royal panel: the level card, the win and fail cards. (x, y) is the top-left corner. */
export function paintStudioPanel(g: PIXI.Graphics, x: number, y: number, w: number, h: number, radius = 22): PIXI.Graphics {
  const gr = studioGradients();
  return g.clear()
    .roundRect(x, y, w, h, radius).fill(gr.frame).stroke({ width: 3, color: STUDIO_KIT.goldEdge })
    .roundRect(x + 9, y + 9, w - 18, h - 18, radius - 7).fill(gr.panel).stroke({ width: 2, color: STUDIO_KIT.goldEdge, alpha: 0.6 });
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
export function paintStudioRibbon(g: PIXI.Graphics, cx: number, cy: number, w: number, h: number, kind: 'royal' | 'red' = 'royal'): PIXI.Graphics {
  const gr = studioGradients();
  return drawRibbon(g, cx, cy, w, h, {
    band: kind === 'red' ? gr.red : gr.bar,
    tail: kind === 'red' ? STUDIO_KIT.redDeep : STUDIO_KIT.navy,
    tailStroke: STUDIO_KIT.goldEdge,
    tailStrokeWidth: 3,
    bandStroke: STUDIO_KIT.gold,
    bandStrokeWidth: 4,
    tailWidthFactor: 0.6,
    dropFactor: 0.28,
    notchFactor: 0.3,
    overlap: 10,
    radiusFactor: 0.22,
    gloss: false,
  });
}

export type StudioBundleThemeKey = 'royal-amber' | 'magenta-gold' | 'cyan-cobalt' | 'purple-lavender';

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

/** Big white kit text with a dark outline and drop shadow; `size` is the font size in px. */
export function studioText(text: string, size: number, fill: number = STUDIO_KIT.text): PIXI.Text {
  const t = new PIXI.Text({ text, style: {
    fontFamily: STUDIO_FONT, fontSize: size, fontWeight: '900', fill, align: 'center',
    stroke: { color: STUDIO_KIT.outline, width: Math.max(2, size * 0.14), join: 'round' },
    dropShadow: { color: STUDIO_KIT.outline, alpha: 0.5, distance: Math.max(1, size * 0.06), angle: Math.PI / 2, blur: 0 },
  } });
  t.anchor.set(0.5);
  return t;
}

/** A glossy kit pill button centred on its position. Its hit area is at least 44 px tall.
 *  `icon` (game-owned, centred on 0,0) sits left of the label, for example a video icon on "Watch ad: x2". */
export class StudioButton extends PIXI.Container {
  public onPress: () => void = () => {};
  private readonly face = new PIXI.Graphics();
  private readonly caption: PIXI.Text;
  public constructor(label: string, kind: StudioButtonKind, size = { width: 220, height: 64 }, icon?: PIXI.Container) {
    super();
    const { width: w, height: h } = size;
    this.label = `button-${label}`;
    const lip = Math.round(h * 0.1);
    this.face.roundRect(-w / 2, -h / 2 + lip, w, h - lip, h * 0.3).fill(BUTTON_COLOURS[kind][1])
      .roundRect(-w / 2, -h / 2, w, h - lip, h * 0.3).fill(studioGradients()[kind]).stroke({ width: 3, color: STUDIO_KIT.goldEdge })
      .roundRect(-w / 2 + 8, -h / 2 + 5, w - 16, (h - lip) * 0.36, h * 0.18).fill({ color: 0xffffff, alpha: 0.28 });
    this.caption = studioText(label, Math.round(h * 0.42));
    const gap = icon ? icon.width + 8 : 0;
    this.caption.scale.set(Math.min(1, (w - 24 - gap) / this.caption.width));
    this.caption.position.set(gap / 2, -lip / 2);
    this.addChild(this.face, this.caption);
    if (icon) {
      icon.position.set(this.caption.x - this.caption.width / 2 - 8 - icon.width / 2, -lip / 2);
      this.addChild(icon);
    }
    this.eventMode = 'static';
    this.cursor = 'pointer';
    const hitH = Math.max(44, h);
    this.hitArea = new PIXI.Rectangle(-w / 2, -hitH / 2, w, hitH);
    this.on('pointerdown', () => this.scale.set(0.94));
    this.on('pointerupoutside', () => this.scale.set(1));
    this.on('pointerup', () => this.scale.set(1));
    this.on('pointertap', () => this.onPress());
  }
  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPress = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
