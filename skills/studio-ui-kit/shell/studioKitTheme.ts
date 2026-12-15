// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** Royal Blue and Gold studio UI kit: colours, copy and glossy painters shared across every kit screen.
 *
 * Uses the kit's forge-generated PNG art (`studioKitAssets.ts`) for buttons, ornate panels, ribbons,
 * icons and HUD pills when loaded, falling back gracefully to crisp single-gradient vector shapes.
 * Every fade is one shape with one FillGradient (skills/gradients/SKILL.md). Gradients are made once and reused.
 */
import * as PIXI from 'pixi.js';
import {
  createStudioNineSlice, resizeStudioNineSlice, studioSprite,
  type StudioAssetKey, type StudioNineSliceInsets,
} from './studioKitAssets.js';

export const STUDIO_KIT = Object.freeze({
  navy: 0x0b2a78, navyDeep: 0x071a4f, royal: 0x1a55d6, sky: 0x4a95ff, rim: 0xeaf3ff,
  gold: 0xffcf3f, goldDeep: 0xc9820f, goldShine: 0xfff3b8, goldEdge: 0x8a5208,
  green: 0x45cf3d, greenDeep: 0x1f8d24, red: 0xf0524a, redDeep: 0xae2222,
  blue: 0x3b93ff, blueDeep: 0x1650bf, purple: 0xa64dff, purpleDeep: 0x6218c4,
  text: 0xffffff, outline: 0x0a2160,
});

export const STUDIO_FONT = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

/** Default words. The win title is "Perfect!" (Can, i_8alwsuur), never "Level Complete!". Localise freely. */
export const STUDIO_COPY = Object.freeze({
  loading: 'Loading...', play: 'PLAY', level: 'LEVEL', win: 'Perfect!', claim: 'CLAIM',
  fail: 'Out of Moves', outOfSpace: 'Out of Space', clearAndContinue: 'Clear and keep playing',
  continue: 'Continue', watchAdDouble: 'Watch ad: x2', watchAdContinue: 'Watch ad: +3',
  giveUp: 'Give Up', loseLife: 'You will lose a life', holdToSeeBoard: 'Hold to See Board',
  failProofOffer: 'FAIL-PROOF OFFER', shop: 'SHOP', featuredBundle: 'ROYAL BUNDLE',
  noAdsTitle: 'No ADS', removeForcedAds: 'Remove forced ads forever!',
  keepRewardedAds: 'Keep the rewarded ads!', bestValue: 'BEST VALUE', popular: 'POPULAR',
});

export type StudioButtonKind = 'green' | 'red' | 'blue' | 'purple' | 'gold';
const BUTTON_COLOURS: Record<StudioButtonKind, readonly [number, number]> = {
  green: [STUDIO_KIT.green, STUDIO_KIT.greenDeep],
  red: [STUDIO_KIT.red, STUDIO_KIT.redDeep],
  blue: [STUDIO_KIT.blue, STUDIO_KIT.blueDeep],
  purple: [STUDIO_KIT.purple, STUDIO_KIT.purpleDeep],
  gold: [STUDIO_KIT.gold, STUDIO_KIT.goldDeep],
};

const BUTTON_ASSETS: Partial<Record<StudioButtonKind, StudioAssetKey>> = {
  green: 'btn-green', red: 'btn-red', blue: 'btn-blue', purple: 'btn-purple',
};

const BUTTON_SLICES: StudioNineSliceInsets = {
  left: 68, top: 38, right: 68, bottom: 42, minWidth: 168, minHeight: 96,
};

export const PANEL_FRAME_SLICES: StudioNineSliceInsets = {
  left: 92, top: 96, right: 92, bottom: 96, minWidth: 212, minHeight: 212,
};

const vertical = (stops: readonly number[]): PIXI.FillGradient => new PIXI.FillGradient({
  type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
  colorStops: stops.map((color, i) => ({ offset: i / (stops.length - 1), color })),
});

type StudioGradientKey = 'backdrop' | 'winGlow' | 'frame' | 'panel' | 'bar' | 'pill' | StudioButtonKind;
let shared: Record<StudioGradientKey, PIXI.FillGradient> | null = null;
/** The kit's gradients, made on first use and shared by every screen. */
export function studioGradients(): Record<StudioGradientKey, PIXI.FillGradient> {
  shared ??= {
    backdrop: new PIXI.FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.38 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.38 }, outerRadius: 0.75,
      colorStops: [{ offset: 0, color: STUDIO_KIT.sky }, { offset: 0.55, color: STUDIO_KIT.royal }, { offset: 1, color: STUDIO_KIT.navy }],
    }),
    winGlow: new PIXI.FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
      colorStops: [{ offset: 0, color: 'rgba(255, 226, 118, 0.58)' }, { offset: 1, color: 'rgba(255, 226, 118, 0)' }],
    }),
    frame: vertical([STUDIO_KIT.goldShine, STUDIO_KIT.gold, STUDIO_KIT.goldDeep]),
    panel: vertical([STUDIO_KIT.royal, STUDIO_KIT.navy]),
    bar: vertical([STUDIO_KIT.sky, STUDIO_KIT.royal, STUDIO_KIT.navy]),
    pill: vertical([STUDIO_KIT.navy, STUDIO_KIT.navyDeep]),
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
    .roundRect(x + 9, y + 9, w - 18, h - 18, Math.max(4, radius - 7)).fill(gr.panel).stroke({ width: 2, color: STUDIO_KIT.goldEdge, alpha: 0.6 });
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
    dropShadow: { color: STUDIO_KIT.outline, alpha: 0.55, distance: Math.max(1, size * 0.06), angle: Math.PI / 2, blur: 0 },
  } });
  t.anchor.set(0.5);
  return t;
}

/** Wires pointer press/bounce/cancel and tap behaviour on a kit control with an explicit hit area. */
export function wireStudioPress(
  target: PIXI.Container,
  hitArea: PIXI.IHitArea,
  onTap: () => void,
  pressScale = 0.92,
): void {
  target.eventMode = 'static';
  target.cursor = 'pointer';
  target.hitArea = hitArea;
  const reset = () => target.scale.set(1);
  target.on('pointerdown', () => target.scale.set(pressScale));
  target.on('pointerup', reset);
  target.on('pointerupoutside', reset);
  target.on('pointercancel', reset);
  target.on('pointertap', onTap);
}

/** Ornate Royal Blue & Gold panel using the 9-sliced `panel-frame` art when loaded, with vector fallback. */
export class StudioPanelView extends PIXI.Container {
  private fallback: PIXI.Graphics | null = null;
  private slice: PIXI.NineSliceSprite | null = null;
  public setRect(x: number, y: number, w: number, h: number): void {
    if (!this.slice) {
      this.slice = createStudioNineSlice('panel-frame', w, h, PANEL_FRAME_SLICES);
      if (this.slice) {
        this.addChild(this.slice);
        if (this.fallback) { this.fallback.destroy(); this.fallback = null; }
      }
    } else {
      resizeStudioNineSlice(this.slice, w, h, PANEL_FRAME_SLICES);
    }
    if (this.slice) {
      this.slice.position.set(x + w / 2, y + h / 2);
      return;
    }
    this.fallback ??= this.addChild(new PIXI.Graphics());
    paintStudioPanel(this.fallback, x, y, w, h);
  }
}

/** Curved title ribbon using `ribbon-royal` or `ribbon-red` art when loaded, with vector fallback. */
export class StudioRibbonView extends PIXI.Container {
  private fallback: PIXI.Graphics | null = null;
  private sprite: PIXI.Sprite | null = null;
  public constructor(private readonly kind: 'royal' | 'red' = 'royal') {
    super();
  }
  public setLayout(cx: number, cy: number, w: number, h: number): void {
    if (!this.sprite) {
      const key: StudioAssetKey = this.kind === 'red' ? 'ribbon-red' : 'ribbon-royal';
      this.sprite = studioSprite(key);
      if (this.sprite) {
        this.addChild(this.sprite);
        if (this.fallback) { this.fallback.destroy(); this.fallback = null; }
      }
    }
    if (this.sprite) {
      const tex = this.sprite.texture;
      const targetW = w * 1.18;
      const targetH = Math.max(h * 1.16, targetW * (tex.height / Math.max(1, tex.width)));
      this.sprite.width = targetW;
      this.sprite.height = targetH;
      this.sprite.position.set(cx, cy + h * 0.06);
      return;
    }
    this.fallback ??= this.addChild(new PIXI.Graphics());
    paintStudioRibbon(this.fallback, cx, cy, w, h, this.kind);
  }
}

/** Circular glossy red close (`X`) button using `icon-close` when loaded, with >=44px hit target. */
export class StudioCloseButton extends PIXI.Container {
  public onPress: () => void = () => {};
  public constructor(size = 42) {
    super();
    this.label = 'button-close';
    const art = studioSprite('icon-close', size, size);
    if (art) {
      this.addChild(art);
    } else {
      const r = size / 2;
      const g = new PIXI.Graphics()
        .circle(0, 0, r).fill(STUDIO_KIT.red).stroke({ width: 3.5, color: 0xffffff })
        .moveTo(-r * 0.35, -r * 0.35).lineTo(r * 0.35, r * 0.35)
        .moveTo(r * 0.35, -r * 0.35).lineTo(-r * 0.35, r * 0.35)
        .stroke({ width: 4.5, color: 0xffffff, cap: 'round' });
      this.addChild(g);
    }
    wireStudioPress(this, new PIXI.Circle(0, 0, Math.max(24, size * 0.6)), () => this.onPress(), 0.92);
  }
  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPress = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}

export interface StudioButtonOptions {
  icon?: PIXI.Container;
  /** Optional left-side tag pill inside the button (for example `x3` on revive buttons). */
  badge?: string;
  fontSize?: number;
}

/** A glossy kit pill button centred on its position. Uses the 9-sliced forge button art when loaded.
 *  Its hit area is at least 44 px tall. */
export class StudioButton extends PIXI.Container {
  public onPress: () => void = () => {};
  private readonly caption: PIXI.Text;
  public constructor(
    label: string,
    kind: StudioButtonKind,
    size = { width: 220, height: 64 },
    iconOrOpts?: PIXI.Container | StudioButtonOptions,
  ) {
    super();
    const opts: StudioButtonOptions = iconOrOpts instanceof PIXI.Container
      ? { icon: iconOrOpts }
      : (iconOrOpts ?? {});
    const { width: w, height: h } = size;
    this.label = `button-${label}`;
    const assetKey = BUTTON_ASSETS[kind];
    const art = assetKey ? createStudioNineSlice(assetKey, w, h, BUTTON_SLICES) : null;
    const lip = Math.round(h * 0.08);
    if (art) {
      this.addChild(art);
    } else {
      const face = new PIXI.Graphics()
        .roundRect(-w / 2, -h / 2 + lip, w, h - lip, h * 0.3).fill(BUTTON_COLOURS[kind][1])
        .roundRect(-w / 2, -h / 2, w, h - lip, h * 0.3).fill(studioGradients()[kind]).stroke({ width: 3, color: STUDIO_KIT.goldEdge })
        .roundRect(-w / 2 + 8, -h / 2 + 5, w - 16, (h - lip) * 0.36, h * 0.18).fill({ color: 0xffffff, alpha: 0.28 });
      this.addChild(face);
    }

    const padX = Math.min(24, Math.round(w * 0.11));
    const innerLeft = -w / 2 + padX;
    const innerRight = w / 2 - padX;
    let contentLeft = innerLeft;
    if (opts.badge) {
      const bw = Math.max(36, opts.badge.length * 13 + 12);
      const bh = h * 0.52;
      const badgeG = new PIXI.Graphics()
        .roundRect(0, -bh / 2, bw, bh, bh * 0.35)
        .fill({ color: 0x091d54, alpha: 0.55 })
        .stroke({ width: 2, color: STUDIO_KIT.goldShine, alpha: 0.85 });
      badgeG.position.set(innerLeft, -lip * 0.45);
      const bt = studioText(opts.badge, Math.round(h * 0.28), STUDIO_KIT.goldShine);
      bt.position.set(innerLeft + bw / 2, -lip * 0.45);
      this.addChild(badgeG, bt);
      contentLeft = innerLeft + bw + 8;
    }

    const textY = -lip * 0.55;
    this.caption = studioText(label, opts.fontSize ?? Math.round(h * 0.38));
    const iconW = opts.icon ? opts.icon.width : 0;
    const gap = opts.icon ? iconW + 7 : 0;
    const availW = innerRight - contentLeft;
    const maxTextW = Math.max(32, availW - gap);
    this.caption.scale.set(Math.min(1, maxTextW / Math.max(1, this.caption.width)));
    const centerShift = opts.badge ? (contentLeft + innerRight) / 2 : 0;
    this.caption.position.set(centerShift + gap / 2, textY);
    this.addChild(this.caption);

    if (opts.icon) {
      opts.icon.position.set(this.caption.x - this.caption.width / 2 - 7 - iconW / 2, textY);
      this.addChild(opts.icon);
    }

    const hitH = Math.max(44, h);
    wireStudioPress(this, new PIXI.Rectangle(-w / 2, -hitH / 2, w, hitH), () => this.onPress(), 0.94);
  }
  public setLabel(text: string): void {
    this.caption.text = text;
  }
  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPress = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}

export interface StudioHudPillOptions {
  icon: StudioAssetKey;
  value: string;
  width?: number;
  height?: number;
  showPlus?: boolean;
  /** Optional subtitle inside the pill (for example "FULL" under lives). */
  sub?: string;
}

/** Top HUD currency/lives capsule: dark royal pill with gold rim, overhanging forge icon and green `+`.
 *  Origin `(0, 0)` is the pill's left-centre so it plugs directly into `StudioLobby.chipSlots`. */
export class StudioHudPill extends PIXI.Container {
  public onAdd: () => void = () => {};
  private readonly valueText: PIXI.Text;
  private readonly pillW: number;
  private readonly iconCenter = new PIXI.Point();
  public constructor(opts: StudioHudPillOptions) {
    super();
    const w = this.pillW = opts.width ?? 116;
    const h = opts.height ?? 38;
    this.label = `hud-pill-${opts.icon}`;
    const bg = new PIXI.Graphics()
      .roundRect(10, -h / 2, w - 10, h, h / 2)
      .fill(studioGradients().pill)
      .stroke({ width: 2.8, color: STUDIO_KIT.gold });
    this.addChild(bg);

    const iconSize = Math.round(h * 1.18);
    const iconArt = studioSprite(opts.icon, iconSize, iconSize);
    this.iconCenter.set(16, 0);
    if (iconArt) {
      iconArt.position.copyFrom(this.iconCenter);
      this.addChild(iconArt);
    }

    this.valueText = studioText(opts.value, Math.round(h * 0.5));
    const textCenter = opts.showPlus !== false ? 10 + (w - 10) * 0.48 : 10 + (w - 10) * 0.56;
    this.valueText.position.set(textCenter, opts.sub ? -4 : -1);
    this.addChild(this.valueText);

    if (opts.sub) {
      const subText = studioText(opts.sub, Math.round(h * 0.28), STUDIO_KIT.goldShine);
      subText.position.set(textCenter, h * 0.25);
      this.addChild(subText);
    }

    if (opts.showPlus !== false) {
      const plusWrap = new PIXI.Container();
      const plusSize = Math.round(h * 0.88);
      const plusArt = studioSprite('icon-plus', plusSize, plusSize);
      if (plusArt) {
        plusWrap.addChild(plusArt);
      } else {
        plusWrap.addChild(new PIXI.Graphics().circle(0, 0, plusSize / 2).fill(STUDIO_KIT.green).stroke({ width: 2, color: 0xffffff }));
        plusWrap.addChild(studioText('+', Math.round(h * 0.55)));
      }
      plusWrap.position.set(w - 2, 0);
      wireStudioPress(plusWrap, new PIXI.Circle(0, 0, Math.max(22, plusSize * 0.65)), () => this.onAdd(), 0.9);
      this.addChild(plusWrap);
    }
    this.fitValue();
  }

  public setValue(text: string): void {
    this.valueText.text = text;
    this.fitValue();
  }

  /** Returns the pill icon's global position (handy as the coin-fly target on Win Claim). */
  public getIconGlobalPosition(out = new PIXI.Point()): PIXI.Point {
    return this.toGlobal(this.iconCenter, out);
  }

  private fitValue(): void {
    this.valueText.scale.set(1);
    const maxW = this.pillW - 56;
    if (this.valueText.width > maxW) this.valueText.scale.set(maxW / this.valueText.width);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onAdd = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
