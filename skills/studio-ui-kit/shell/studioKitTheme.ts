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

/** A title ribbon centred on (cx, cy): a band with folded tails behind it. */
export function paintStudioRibbon(g: PIXI.Graphics, cx: number, cy: number, w: number, h: number, kind: 'royal' | 'red' = 'royal'): PIXI.Graphics {
  const gr = studioGradients();
  const band = kind === 'red' ? gr.red : gr.bar;
  const tail = kind === 'red' ? STUDIO_KIT.redDeep : STUDIO_KIT.navy;
  const x0 = cx - w / 2, x1 = cx + w / 2, top = cy - h / 2, tailW = h * 0.6, drop = h * 0.28;
  g.clear();
  for (const side of [-1, 1]) {
    const edge = side < 0 ? x0 : x1;
    const tip = edge + side * tailW;
    g.poly([edge - side * 10, top + drop, tip, top + drop, tip - side * h * 0.3, top + drop + h / 2, tip, top + drop + h,
      edge - side * 10, top + drop + h]).fill(tail).stroke({ width: 3, color: STUDIO_KIT.goldEdge });
  }
  return g.roundRect(x0, top, w, h, h * 0.22).fill(band).stroke({ width: 4, color: STUDIO_KIT.gold });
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
