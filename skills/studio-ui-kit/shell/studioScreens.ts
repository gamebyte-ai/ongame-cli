// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** The kit's six shared screens: Splash, Lobby, Shop, Win ("Perfect!"), Fail ("Out of Space") and No ADS.
 *
 * Uses the kit's glossy Royal Blue & Gold forge art (`studioKitAssets.ts`) automatically once loaded,
 * while accepting game-owned overrides in every slot (logo, backdrop, avatar, levelArt, loss).
 * Coordinates are viewport CSS pixels; call `resize` on every layout change.
 */
import * as PIXI from 'pixi.js';
import { studioSprite, studioTexture, type StudioAssetKey } from './studioKitAssets.js';
import {
  STUDIO_COPY, STUDIO_KIT, StudioButton, StudioCloseButton, StudioHudPill,
  StudioPanelView, StudioRibbonView, paintStudioBackdrop, studioGradients, studioText, wireStudioPress,
} from './studioKitTheme.js';

export interface StudioInsets { top?: number; bottom?: number }

/** Scales `art` to fit a box `w` x `h` around its centre. */
function fit(art: PIXI.Container, w: number, h: number): void {
  art.scale.set(1);
  const b = art.getLocalBounds();
  art.scale.set(Math.min(w / Math.max(1, b.width), h / Math.max(1, b.height)));
}

/** Shared glossy red/gold ribbon badge centred on `(0, 0)` (used for POPULAR, BEST VALUE, FAIL-PROOF OFFER). */
function buildTagBadge(text: string, w: number, h: number, fontSize: number, strokeWidth = 2): PIXI.Container {
  const wrap = new PIXI.Container();
  const bg = new PIXI.Graphics()
    .roundRect(-w / 2, -h / 2, w, h, h / 2)
    .fill(STUDIO_KIT.red).stroke({ width: strokeWidth, color: STUDIO_KIT.goldShine });
  const lbl = studioText(text, fontSize);
  wrap.addChild(bg, lbl);
  return wrap;
}

/** Shared dark-navy gold-rimmed coin reward pill (`icon-coin` + `+<reward>`). */
function buildRewardPill(
  reward: number,
  w: number,
  h: number,
  fontSize: number,
  coinOverride?: PIXI.Container,
): PIXI.Container {
  const pill = new PIXI.Container();
  const bg = new PIXI.Graphics()
    .roundRect(-w / 2, -h / 2, w, h, h / 2)
    .fill({ color: STUDIO_KIT.navyDeep, alpha: 0.85 })
    .stroke({ width: h >= 42 ? 3 : 2, color: STUDIO_KIT.gold, alpha: 0.95 });
  const amount = studioText(`+${reward.toLocaleString('en-US')}`, fontSize, STUDIO_KIT.goldShine);
  pill.addChild(bg, amount);
  const iconSize = Math.round(h * 0.76);
  const coin = coinOverride ?? studioSprite('icon-coin', iconSize, iconSize);
  if (coin) {
    fit(coin, iconSize, iconSize);
    coin.position.set(-w * 0.27, 0);
    amount.position.set(w * 0.11, 0);
    pill.addChild(coin);
  }
  return pill;
}

interface StudioOfferCardSpec {
  w: number;
  h: number;
  coins: number;
  coinArt: 'coins-chest' | 'coins-medium';
  price: string;
  items: ReadonlyArray<{ icon: StudioAssetKey; label: string }>;
  onBuy: () => void;
  title?: string;
  tag?: { text: string; width: number; align: 'center' | 'right' };
}

/** Shared Royal Blue & Gold offer/bundle card: ornate frame, optional tag/title, left coin art, booster strip, green buy button. */
function buildOfferCard(spec: StudioOfferCardSpec): PIXI.Container {
  const { w, h } = spec;
  const wrap = new PIXI.Container();
  const panel = new StudioPanelView();
  panel.setRect(0, 0, w, h);
  wrap.addChild(panel);

  if (spec.title) {
    const title = studioText(spec.title, 17, STUDIO_KIT.goldShine);
    title.position.set(w * 0.5, 31);
    wrap.addChild(title);
  }

  if (spec.tag) {
    const badge = buildTagBadge(spec.tag.text, spec.tag.width, 22, 11.5);
    const bx = spec.tag.align === 'right' ? w - spec.tag.width / 2 - 14 : w / 2;
    badge.position.set(bx, 2);
    wrap.addChild(badge);
  }

  const artMax = spec.title ? Math.min(82, h * 0.52) : 72;
  const art = studioSprite(spec.coinArt, artMax, spec.title ? artMax : 58);
  const leftX = spec.title ? 66 : 56;
  if (art) {
    art.position.set(leftX, spec.title ? h * 0.50 : h * 0.46);
    wrap.addChild(art);
  }
  const coinTxt = studioText(spec.coins.toLocaleString('en-US'), spec.title ? 18 : 17, STUDIO_KIT.goldShine);
  coinTxt.position.set(leftX, h - (spec.title ? 29 : 31));
  wrap.addChild(coinTxt);

  const stripX = spec.title ? 122 : 104;
  const stripW = w - (spec.title ? 144 : 122);
  const stripY = spec.title ? 46 : 22;
  const stripH = spec.title ? Math.max(46, h * 0.32) : 44;
  const stripBg = new PIXI.Graphics()
    .roundRect(stripX, stripY, stripW, stripH, 12)
    .fill({ color: STUDIO_KIT.navyDeep, alpha: 0.76 })
    .stroke({ width: 1.5, color: STUDIO_KIT.sky, alpha: 0.68 });
  wrap.addChild(stripBg);

  const step = stripW / Math.max(1, spec.items.length);
  const iconSz = spec.title ? 30 : 26;
  spec.items.forEach((item, idx) => {
    const ix = stripX + step * (idx + 0.5);
    const spr = studioSprite(item.icon, iconSz, iconSz);
    if (spr) {
      spr.position.set(ix, stripY + stripH * 0.4);
      wrap.addChild(spr);
    }
    const lbl = studioText(item.label, spec.title ? 12 : 11);
    lbl.position.set(ix, stripY + stripH - 9);
    wrap.addChild(lbl);
  });

  const btn = new StudioButton(
    spec.price,
    'green',
    { width: Math.min(spec.title ? 144 : 124, stripW), height: spec.title ? 40 : 34 },
    { fontSize: spec.title ? 18 : 16 },
  );
  btn.position.set(stripX + stripW / 2, h - (spec.title ? 34 : 28));
  btn.onPress = spec.onBuy;
  wrap.addChild(btn);
  return wrap;
}

/** Removes and destroys all children of a transient layout layer. */
function clearLayer(layer: PIXI.Container): void {
  for (const c of layer.removeChildren()) c.destroy({ children: true });
}

/** Backdrop: the kit's glossy radial sunburst (`backdrop-royal`) or the game's own backdrop art, cover-fit. */
class Backdrop extends PIXI.Container {
  private g: PIXI.Graphics | null;
  private art?: PIXI.Container;
  public constructor(custom?: PIXI.Container) {
    super();
    const g = new PIXI.Graphics();
    this.g = g;
    this.addChild(g);
    if (custom) {
      this.art = custom;
      this.addChild(custom);
    }
  }
  public resize(width: number, height: number): void {
    if (!this.art) {
      const sprite = studioSprite('backdrop-royal');
      if (sprite) {
        this.art = sprite;
        this.addChild(sprite);
        this.g?.destroy();
        this.g = null;
      }
    }
    if (this.g) paintStudioBackdrop(this.g, width, height);
    if (!this.art) return;
    this.art.scale.set(1);
    const b = this.art.getLocalBounds();
    this.art.scale.set(Math.max(width / Math.max(1, b.width), height / Math.max(1, b.height)));
    this.art.position.set(width / 2, height / 2);
  }
}

export interface StudioSplashSlots { logo?: PIXI.Container; backdrop?: PIXI.Container }

/** Splash: the game's logo (or the kit's ornate royal crest) big in the upper half, "Loading..." and a gold bar. */
export class StudioSplash extends PIXI.Container {
  private readonly backdrop: Backdrop;
  private readonly track = new PIXI.Graphics();
  private readonly fill = new PIXI.Graphics();
  private readonly caption = studioText(STUDIO_COPY.loading, 22);
  private hero?: PIXI.Container;
  private progress = 0;
  private barBox = { x: 0, y: 0, w: 0, h: 24 };
  public constructor(slots: StudioSplashSlots = {}) {
    super();
    this.label = 'studio-splash';
    this.backdrop = new Backdrop(slots.backdrop);
    this.addChild(this.backdrop, this.track, this.fill, this.caption);
    if (slots.logo) {
      this.hero = slots.logo;
      this.addChild(slots.logo);
    }
  }
  public resize(width: number, height: number, insets: StudioInsets = {}): void {
    this.backdrop.resize(width, height);
    if (!this.hero) {
      const crest = studioSprite('splash-crest');
      if (crest) {
        this.hero = crest;
        this.addChild(crest);
      }
    }
    if (this.hero) {
      fit(this.hero, width * 0.72, height * 0.36);
      this.hero.position.set(width / 2, height * 0.4);
    }
    const w = Math.min(310, width * 0.7), y = height - (insets.bottom ?? 0) - 110;
    this.barBox = { x: (width - w) / 2, y, w, h: 24 };
    this.caption.position.set(width / 2, y - 28);
    this.track.clear()
      .roundRect(this.barBox.x - 4, y - 4, w + 8, 32, 16).fill(STUDIO_KIT.goldDeep).stroke({ width: 2, color: STUDIO_KIT.goldShine })
      .roundRect(this.barBox.x, y, w, 24, 12).fill(STUDIO_KIT.navyDeep);
    this.setProgress(this.progress);
  }
  /** `shown` is 0-1: the eased value from the splash template, never a fake timer. */
  public setProgress(shown: number): void {
    this.progress = Math.min(1, Math.max(0, shown));
    const { x, y, w, h } = this.barBox;
    const fw = Math.max(h, w * this.progress);
    this.fill.clear()
      .roundRect(x, y, fw, h, h / 2).fill(STUDIO_KIT.gold)
      .roundRect(x + 4, y + 3, Math.max(0, fw - 8), h * 0.36, h * 0.2).fill({ color: 0xffffff, alpha: 0.45 });
    this.fill.visible = this.progress > 0;
  }
}

export interface StudioLobbySlots { avatar?: PIXI.Container; backdrop?: PIXI.Container; levelArt?: PIXI.Container }
export interface StudioLobbyOptions {
  lives?: number | string;
  livesSub?: string;
  coins?: number;
  /** Default true: draws the kit's gold-trimmed Lives + Coins HUD pills. Set false if mounting external chips. */
  showDefaultHud?: boolean;
  /** Default true: shows a compact glossy No-ADS badge shortcut beneath the avatar. */
  showNoAdsBadge?: boolean;
  /** Optional stage reward preview displayed inside the default level card. */
  stageReward?: number;
}

/** Lobby (no game logo — Can, seqs 688660 & 688670):
 *  Top HUD (avatar + Lives heart + Coins pills), optional No-ADS badge, ornate level card and PLAY above bottom nav. */
export class StudioLobby extends PIXI.Container {
  public onPlay: () => void = () => {};
  public onAddLives: () => void = () => {};
  public onAddCoins: () => void = () => {};
  public onNoAds: () => void = () => {};
  public readonly chipSlots = { lives: new PIXI.Point(), coins: new PIXI.Point() };
  private readonly backdrop: Backdrop;
  private readonly ring = new PIXI.Graphics();
  private readonly card = new StudioPanelView();
  private readonly ribbon = new StudioRibbonView('royal');
  private readonly levelText = studioText('', 26);
  private readonly play = new StudioButton(STUDIO_COPY.play, 'green', { width: 236, height: 82 });
  private readonly defaultLevelBody = new PIXI.Container();
  private avatarView?: PIXI.Container;
  private livesPill?: StudioHudPill;
  private coinsPill?: StudioHudPill;
  private noAdsBtn?: PIXI.Container;

  public constructor(
    private readonly slots: StudioLobbySlots = {},
    level = 1,
    options: StudioLobbyOptions = {},
  ) {
    super();
    this.label = 'studio-lobby';
    this.backdrop = new Backdrop(slots.backdrop);
    this.addChild(this.backdrop, this.card, this.defaultLevelBody, this.ribbon, this.levelText, this.play, this.ring);
    if (slots.levelArt) {
      this.addChild(slots.levelArt);
    } else {
      this.buildDefaultLevelContent(options.stageReward ?? 100);
    }
    this.avatarView = slots.avatar ?? studioSprite('icon-avatar', 52, 52) ?? undefined;
    if (this.avatarView) this.addChild(this.avatarView);

    if (options.showDefaultHud !== false) {
      this.livesPill = new StudioHudPill({
        icon: 'icon-heart',
        value: String(options.lives ?? 5),
        sub: options.livesSub ?? 'FULL',
        width: 112,
        height: 38,
      });
      this.coinsPill = new StudioHudPill({
        icon: 'icon-coin',
        value: (options.coins ?? 1250).toLocaleString('en-US'),
        width: 132,
        height: 38,
      });
      this.livesPill.onAdd = () => this.onAddLives();
      this.coinsPill.onAdd = () => this.onAddCoins();
      this.addChild(this.livesPill, this.coinsPill);
    }

    if (options.showNoAdsBadge !== false) {
      this.noAdsBtn = this.buildSideBadge('icon-no-ads', 'NO ADS', () => this.onNoAds());
      this.addChild(this.noAdsBtn);
    }

    this.play.onPress = () => this.onPlay();
    this.setLevel(level);
  }

  private buildDefaultLevelContent(reward: number): void {
    const stars = new PIXI.Container();
    for (let i = 0; i < 3; i++) {
      const s = studioSprite('icon-star', i === 1 ? 56 : 44, i === 1 ? 56 : 44)
        ?? new PIXI.Graphics().star(0, 0, 5, i === 1 ? 24 : 18, i === 1 ? 11 : 8).fill(STUDIO_KIT.gold).stroke({ width: 3, color: STUDIO_KIT.goldEdge });
      s.position.set((i - 1) * 52, i === 1 ? -14 : -4);
      stars.addChild(s);
    }
    const rewardPill = buildRewardPill(reward, 140, 40, 22);
    rewardPill.position.set(0, 46);
    this.defaultLevelBody.addChild(stars, rewardPill);
  }

  private buildSideBadge(iconKey: StudioAssetKey, caption: string, onTap: () => void): PIXI.Container {
    const wrap = new PIXI.Container();
    wrap.label = `badge-${iconKey}`;
    const bg = new PIXI.Graphics()
      .roundRect(-30, -30, 60, 60, 16)
      .fill({ color: STUDIO_KIT.navyDeep, alpha: 0.85 })
      .stroke({ width: 2.5, color: STUDIO_KIT.gold });
    wrap.addChild(bg);
    const art = studioSprite(iconKey, 46, 46);
    if (art) {
      art.position.set(0, -4);
      wrap.addChild(art);
    }
    const tag = studioText(caption, 11, STUDIO_KIT.goldShine);
    tag.position.set(0, 22);
    wrap.addChild(tag);
    wireStudioPress(wrap, new PIXI.Rectangle(-32, -32, 64, 64), onTap, 0.92);
    return wrap;
  }

  public setLevel(level: number): void { this.levelText.text = `${STUDIO_COPY.level} ${level}`; }
  public setLives(lives: number | string): void { this.livesPill?.setValue(String(lives)); }
  public setCoins(coins: number): void { this.coinsPill?.setValue(coins.toLocaleString('en-US')); }
  public getCoinsIconGlobal(out = new PIXI.Point()): PIXI.Point {
    return this.coinsPill ? this.coinsPill.getIconGlobalPosition(out) : out.set(this.chipSlots.coins.x + 16, this.chipSlots.coins.y);
  }

  /** `contentBottom` is the bottom bar's `nav.contentBottom` (or the screen bottom when the bar is hidden). */
  public resize(width: number, height: number, contentBottom: number, insets: StudioInsets = {}): void {
    this.backdrop.resize(width, height);
    const top = (insets.top ?? 0) + 14, r = 28;
    const avatarX = 14 + r, avatarY = top + r;
    this.ring.clear();
    if (this.avatarView) {
      this.ring.circle(avatarX, avatarY, r).fill(STUDIO_KIT.navyDeep).stroke({ width: 4, color: STUDIO_KIT.gold });
      fit(this.avatarView, r * 1.65, r * 1.65);
      this.avatarView.position.set(avatarX, avatarY);
    }
    const chipStartX = 14 + 2 * r + 10;
    const availW = Math.max(160, width - chipStartX - 14);
    const coinsOffset = 136;
    const hudScale = Math.min(1, availW / (coinsOffset + 132 + 20));
    const livesX = chipStartX;
    const coinsX = chipStartX + coinsOffset * hudScale;
    this.chipSlots.lives.set(livesX, avatarY);
    this.chipSlots.coins.set(coinsX, avatarY);
    this.livesPill?.scale.set(hudScale);
    this.coinsPill?.scale.set(hudScale);
    this.livesPill?.position.set(livesX, avatarY);
    this.coinsPill?.position.set(coinsX, avatarY);
    this.noAdsBtn?.position.set(avatarX + 4, avatarY + r + 48);

    const cw = Math.min(316, width - 56), ch = 188, cx = width / 2;
    const playY = contentBottom - 68;
    const midTop = avatarY + r + 52;
    const cardY = Math.max(midTop, Math.min(playY - 68 - ch, (midTop + playY - 50) / 2 - ch / 2));
    this.card.setRect(cx - cw / 2, cardY, cw, ch);
    this.ribbon.setLayout(cx, cardY + 2, Math.min(200, cw * 0.64), 44);
    this.levelText.position.set(cx, cardY + 1);
    if (this.slots.levelArt) {
      fit(this.slots.levelArt, cw - 48, ch - 62);
      this.slots.levelArt.position.set(cx, cardY + ch / 2 + 12);
    } else {
      this.defaultLevelBody.position.set(cx, cardY + ch / 2 + 10);
    }
    this.play.position.set(cx, playY);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPlay = this.onAddLives = this.onAddCoins = this.onNoAds = () => {};
    super.destroy(options ?? { children: true });
  }
}

export interface StudioShopBundle {
  id: string;
  title: string;
  price: string;
  coins: number;
  items: ReadonlyArray<{ icon: StudioAssetKey; label: string }>;
  tag?: string;
}

export interface StudioShopPack {
  id: string;
  coins: number;
  price: string;
  art: 'coins-small' | 'coins-medium' | 'coins-large' | 'coins-chest';
  tag?: string;
}

export interface StudioShopOptions {
  backdrop?: PIXI.Container;
  bundles?: ReadonlyArray<StudioShopBundle>;
  packs?: ReadonlyArray<StudioShopPack>;
  /** 3 or 6 coin packs (default 6 in a clean 2x3 grid). */
  packCount?: 3 | 6;
  /** Top offset reserved for a persistent HUD bar (default 62 px). */
  topHudHeight?: number;
}

const DEFAULT_BUNDLES: ReadonlyArray<StudioShopBundle> = [
  {
    id: 'royal-bundle',
    title: STUDIO_COPY.featuredBundle,
    price: '$4.99',
    coins: 2500,
    tag: STUDIO_COPY.bestValue,
    items: [
      { icon: 'icon-heart-inf', label: '2h' },
      { icon: 'icon-booster-wand', label: 'x3' },
      { icon: 'icon-booster-magnet', label: 'x3' },
    ],
  },
  {
    id: 'starter-bundle',
    title: 'STARTER PACK',
    price: '$1.99',
    coins: 1000,
    tag: STUDIO_COPY.popular,
    items: [
      { icon: 'icon-heart-inf', label: '1h' },
      { icon: 'icon-booster-wand', label: 'x1' },
      { icon: 'icon-gift', label: 'x1' },
    ],
  },
  {
    id: 'no-ads-bundle',
    title: 'AD-FREE PACK',
    price: '$6.99',
    coins: 1500,
    items: [
      { icon: 'icon-no-ads', label: 'NO ADS' },
      { icon: 'icon-heart-inf', label: '2h' },
    ],
  },
];

const DEFAULT_PACKS: ReadonlyArray<StudioShopPack> = [
  { id: 'coins-500', coins: 500, price: '$0.99', art: 'coins-small' },
  { id: 'coins-1200', coins: 1200, price: '$1.99', art: 'coins-small' },
  { id: 'coins-2500', coins: 2500, price: '$3.99', art: 'coins-medium', tag: STUDIO_COPY.popular },
  { id: 'coins-5000', coins: 5000, price: '$6.99', art: 'coins-large' },
  { id: 'coins-12000', coins: 12000, price: '$12.99', art: 'coins-large' },
  { id: 'coins-25000', coins: 25000, price: '$19.99', art: 'coins-chest', tag: STUDIO_COPY.bestValue },
];

/** Clean, uncluttered Studio Shop screen (Can, seqs 688660 & 688670):
 *  Featured bundle carousel on top + 3 or 6 gold coin packs in a crisp Royal Blue & Gold grid. */
export class StudioShop extends PIXI.Container {
  public onBuyBundle: (bundleId: string) => void = () => {};
  public onBuyPack: (packId: string) => void = () => {};
  private readonly backdrop: Backdrop;
  private readonly ribbon = new StudioRibbonView('royal');
  private readonly headerTitle = studioText(STUDIO_COPY.shop, 28, STUDIO_KIT.goldShine);
  private readonly bundleLayer = new PIXI.Container();
  private readonly dotsLayer = new PIXI.Container();
  private readonly packsLayer = new PIXI.Container();
  private readonly bundles: ReadonlyArray<StudioShopBundle>;
  private readonly packs: ReadonlyArray<StudioShopPack>;
  private bundleIndex = 0;
  private bundleRect = { x: 16, y: 128, w: 358, h: 156 };
  private lastLayoutKey = '';

  public constructor(private readonly options: StudioShopOptions = {}) {
    super();
    this.label = 'studio-shop';
    this.backdrop = new Backdrop(options.backdrop);
    this.bundles = options.bundles ?? DEFAULT_BUNDLES;
    const rawPacks = options.packs ?? DEFAULT_PACKS;
    this.packs = options.packCount === 3 ? rawPacks.slice(0, 3) : rawPacks.slice(0, 6);
    this.addChild(this.backdrop, this.ribbon, this.headerTitle, this.bundleLayer, this.dotsLayer, this.packsLayer);
  }

  public selectBundle(index: number): void {
    if (!this.bundles.length) return;
    const next = ((index % this.bundles.length) + this.bundles.length) % this.bundles.length;
    if (next === this.bundleIndex) return;
    this.bundleIndex = next;
    const { x, y, w, h } = this.bundleRect;
    this.rebuildBundleCard(x, y, w, h);
    this.rebuildDots(x + w / 2, y + h + 12);
  }

  public resize(width: number, height: number, contentBottom: number, insets: StudioInsets = {}): void {
    const topInset = insets.top ?? 0;
    const key = `${width}:${height}:${contentBottom}:${topInset}`;
    if (key === this.lastLayoutKey) return;
    this.lastLayoutKey = key;

    this.backdrop.resize(width, height);
    const padX = 16;
    const topBase = topInset + (this.options.topHudHeight ?? 74);
    const cx = width / 2;

    this.ribbon.setLayout(cx, topBase + 20, Math.min(200, width * 0.52), 46);
    this.headerTitle.position.set(cx, topBase + 19);

    const cardW = Math.min(358, width - padX * 2);
    const cardX = cx - cardW / 2;
    let gridTop = topBase + 54;

    if (this.bundles.length > 0) {
      const cardH = Math.min(162, Math.max(136, (contentBottom - topBase) * 0.255));
      const cardY = topBase + 54;
      this.bundleRect = { x: cardX, y: cardY, w: cardW, h: cardH };
      this.rebuildBundleCard(cardX, cardY, cardW, cardH);
      this.rebuildDots(cx, cardY + cardH + 12);
      gridTop = cardY + cardH + 26;
    } else {
      clearLayer(this.bundleLayer);
      clearLayer(this.dotsLayer);
    }

    // 2. Gold Coin Packs Grid (3 cols x 1 or 2 rows)
    const gridBottom = contentBottom - 12;
    this.rebuildPacksGrid(cardX, gridTop, cardW, Math.max(150, gridBottom - gridTop));
  }

  private rebuildBundleCard(x: number, y: number, w: number, h: number): void {
    clearLayer(this.bundleLayer);
    const bundle = this.bundles[this.bundleIndex];
    if (!bundle) return;
    const card = buildOfferCard({
      w,
      h,
      coins: bundle.coins,
      coinArt: 'coins-chest',
      price: bundle.price,
      items: bundle.items,
      title: bundle.title,
      tag: bundle.tag ? { text: bundle.tag, width: 84, align: 'right' } : undefined,
      onBuy: () => this.onBuyBundle(bundle.id),
    });
    card.position.set(x, y);
    this.bundleLayer.addChild(card);
  }

  private rebuildDots(cx: number, y: number): void {
    clearLayer(this.dotsLayer);
    if (this.bundles.length <= 1) return;
    const gap = 18;
    const startX = cx - ((this.bundles.length - 1) * gap) / 2;
    this.bundles.forEach((_, idx) => {
      const active = idx === this.bundleIndex;
      const dot = new PIXI.Graphics()
        .circle(0, 0, active ? 5.5 : 4)
        .fill(active ? STUDIO_KIT.gold : STUDIO_KIT.navyDeep)
        .stroke({ width: 1.5, color: active ? STUDIO_KIT.goldShine : STUDIO_KIT.sky });
      dot.position.set(startX + idx * gap, y);
      wireStudioPress(dot, new PIXI.Circle(0, 0, 14), () => this.selectBundle(idx), 0.9);
      this.dotsLayer.addChild(dot);
    });
  }

  private rebuildPacksGrid(x: number, y: number, w: number, h: number): void {
    clearLayer(this.packsLayer);
    const cols = 3;
    const rows = Math.ceil(this.packs.length / cols);
    const gapX = 10, gapY = 12;
    const cellW = (w - gapX * (cols - 1)) / cols;
    const cellH = Math.min(184, (h - gapY * (rows - 1)) / rows);

    this.packs.forEach((pack, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = x + col * (cellW + gapX);
      const cy = y + row * (cellH + gapY);

      const panel = new StudioPanelView();
      panel.setRect(cx, cy, cellW, cellH);
      this.packsLayer.addChild(panel);

      if (pack.tag) {
        const tag = buildTagBadge(pack.tag, Math.min(cellW - 10, 78), 18, 9.5, 1.5);
        tag.position.set(cx + cellW / 2, cy + 1);
        this.packsLayer.addChild(tag);
      }

      const amount = studioText(pack.coins.toLocaleString('en-US'), Math.min(17, cellW * 0.16), STUDIO_KIT.goldShine);
      amount.position.set(cx + cellW / 2, cy + 30);
      this.packsLayer.addChild(amount);

      const artSize = Math.min(cellW * 0.68, cellH * 0.41);
      const pile = studioSprite(pack.art, artSize, artSize);
      if (pile) {
        pile.position.set(cx + cellW / 2, cy + cellH * 0.54);
        this.packsLayer.addChild(pile);
      }

      const btn = new StudioButton(pack.price, 'green', { width: Math.min(cellW - 22, 92), height: 34 }, { fontSize: 15 });
      btn.position.set(cx + cellW / 2, cy + cellH - 27);
      btn.onPress = () => this.onBuyPack(pack.id);
      this.packsLayer.addChild(btn);
    });
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onBuyBundle = this.onBuyPack = () => {};
    super.destroy(options ?? { children: true });
  }
}

export type StudioResultMode = 'win' | 'fail';
export interface StudioResultSlots {
  /** Win: optional custom coin icon. Fail: optional custom price coin icon. */
  coin?: PIXI.Container;
  /** Win: optional custom central coin-pile graphic (defaults to `coins-large`). */
  coinPile?: PIXI.Container;
  /** Fail: optional custom broken-heart or loss art (defaults to `icon-broken-heart`). */
  loss?: PIXI.Container;
  /** Optional custom video icon on rewarded-ad buttons (defaults to `icon-ad`). */
  adIcon?: PIXI.Container;
}
export interface StudioResultOptions {
  stars?: 0 | 1 | 2 | 3;
  reward?: number;
  /** Win primary button text (defaults to `"CLAIM"`). */
  claimLabel?: string;
  /** Fail header title (defaults to `"Out of Space"`). */
  failTitle?: string;
  /** Fail subtitle (defaults to `"Clear and keep playing"`). */
  failSubtitle?: string;
  /** Fail: what the coin revive costs, e.g. `{ label: '900', price: 900, badge: 'x3' }`. */
  continueOffer?: { label?: string; price: number; badge?: string };
  /** Fail: rewarded-ad continue button text (always explicitly labelled as an ad, never "FREE"). */
  watchAdLabel?: string;
  watchAdBadge?: string;
  /** Fail: false hides the bottom Fail-Proof Offer banner. */
  failProofOffer?: false | { coins: number; price: string; title?: string };
  /** Fail: false hides "Hold to See Board". */
  showHoldToSeeBoard?: boolean;
  /** Fail: true shows "You will lose a life" when no custom subtitle is given; defaults to "Clear and keep playing". */
  lives?: boolean;
  /** Fail: show a red Give Up button inside the card (default false when Fail-Proof Offer is shown; close `X` always available). */
  showGiveUp?: boolean;
}

interface FlyingCoin {
  sprite: PIXI.Sprite;
  startX: number; startY: number;
  ctrlX: number; ctrlY: number;
  endX: number; endY: number;
  delay: number;
  duration: number;
  elapsed: number;
  done: boolean;
}

/** The end card over the game:
 *  - Win: darker backdrop, "Perfect!" header, 3 glossy stars, LARGE gold coin pile in center (no board preview)
 *    with built-in coin-fly animation (`playCoinFlyTo`), Claim + "Watch ad: x2".
 *  - Fail (adapted from m_g3n5kwi8): "Out of Space", broken heart, coin revive + rewarded-ad continue,
 *    "Hold to See Board" peek, and compact Fail-Proof Offer banner. */
export class StudioResultCard extends PIXI.Container {
  public onContinue: () => void = () => {};
  public onDouble: () => void = () => {};
  public onBuyMoves: () => void = () => {};
  public onWatchAdContinue: () => void = () => {};
  public onBuyOffer: () => void = () => {};
  public onGiveUp: () => void = () => {};
  public onClose: () => void = () => {};

  private readonly scrim = new PIXI.Graphics();
  private readonly modalGroup = new PIXI.Container();
  private readonly glow = new PIXI.Graphics();
  private readonly card = new StudioPanelView();
  private readonly ribbon: StudioRibbonView;
  private readonly title: PIXI.Text;
  private readonly body = new PIXI.Container();
  private readonly buttons: StudioButton[] = [];
  private readonly coinFlyLayer = new PIXI.Container();
  private readonly flyingCoins: FlyingCoin[] = [];
  private coinFlyDone?: () => void;
  private close?: StudioCloseButton;
  private holdBar?: PIXI.Container;
  private offerBanner?: PIXI.Container;
  private coinOriginLocal = new PIXI.Point();
  private readonly stars: PIXI.Container[] = [];
  private subtitleText?: PIXI.Text;
  private lossView?: PIXI.Container;
  private winPileView?: PIXI.Container;

  public constructor(
    public readonly mode: StudioResultMode,
    private readonly slots: StudioResultSlots = {},
    private readonly options: StudioResultOptions = {},
  ) {
    super();
    this.label = `studio-${mode}`;
    const win = mode === 'win';
    this.ribbon = new StudioRibbonView(win ? 'royal' : 'red');
    const heading = win ? STUDIO_COPY.win : (options.failTitle ?? STUDIO_COPY.outOfSpace);
    this.title = studioText(heading, win ? 44 : 32, win ? STUDIO_KIT.goldShine : STUDIO_KIT.text);
    this.scrim.eventMode = 'static'; // swallows taps on the game behind
    this.modalGroup.addChild(this.glow, this.card, this.ribbon, this.title, this.body);
    this.addChild(this.scrim, this.modalGroup, this.coinFlyLayer);
    if (win) this.buildWin(); else this.buildFail();
  }

  private button(
    label: string,
    kind: 'green' | 'red' | 'blue' | 'purple',
    press: () => void,
    opts?: { icon?: PIXI.Container; badge?: string; width?: number; height?: number },
  ): void {
    const b = new StudioButton(label, kind, { width: opts?.width ?? 236, height: opts?.height ?? 58 }, {
      icon: opts?.icon,
      badge: opts?.badge,
    });
    b.onPress = press;
    this.buttons.push(b);
    this.modalGroup.addChild(b);
  }

  private buildWin(): void {
    const stars = this.options.stars ?? 3;
    for (let i = 0; i < 3; i++) {
      const filled = i < stars;
      const node: PIXI.Container = studioSprite(filled ? 'icon-star' : 'icon-star-empty', 70, 70)
        ?? new PIXI.Graphics()
          .star(0, 0, 5, 32, 15).fill(filled ? STUDIO_KIT.gold : STUDIO_KIT.navy)
          .stroke({ width: 4, color: STUDIO_KIT.goldEdge });
      this.stars.push(node);
      this.body.addChild(node);
    }

    // Large gold coin pile in the center (no board preview) ready for coin-fly on Claim
    const pileWrap = new PIXI.Container();
    pileWrap.label = 'win-coin-pile';
    const pileArt = this.slots.coinPile ?? studioSprite('coins-large', 184, 134);
    if (pileArt) {
      pileArt.position.set(0, -10);
      pileWrap.addChild(pileArt);
    }
    const rewardPill = buildRewardPill(this.options.reward ?? 150, 168, 44, 28, this.slots.coin);
    rewardPill.position.set(0, 54);
    pileWrap.addChild(rewardPill);
    this.winPileView = pileWrap;
    this.body.addChild(pileWrap);

    this.button(this.options.claimLabel ?? STUDIO_COPY.claim, 'green', () => this.onContinue());
    const adIcon = this.slots.adIcon ?? studioSprite('icon-ad', 30, 30) ?? undefined;
    this.button(STUDIO_COPY.watchAdDouble, 'blue', () => this.onDouble(), { icon: adIcon });
  }

  private buildFail(): void {
    const loss = this.slots.loss ?? studioSprite('icon-broken-heart', 108, 108);
    if (loss) {
      this.lossView = loss;
      this.body.addChild(loss);
    }
    const subtitle = this.options.failSubtitle
      ?? (this.options.lives === true ? STUDIO_COPY.loseLife : STUDIO_COPY.clearAndContinue);
    this.subtitleText = studioText(subtitle, 19, STUDIO_KIT.rim);
    this.body.addChild(this.subtitleText);

    const offer = this.options.continueOffer ?? { price: 900, badge: 'x3' };
    const coinIcon = this.slots.coin ?? studioSprite('icon-coin', 30, 30) ?? undefined;
    const coinLabel = offer.label ? `${offer.label}  ${offer.price}` : String(offer.price);
    this.button(coinLabel, 'green', () => this.onBuyMoves(), { icon: coinIcon, badge: offer.badge });

    const adIcon = this.slots.adIcon ?? studioSprite('icon-ad', 28, 28) ?? undefined;
    this.button(
      this.options.watchAdLabel ?? STUDIO_COPY.watchAdContinue,
      'purple',
      () => this.onWatchAdContinue(),
      { icon: adIcon, badge: this.options.watchAdBadge ?? 'x3' },
    );

    if (this.options.showGiveUp) {
      this.button(STUDIO_COPY.giveUp, 'red', () => this.onGiveUp(), { height: 50 });
    }

    const close = this.close = new StudioCloseButton(44);
    close.onPress = () => this.onClose();
    this.modalGroup.addChild(close);

    if (this.options.showHoldToSeeBoard !== false) {
      this.holdBar = this.buildHoldToSeeBoard();
      this.addChild(this.holdBar);
    }

    if (this.options.failProofOffer !== false) {
      const cfg = this.options.failProofOffer ?? { coins: 1000, price: '$2.99', title: STUDIO_COPY.failProofOffer };
      this.offerBanner = this.buildFailProofOffer(cfg.coins, cfg.price, cfg.title ?? STUDIO_COPY.failProofOffer);
      this.modalGroup.addChild(this.offerBanner);
    }
  }

  private buildHoldToSeeBoard(): PIXI.Container {
    const wrap = new PIXI.Container();
    wrap.label = 'hold-to-see-board';
    const text = studioText(STUDIO_COPY.holdToSeeBoard, 20, STUDIO_KIT.text);
    wrap.addChild(text);
    wrap.eventMode = 'static';
    wrap.cursor = 'pointer';
    wrap.hitArea = new PIXI.Rectangle(-130, -22, 260, 44);
    const peek = () => { this.modalGroup.alpha = 0.08; this.scrim.alpha = 0.06; };
    const restore = () => { this.modalGroup.alpha = 1; this.scrim.alpha = 1; };
    wrap.on('pointerdown', peek);
    wrap.on('pointerup', restore);
    wrap.on('pointerupoutside', restore);
    wrap.on('pointercancel', restore);
    return wrap;
  }

  private buildFailProofOffer(coins: number, price: string, title: string): PIXI.Container {
    const w = 326, h = 118;
    const wrap = new PIXI.Container();
    wrap.label = 'fail-proof-offer';
    const card = buildOfferCard({
      w,
      h,
      coins,
      coinArt: 'coins-medium',
      price,
      tag: { text: title, width: 148, align: 'center' },
      items: [
        { icon: 'icon-heart-inf', label: '1h' },
        { icon: 'icon-booster-magnet', label: 'x1' },
        { icon: 'icon-booster-wand', label: 'x1' },
      ],
      onBuy: () => this.onBuyOffer(),
    });
    card.position.set(-w / 2, -h / 2);
    wrap.addChild(card);
    return wrap;
  }

  /** Returns the central Win coin pile's global coordinates (launch point for coin-fly animations). */
  public getCoinOriginGlobal(out = new PIXI.Point()): PIXI.Point {
    return this.modalGroup.toGlobal(this.coinOriginLocal, out);
  }

  /** Launches glossy `icon-coin` sprites from the Win coin pile arcing cleanly to `targetGlobal` (the Coins HUD). */
  public playCoinFlyTo(targetGlobal: PIXI.Point, onArrive?: () => void, count = 10): void {
    this.coinFlyDone = onArrive;
    const localStart = this.coinFlyLayer.toLocal(this.getCoinOriginGlobal());
    const localEnd = this.coinFlyLayer.toLocal(targetGlobal);
    if (!studioTexture('icon-coin')) {
      this.coinFlyDone = undefined;
      onArrive?.();
      return;
    }
    for (let i = 0; i < count; i++) {
      const sprite = studioSprite('icon-coin', 30, 30)!;
      const spreadX = (Math.random() - 0.5) * 86;
      const spreadY = (Math.random() - 0.5) * 44;
      sprite.position.set(localStart.x + spreadX, localStart.y + spreadY);
      sprite.visible = false;
      this.coinFlyLayer.addChild(sprite);
      const midX = (localStart.x + localEnd.x) / 2 + (Math.random() - 0.5) * 140;
      const midY = Math.min(localStart.y, localEnd.y) - 60 - Math.random() * 60;
      this.flyingCoins.push({
        sprite,
        startX: sprite.x, startY: sprite.y,
        ctrlX: midX, ctrlY: midY,
        endX: localEnd.x, endY: localEnd.y,
        delay: i * 0.045,
        duration: 0.52 + Math.random() * 0.14,
        elapsed: 0,
        done: false,
      });
    }
  }

  /** Call once per frame with delta seconds (`dt`) to step any active coin-fly animation. */
  public update(dt: number): void {
    if (!this.flyingCoins.length) return;
    let remaining = 0;
    for (const c of this.flyingCoins) {
      if (c.done) continue;
      c.elapsed += dt;
      if (c.elapsed < c.delay) { remaining++; continue; }
      c.sprite.visible = true;
      const t = Math.min(1, (c.elapsed - c.delay) / c.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const inv = 1 - ease;
      c.sprite.x = inv * inv * c.startX + 2 * inv * ease * c.ctrlX + ease * ease * c.endX;
      c.sprite.y = inv * inv * c.startY + 2 * inv * ease * c.ctrlY + ease * ease * c.endY;
      c.sprite.alpha = t > 0.85 ? (1 - t) / 0.15 : 1;
      if (t >= 1) {
        c.done = true;
        c.sprite.destroy();
      } else {
        remaining++;
      }
    }
    if (remaining === 0) {
      this.flyingCoins.length = 0;
      const cb = this.coinFlyDone;
      this.coinFlyDone = undefined;
      cb?.();
    }
  }

  public resize(width: number, height: number): void {
    const win = this.mode === 'win';
    // Darker backdrop scrim on Win (Can, seqs 688660 & 688670) and Fail so modal art pops
    this.scrim.clear().rect(0, 0, width, height).fill({ color: 0x040b24, alpha: win ? 0.76 : 0.72 });
    const cw = Math.min(336, width - 38);
    const hasOffer = !win && Boolean(this.offerBanner);
    const ch = win ? 482 : (this.options.showGiveUp ? 430 : 400);
    const cx = width / 2;

    const ribbonOverhang = win ? 34 : 30;
    const offerOffsetY = this.holdBar ? 124 : 76;
    const belowCard = hasOffer ? (offerOffsetY + 62) : (this.holdBar ? 54 : 0);
    const naturalSpan = ribbonOverhang + ch + belowCard;
    const stackScale = Math.min(1, (height - 32) / Math.max(1, naturalSpan));

    const minTop = 16 + ribbonOverhang * stackScale;
    const maxTop = height - 16 - (ch + belowCard) * stackScale;
    const preferredTop = hasOffer
      ? Math.max(44, height * 0.40 - ch / 2)
      : (height - ch * stackScale) / 2 + 12 * stackScale;
    const top = Math.min(Math.max(minTop, preferredTop), Math.max(minTop, maxTop));

    // Scale the entire modal stack uniformly when a short viewport (e.g. 375x568) cannot hold card + peek + offer at 1:1
    this.modalGroup.pivot.set(cx, top);
    this.modalGroup.position.set(cx, top);
    this.modalGroup.scale.set(stackScale);

    if (win) {
      const r = Math.max(cw, ch) * 0.72;
      this.glow.clear().circle(cx, top + 215, r).fill(studioGradients().winGlow);
    }

    this.card.setRect(cx - cw / 2, top, cw, ch);
    const band = cw * (win ? 0.8 : 0.76);
    this.ribbon.setLayout(cx, top + 6, band, win ? 68 : 56);
    this.title.position.set(cx, top + 3);
    this.title.scale.set(1);
    this.title.scale.set(Math.min(1, (band - 28) / Math.max(1, this.title.width)));

    let y = top + (win ? 104 : 108);
    if (this.stars.length) {
      this.stars.forEach((star, i) => {
        const size = i === 1 ? 82 : 67;
        fit(star, size, size);
        star.position.set(cx + (i - 1) * 76, y + (i === 1 ? -14 : 0));
      });
      y += 108;
    }
    if (this.winPileView) {
      this.winPileView.position.set(cx, y + 6);
      this.coinOriginLocal.set(cx, y - 4);
      y += 104;
    }
    if (this.lossView) {
      fit(this.lossView, 108, 108);
      this.lossView.position.set(cx, y + 4);
      y += 74;
    }
    if (this.subtitleText) {
      this.subtitleText.position.set(cx, y);
      y += 42;
    }

    const btnGap = 68;
    let by = Math.max(y + 10, top + ch - 30 - this.buttons.length * btnGap);
    for (const b of this.buttons) {
      b.position.set(cx, by + 29);
      by += btnGap;
    }

    this.close?.position.set(cx + cw / 2 - 4, top - 16);

    if (this.holdBar) {
      this.holdBar.scale.set(stackScale);
      this.holdBar.position.set(cx, top + (ch + 30) * stackScale);
    }
    if (this.offerBanner) {
      const offerScale = Math.min(1, (width - 28) / (326 * stackScale));
      this.offerBanner.scale.set(offerScale);
      this.offerBanner.position.set(cx, top + ch + offerOffsetY);
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    for (const k of ['onContinue', 'onDouble', 'onBuyMoves', 'onWatchAdContinue', 'onBuyOffer', 'onGiveUp', 'onClose'] as const) {
      this[k] = () => {};
    }
    this.coinFlyDone = undefined;
    this.flyingCoins.length = 0;
    super.destroy(options ?? { children: true });
  }
}

export interface StudioNoAdsOptions {
  price?: string;
  title?: string;
  bullets?: readonly [string, string];
  hero?: PIXI.Container;
}

/** No ADS modal adapted from Can's reference `m_qtbqjiw6` in Royal Blue & Gold:
 *  Curved "No ADS" header, cozy retro TV hero (`no-ads-hero`), two crisp benefit rows, glossy green buy button. */
export class StudioNoAdsModal extends PIXI.Container {
  public onPurchase: () => void = () => {};
  public onClose: () => void = () => {};

  private readonly scrim = new PIXI.Graphics();
  private readonly card = new StudioPanelView();
  private readonly ribbon = new StudioRibbonView('royal');
  private readonly title: PIXI.Text;
  private readonly close = new StudioCloseButton(44);
  private readonly heroFrame = new PIXI.Graphics();
  private readonly heroArt?: PIXI.Container;
  private readonly infoBox = new PIXI.Container();
  private readonly buyBtn: StudioButton;

  public constructor(options: StudioNoAdsOptions = {}) {
    super();
    this.label = 'studio-no-ads';
    this.scrim.eventMode = 'static';
    this.title = studioText(options.title ?? STUDIO_COPY.noAdsTitle, 38, STUDIO_KIT.rim);
    this.heroArt = options.hero ?? studioSprite('no-ads-hero', 240, 224) ?? undefined;
    this.buyBtn = new StudioButton(options.price ?? '$4.99', 'green', { width: 214, height: 60 }, { fontSize: 26 });
    this.buyBtn.onPress = () => this.onPurchase();
    this.close.onPress = () => this.onClose();

    this.buildInfoBox(options.bullets ?? [STUDIO_COPY.removeForcedAds, STUDIO_COPY.keepRewardedAds]);

    this.addChild(this.scrim, this.card, this.heroFrame);
    if (this.heroArt) this.addChild(this.heroArt);
    this.addChild(this.infoBox, this.buyBtn, this.ribbon, this.title, this.close);
  }

  private buildInfoBox(bullets: readonly [string, string]): void {
    const w = 286, h = 98;
    const bg = new PIXI.Graphics()
      .roundRect(-w / 2, -h / 2, w, h, 14)
      .fill({ color: STUDIO_KIT.navyDeep, alpha: 0.86 })
      .stroke({ width: 2, color: STUDIO_KIT.gold, alpha: 0.8 });
    this.infoBox.addChild(bg);

    const rows: ReadonlyArray<{ icon: StudioAssetKey; text: string; y: number }> = [
      { icon: 'icon-no-ads', text: bullets[0], y: -22 },
      { icon: 'icon-ad', text: bullets[1], y: 22 },
    ];
    for (const row of rows) {
      const ico = studioSprite(row.icon, 32, 32);
      if (ico) {
        ico.position.set(-w / 2 + 28, row.y);
        this.infoBox.addChild(ico);
      }
      const txt = studioText(row.text, 15.5, STUDIO_KIT.text);
      txt.anchor.set(0, 0.5);
      txt.position.set(-w / 2 + 54, row.y);
      const maxW = w - 66;
      if (txt.width > maxW) txt.scale.set(maxW / txt.width);
      this.infoBox.addChild(txt);
    }
  }

  public resize(width: number, height: number): void {
    this.scrim.clear().rect(0, 0, width, height).fill({ color: 0x040b24, alpha: 0.76 });
    const cw = Math.min(336, width - 38), ch = 508, cx = width / 2, cy = height / 2 + 12;
    const top = cy - ch / 2;

    this.card.setRect(cx - cw / 2, top, cw, ch);
    this.ribbon.setLayout(cx, top + 8, cw * 0.74, 62);
    this.title.position.set(cx, top + 5);
    this.close.position.set(cx + cw / 2 - 4, top - 14);

    // Cozy framed backdrop behind the retro No-ADS TV hero (cleanly inset inside the ornate gold border)
    const fw = cw - 58, fh = 216, fy = top + 64;
    this.heroFrame.clear()
      .roundRect(cx - fw / 2, fy, fw, fh, 18)
      .fill({ color: STUDIO_KIT.navyDeep, alpha: 0.62 })
      .stroke({ width: 2.5, color: STUDIO_KIT.sky, alpha: 0.7 });

    if (this.heroArt) {
      fit(this.heroArt, fw - 16, fh - 12);
      this.heroArt.position.set(cx, fy + fh / 2);
    }

    this.infoBox.scale.set(Math.min(1, fw / 286));
    this.infoBox.position.set(cx, fy + fh + 62);
    this.buyBtn.position.set(cx, top + ch - 52);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onPurchase = this.onClose = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
