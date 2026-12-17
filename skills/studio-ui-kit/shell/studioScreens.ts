// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** The kit's four screens: Splash, Lobby, Win and Fail (approved concept m_rys3xgrp).
 *
 * These classes are the LOOK only. Flow, asset progress easing, transitions, counters and the bar's
 * behaviour stay in their templates (shell-splash, shell-spine, ui-currency-chip, shell-bottom-nav).
 * Every slot is game-owned art centred on (0, 0): a logo, a backdrop, an avatar, a coin icon. Leave one out
 * and the kit's royal backdrop shows. Coordinates are viewport CSS pixels; call resize on every layout change.
 */
import * as PIXI from 'pixi.js';
import { StudioRewardSparkle } from './rewardSparkle.js';
import {
  STUDIO_COPY, STUDIO_KIT, StudioButton,
  bundleCardMetrics, paintStudioBackdrop, paintStudioBundleCard, paintStudioBundleRibbon,
  paintStudioPanel, paintStudioRibbon, resolveBundleTheme, studioBundleGradients, studioText,
  type StudioBundleThemeInput, type StudioButtonKind,
} from './studioKitTheme.js';

export interface StudioInsets { top?: number; bottom?: number }

/** Scales `art` to fit a box `w` x `h` around its centre. */
function fit(art: PIXI.Container, w: number, h: number): void {
  art.scale.set(1);
  const b = art.getLocalBounds();
  art.scale.set(Math.min(w / Math.max(1, b.width), h / Math.max(1, b.height)));
}

/** Scales `text` down to fit within `maxW` CSS pixels without enlarging past 1x. */
function fitText(text: PIXI.Text, maxW: number): void {
  text.scale.set(1);
  text.scale.set(Math.min(1, maxW / Math.max(1, text.width)));
}

/** Backdrop: the kit gradient, with the game's own backdrop art (cover-fit) over it when given. */
class Backdrop extends PIXI.Container {
  private readonly g = new PIXI.Graphics();
  public constructor(private readonly art?: PIXI.Container) {
    super();
    this.addChild(this.g);
    if (art) this.addChild(art);
  }
  public resize(width: number, height: number): void {
    paintStudioBackdrop(this.g, width, height);
    if (!this.art) return;
    this.art.scale.set(1);
    const b = this.art.getLocalBounds();
    this.art.scale.set(Math.max(width / Math.max(1, b.width), height / Math.max(1, b.height)));
    this.art.position.set(width / 2, height / 2);
  }
}

export interface StudioSplashSlots { logo?: PIXI.Container; backdrop?: PIXI.Container }

/** Splash: the game's logo big in the upper half, "Loading..." and a gold bar near the bottom. */
export class StudioSplash extends PIXI.Container {
  private readonly backdrop: Backdrop;
  private readonly track = new PIXI.Graphics();
  private readonly fill = new PIXI.Graphics();
  private readonly caption = studioText(STUDIO_COPY.loading, 22);
  private progress = 0;
  private barBox = { x: 0, y: 0, w: 0, h: 22 };
  public constructor(private readonly slots: StudioSplashSlots = {}) {
    super();
    this.label = 'studio-splash';
    this.backdrop = new Backdrop(slots.backdrop);
    this.addChild(this.backdrop, this.track, this.fill, this.caption);
    if (slots.logo) this.addChild(slots.logo);
  }
  public resize(width: number, height: number, insets: StudioInsets = {}): void {
    this.backdrop.resize(width, height);
    if (this.slots.logo) {
      fit(this.slots.logo, width * 0.72, height * 0.36);
      this.slots.logo.position.set(width / 2, height * 0.4);
    }
    const w = Math.min(320, width * 0.68), y = height - (insets.bottom ?? 0) - 110;
    this.barBox = { x: (width - w) / 2, y, w, h: 22 };
    this.caption.position.set(width / 2, y - 26);
    this.track.clear().roundRect(this.barBox.x - 4, y - 4, w + 8, 30, 15).fill(STUDIO_KIT.goldDeep)
      .roundRect(this.barBox.x, y, w, 22, 11).fill(STUDIO_KIT.navy);
    this.setProgress(this.progress);
  }
  /** `shown` is 0-1: the eased value from the splash template, never a fake timer. */
  public setProgress(shown: number): void {
    this.progress = Math.min(1, Math.max(0, shown));
    const { x, y, w, h } = this.barBox;
    const fw = Math.max(h, w * this.progress);
    this.fill.clear().roundRect(x, y, fw, h, h / 2).fill(STUDIO_KIT.gold)
      .roundRect(x + 4, y + 3, fw - 8, h * 0.35, h * 0.2).fill({ color: 0xffffff, alpha: 0.45 });
    this.fill.visible = this.progress > 0;
  }
}

export interface StudioLobbySlots { avatar?: PIXI.Container; backdrop?: PIXI.Container; levelArt?: PIXI.Container }

/** Lobby: avatar top-left, lives and coins chips beside it, the level card and PLAY above the bottom bar.
 *  Mount the template:ui-currency-chip counters at `chipSlots`; pass the bar's `contentBottom` to resize. */
export class StudioLobby extends PIXI.Container {
  public onPlay: () => void = () => {};
  public readonly chipSlots = { lives: new PIXI.Point(), coins: new PIXI.Point() };
  private readonly backdrop: Backdrop;
  private readonly ring = new PIXI.Graphics();
  private readonly card = new PIXI.Graphics();
  private readonly ribbon = new PIXI.Graphics();
  private readonly levelText = studioText('', 26);
  private readonly play = new StudioButton(STUDIO_COPY.play, 'green', { width: 210, height: 82 });
  public constructor(private readonly slots: StudioLobbySlots = {}, level = 1) {
    super();
    this.label = 'studio-lobby';
    this.backdrop = new Backdrop(slots.backdrop);
    this.addChild(this.backdrop, this.card, this.ribbon, this.levelText, this.play, this.ring);
    if (slots.levelArt) this.addChild(slots.levelArt);
    if (slots.avatar) this.addChild(slots.avatar);
    this.play.onPress = () => this.onPlay();
    this.setLevel(level);
  }
  public setLevel(level: number): void { this.levelText.text = `${STUDIO_COPY.level} ${level}`; }
  /** `contentBottom` is the bottom bar's `nav.contentBottom` (or the screen bottom when the bar is hidden). */
  public resize(width: number, height: number, contentBottom: number, insets: StudioInsets = {}): void {
    this.backdrop.resize(width, height);
    const top = (insets.top ?? 0) + 14, r = 32;
    this.ring.clear();
    if (this.slots.avatar) {
      this.ring.circle(16 + r, top + r, r).fill(STUDIO_KIT.navy).stroke({ width: 5, color: STUDIO_KIT.gold });
      fit(this.slots.avatar, r * 1.6, r * 1.6);
      this.slots.avatar.position.set(16 + r, top + r);
    }
    const chipX = 16 + 2 * r + 14;
    this.chipSlots.lives.set(chipX, top + r);
    this.chipSlots.coins.set(chipX + (width - chipX) / 2, top + r);
    const cw = Math.min(330, width - 48), ch = 170, cx = width / 2;
    const playY = contentBottom - 70, cardY = Math.min(playY - 70 - ch, (top + 2 * r + playY) / 2 - ch / 2);
    paintStudioPanel(this.card, cx - cw / 2, cardY, cw, ch);
    paintStudioRibbon(this.ribbon, cx, cardY, Math.min(190, cw * 0.6), 40);
    this.levelText.position.set(cx, cardY - 2);
    if (this.slots.levelArt) {
      fit(this.slots.levelArt, cw - 40, ch - 50);
      this.slots.levelArt.position.set(cx, cardY + ch / 2 + 8);
    }
    this.play.position.set(cx, playY);
  }
}

export type StudioResultMode = 'win' | 'fail';
export interface StudioResultSlots {
  /** Win: the reward's coin icon. Fail: the price's coin icon. About 34 px. */
  coin?: PIXI.Container;
  /** Fail: the game's broken-heart or lost-item art, about 110 px. */
  loss?: PIXI.Container;
  /** The video icon on the "Watch ad: x2" button, about 26 px. */
  adIcon?: PIXI.Container;
}
export interface StudioResultOptions {
  stars?: 0 | 1 | 2 | 3;
  reward?: number;
  /** Fail: what the extra moves cost, for example { label: '+5 Moves', price: 900 }. */
  continueOffer?: { label: string; price: number };
  /** Fail: false for a game with no lives; hides "You will lose a life". */
  lives?: boolean;
  /** Win: false hides "Watch ad: x2" at first. Cube Land offers it from level 11 while a rewarded ad is ready;
   *  keep it live with `bindDoubleOffer`. */
  doubleOffer?: boolean;
}

/** The end card over the game: "Perfect!" on a win, "Out of Moves" on a fail. Win buttons: Continue and
 *  "Watch ad: x2" (an ad is always labelled as one). Fail buttons: the extra-moves offer and Give Up, plus ×.
 *  Earned stars and the reward coin twinkle (studio-effects rewardSparkle.ts): call update(dt) every frame. */
export class StudioResultCard extends PIXI.Container {
  public onContinue: () => void = () => {};
  public onDouble: () => void = () => {};
  public onBuyMoves: () => void = () => {};
  public onGiveUp: () => void = () => {};
  public onClose: () => void = () => {};
  private readonly scrim = new PIXI.Graphics();
  private readonly glow = new PIXI.Graphics();
  private readonly card = new PIXI.Graphics();
  private readonly ribbon = new PIXI.Graphics();
  private readonly title: PIXI.Text;
  private readonly body = new PIXI.Container();
  private readonly buttons: StudioButton[] = [];
  private readonly sparkleLayer = new PIXI.Container();
  private readonly sparkles: { fx: StudioRewardSparkle; on: PIXI.Container }[] = [];
  private glowFill: PIXI.FillGradient | null = null;
  private close?: PIXI.Graphics;
  private double?: StudioButton;
  private unwatchDouble?: () => void;
  private size?: { width: number; height: number };
  public constructor(public readonly mode: StudioResultMode, private readonly slots: StudioResultSlots = {}, private readonly options: StudioResultOptions = {}) {
    super();
    this.label = `studio-${mode}`;
    this.title = studioText(mode === 'win' ? STUDIO_COPY.win : STUDIO_COPY.fail, mode === 'win' ? 48 : 34, mode === 'win' ? STUDIO_KIT.gold : STUDIO_KIT.text);
    this.scrim.eventMode = 'static'; // swallows taps on the game behind
    this.addChild(this.scrim, this.glow, this.card, this.ribbon, this.title, this.body, this.sparkleLayer);
    if (mode === 'win') this.buildWin(); else this.buildFail();
  }

  private sparkle(on: PIXI.Container, size: number, count: number): void {
    const fx = new StudioRewardSparkle({ size, count });
    this.sparkles.push({ fx, on });
    this.sparkleLayer.addChild(fx);
  }

  /** Call every frame with the frame time in seconds: it twinkles the stars and the coin. */
  public update(dt: number): void {
    for (const { fx } of this.sparkles) fx.update(dt);
  }

  /** Honour prefers-reduced-motion: the glints stop. */
  public setReducedMotion(reduced: boolean): void {
    for (const { fx } of this.sparkles) fx.setReducedMotion(reduced);
  }

  /** Win: shows or hides "Watch ad: x2" while the card is open. */
  public setDoubleOffer(shown: boolean): void {
    if (!this.double || this.double.visible === shown) return;
    this.double.visible = shown;
    if (this.size) this.resize(this.size.width, this.size.height);
  }

  /** Win: follows a readiness watcher, e.g. `card.bindDoubleOffer(cb => watchRewardedReady(cb, 'double'))`.
   *  The card stops the watcher when it is destroyed. */
  public bindDoubleOffer(watch: (onChange: (ready: boolean) => void) => () => void): void {
    this.unwatchDouble?.();
    this.unwatchDouble = watch(ready => this.setDoubleOffer(ready));
  }

  private button(label: string, kind: 'green' | 'red' | 'blue', press: () => void, icon?: PIXI.Container): StudioButton {
    const b = new StudioButton(label, kind, { width: 230, height: 60 }, icon);
    b.onPress = press;
    this.buttons.push(b);
    this.addChild(b);
    return b;
  }

  private buildWin(): void {
    const stars = this.options.stars ?? 3;
    for (let i = 0; i < 3; i++) {
      const s = new PIXI.Graphics().star(0, 0, 5, 34, 16).fill(i < stars ? STUDIO_KIT.gold : STUDIO_KIT.navy)
        .stroke({ width: 4, color: STUDIO_KIT.goldEdge });
      s.label = `star-${i}`;
      this.body.addChild(s);
      if (i < stars) this.sparkle(s, i === 1 ? 82 : 68, 3);
    }
    const reward = new PIXI.Container();
    reward.label = 'reward';
    const band = paintStudioRibbon(new PIXI.Graphics(), 0, 0, 150, 46, 'red');
    const amount = studioText(`+${this.options.reward ?? 0}`, 30);
    reward.addChild(band, amount);
    if (this.slots.coin) {
      fit(this.slots.coin, 36, 36);
      this.slots.coin.x = -40;
      amount.x = 18;
      reward.addChild(this.slots.coin);
      this.sparkle(this.slots.coin, 36, 2);
    }
    this.body.addChild(reward);
    this.button(STUDIO_COPY.continue, 'green', () => this.onContinue());
    this.double = this.button(STUDIO_COPY.watchAdDouble, 'blue', () => this.onDouble(), this.slots.adIcon);
    this.double.visible = this.options.doubleOffer !== false;
  }

  private buildFail(): void {
    if (this.slots.loss) this.body.addChild(this.slots.loss);
    if (this.options.lives !== false) this.body.addChild(studioText(STUDIO_COPY.loseLife, 22));
    const offer = this.options.continueOffer;
    if (offer) this.button(`${offer.label}  ${offer.price}`, 'green', () => this.onBuyMoves(), this.slots.coin);
    this.button(STUDIO_COPY.giveUp, 'red', () => this.onGiveUp());
    const close = this.close = new PIXI.Graphics().circle(0, 0, 20).fill(STUDIO_KIT.red).stroke({ width: 4, color: 0xffffff })
      .moveTo(-7, -7).lineTo(7, 7).moveTo(7, -7).lineTo(-7, 7).stroke({ width: 5, color: 0xffffff, cap: 'round' });
    close.eventMode = 'static';
    close.cursor = 'pointer';
    close.hitArea = new PIXI.Circle(0, 0, 26);
    close.on('pointertap', () => this.onClose());
    this.addChild(close);
  }

  public resize(width: number, height: number): void {
    this.size = { width, height };
    this.scrim.clear().rect(0, 0, width, height).fill({ color: 0x000000, alpha: this.mode === 'win' ? 0.35 : 0.55 });
    const win = this.mode === 'win';
    const cw = Math.min(330, width - 40), ch = win ? 420 : 440, cx = width / 2, cy = height / 2 + 10;
    const top = cy - ch / 2;
    if (win) {
      this.glowFill ??= new PIXI.FillGradient({
        type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
        colorStops: [{ offset: 0, color: 'rgba(255, 236, 150, 0.75)' }, { offset: 1, color: 'rgba(255, 236, 150, 0)' }],
      });
      const r = Math.max(cw, ch) * 0.85;
      this.glow.clear().circle(cx, cy - 40, r).fill(this.glowFill);
    }
    paintStudioPanel(this.card, cx - cw / 2, top, cw, ch);
    const band = cw * (win ? 0.78 : 0.74);
    paintStudioRibbon(this.ribbon, cx, top + 6, band, win ? 70 : 54);
    this.title.position.set(cx, top + 2);
    this.title.scale.set(1);
    this.title.scale.set(Math.min(1, (band - 24) / this.title.width));
    let y = top + 110;
    for (const c of this.body.children) {
      if (c.label?.startsWith('star-')) {
        const i = Number(c.label.slice(5));
        c.position.set(cx + (i - 1) * 78, y + (i === 1 ? -14 : 0));
        c.scale.set(i === 1 ? 1.2 : 1);
        if (i === 2) y += 90;
        continue;
      }
      if (c === this.slots.loss) { fit(c, 120, 110); c.position.set(cx, y + 20); y += 100; continue; }
      c.position.set(cx, y);
      y += 64;
    }
    const shown = this.buttons.filter(b => b.visible);
    y = Math.max(y + 10, top + ch - 30 - shown.length * 70);
    for (const b of shown) { b.position.set(cx, y + 30); y += 70; }
    this.close?.position.set(cx + cw / 2 - 4, top - 30);
    for (const { fx, on } of this.sparkles) {
      let x = 0, y = 0; // the target's centre in card space, without waiting for a render
      for (let c: PIXI.Container | null = on; c && c !== this; c = c.parent) {
        x = c.x + x * c.scale.x;
        y = c.y + y * c.scale.y;
      }
      fx.position.set(x, y);
    }
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.unwatchDouble?.();
    this.unwatchDouble = undefined;
    for (const k of ['onContinue', 'onDouble', 'onBuyMoves', 'onGiveUp', 'onClose'] as const) this[k] = () => {};
    this.glowFill?.destroy();
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}

export interface StudioShopBundleSubItem {
  /** Game-owned booster, heart, or icon art centred on (0, 0). */
  icon?: PIXI.Container;
  /** Short badge quantity label such as "x3", "1h", or "No Ads". */
  amount: string;
}

export interface StudioShopBundleSlots {
  /** Main upper-showcase bundle hero art (chest, coin stack, or featured badge), centred on (0, 0). */
  heroArt?: PIXI.Container;
  /** Optional coin icon placed beside the gold coin total, centred on (0, 0). */
  coinIcon?: PIXI.Container;
  /** Secondary bundle items rendered as crisp pill chips in the lower deck (BottomPayArea). */
  items?: readonly StudioShopBundleSubItem[];
}

export interface StudioShopBundleOptions {
  /** Overlapping ribbon title, e.g. "Starter Pack", "No Ads Bundle", "Mega Chest". */
  title: string;
  /** Localised price or CTA string shown on the Buy button, e.g. "$2.99". */
  priceLabel: string;
  /** Distinct tier theme key ('royal-amber' | 'magenta-gold' | 'cyan-cobalt' | 'purple-lavender')
   *  or a custom StudioBundleTheme matched to docs/ART_DIRECTION.md. */
  theme: StudioBundleThemeInput;
  /** Optional hero coin reward shown in #ffd300 gold inside the upper showcase. */
  coins?: number;
  /** Optional custom formatted coin string (overrides `coins`). */
  coinLabel?: string;
  /** Optional short corner callout badge such as "BEST VALUE" or "80% OFF". */
  badge?: string;
  /** CTA button colour (defaults to 'green' for unmistakable shop contrast). */
  buttonKind?: StudioButtonKind;
  /** Number of StudioRewardSparkle glints over the hero art (default 3, clamped to 3-4). */
  sparkleCount?: number;
}

/** Standard two-zone Shop bundle card (skills/game-design/shop-bundles.md):
 *  thick bevelled frame, luminous upper showcase (ContentBg) with masked rotating radial light rays,
 *  overlapping themed top ribbon, #ffd300 gold coin readout, 3-4 hero StudioRewardSparkle glints,
 *  and a deeper saturated lower deck (BottomPayArea) with sub-item pills and a >= 44 px Buy CTA.
 *  Call update(dt) each frame while the Shop is open. */
export class StudioShopBundleCard extends PIXI.Container {
  public onBuy: () => void = () => {};
  private readonly card = new PIXI.Graphics();
  private readonly rays = new PIXI.Graphics();
  private readonly rayMask = new PIXI.Graphics();
  private readonly ribbon = new PIXI.Graphics();
  private readonly title: PIXI.Text;
  private readonly badge?: { wrap: PIXI.Container; width: number };
  private readonly coinRow?: PIXI.Container;
  private readonly coinText?: PIXI.Text;
  private readonly sparkle: StudioRewardSparkle;
  private readonly itemPills: { wrap: PIXI.Container; bg: PIXI.Graphics; icon?: PIXI.Container; text: PIXI.Text }[] = [];
  private readonly buyButton: StudioButton;
  private reducedMotion = false;
  private rayRadius = 0;
  private lastW = 0;
  private lastH = 0;

  public constructor(
    private readonly options: StudioShopBundleOptions,
    private readonly slots: StudioShopBundleSlots = {},
  ) {
    super();
    this.label = `studio-bundle-${typeof options.theme === 'string' ? options.theme : 'custom'}`;
    const count = Math.max(3, Math.min(4, Math.round(options.sparkleCount ?? 3)));
    this.title = studioText(options.title, 22, STUDIO_KIT.text);
    this.sparkle = new StudioRewardSparkle({ size: 96, count });

    this.rays.mask = this.rayMask;
    this.addChild(this.card, this.rayMask, this.rays);
    if (slots.heroArt) this.addChild(slots.heroArt);

    const coinText = options.coinLabel ?? (options.coins != null ? options.coins.toLocaleString('en-US') : undefined);
    if (coinText) {
      this.coinRow = new PIXI.Container();
      this.coinText = studioText(coinText, 28, STUDIO_KIT.coinGold);
      if (slots.coinIcon) {
        fit(slots.coinIcon, 30, 30);
        this.coinRow.addChild(slots.coinIcon);
      }
      this.coinRow.addChild(this.coinText);
      this.addChild(this.coinRow);
    }

    this.addChild(this.sparkle, this.ribbon, this.title);

    if (options.badge) {
      const wrap = new PIXI.Container();
      const text = studioText(options.badge, 12, STUDIO_KIT.text);
      const bw = Math.max(66, text.width + 18);
      const bh = 22;
      const bg = new PIXI.Graphics()
        .roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2)
        .fill(STUDIO_KIT.red)
        .stroke({ width: 2, color: STUDIO_KIT.gold });
      wrap.addChild(bg, text);
      this.badge = { wrap, width: bw };
      this.addChild(wrap);
    }

    for (const item of slots.items ?? []) {
      const wrap = new PIXI.Container();
      const bg = new PIXI.Graphics();
      const text = studioText(item.amount, 15, STUDIO_KIT.text);
      wrap.addChild(bg);
      if (item.icon) {
        fit(item.icon, 24, 24);
        wrap.addChild(item.icon);
      }
      wrap.addChild(text);
      this.itemPills.push({ wrap, bg, icon: item.icon, text });
      this.addChild(wrap);
    }

    this.buyButton = new StudioButton(
      options.priceLabel,
      options.buttonKind ?? 'green',
      { width: 184, height: 48 },
    );
    this.buyButton.onPress = () => this.onBuy();
    this.addChild(this.buyButton);
  }

  /** Call every frame with frame time in seconds: gently rotates rays and twinkles hero sparkles. */
  public update(dt: number): void {
    this.sparkle.update(dt);
    if (!this.reducedMotion) this.rays.rotation += dt * 0.28;
  }

  /** Honour prefers-reduced-motion: freezes ray rotation and sparkle glints. */
  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.sparkle.setReducedMotion(reduced);
  }

  private paintRays(radius: number): void {
    const r = Math.max(40, Math.round(radius));
    if (r === this.rayRadius) return;
    this.rayRadius = r;
    const wedges = 10;
    const halfStep = Math.PI / (wedges * 2.3);
    this.rays.clear();
    for (let i = 0; i < wedges; i++) {
      const a = (i / wedges) * Math.PI * 2;
      this.rays.moveTo(0, 0)
        .lineTo(Math.cos(a - halfStep) * r, Math.sin(a - halfStep) * r)
        .lineTo(Math.cos(a + halfStep) * r, Math.sin(a + halfStep) * r)
        .closePath();
    }
    this.rays.fill(studioBundleGradients(this.options.theme).ray);
  }

  /** Reflows the bundle card to `width` x `height` CSS pixels (top-left at 0, 0). */
  public resize(width: number, height?: number): void {
    const hasItems = this.itemPills.length > 0;
    const w = Math.max(240, width);
    const h = Math.max(hasItems ? 256 : 210, height ?? (hasItems ? 268 : 224));
    if (w === this.lastW && h === this.lastH) return;
    this.lastW = w;
    this.lastH = h;

    const splitRatio = hasItems ? 0.52 : 0.62;
    const { inset, innerW, innerR, splitY } = bundleCardMetrics(w, h, splitRatio, 22);
    const upperTop = inset + 18;
    const upperH = Math.max(70, splitY - upperTop);
    const upperMidY = upperTop + upperH / 2;

    paintStudioBundleCard(this.card, 0, 0, w, h, this.options.theme, 22, splitRatio);

    this.rayMask.clear().roundRect(inset, inset, innerW, splitY - inset, innerR).fill(0xffffff);
    this.rays.position.set(w / 2, upperMidY);
    this.paintRays(Math.max(innerW * 0.65, upperH * 0.95));

    const bandW = Math.min(w * 0.74, 248);
    paintStudioBundleRibbon(this.ribbon, w / 2, 4, bandW, 40, this.options.theme);
    this.title.position.set(w / 2, 2);
    fitText(this.title, bandW - 24);

    if (this.badge) {
      this.badge.wrap.position.set(w - this.badge.width / 2 - 12, 22);
    }

    const hero = this.slots.heroArt;
    const both = Boolean(hero && this.coinText);
    if (hero) {
      fit(hero, Math.min(both ? 104 : 132, innerW * (both ? 0.34 : 0.48)), Math.min(both ? 88 : 96, upperH * (both ? 0.82 : 0.86)));
      hero.position.set(both ? w * 0.34 : w / 2, upperMidY);
    }
    if (this.coinText) {
      this.layoutCoinRow(both ? w * 0.66 : w / 2, upperMidY, innerW * (both ? 0.42 : 0.72));
    }
    this.sparkle.position.set(hero ? hero.x : w / 2, upperMidY);

    const lowerTop = splitY + 8;
    const lowerBottom = h - inset - 8;
    const t = resolveBundleTheme(this.options.theme);
    if (hasItems) {
      const count = this.itemPills.length;
      const gap = 8;
      const pillW = Math.min(96, Math.floor((innerW - 20 - gap * (count - 1)) / count));
      const pillH = 38;
      const rowW = count * pillW + (count - 1) * gap;
      const startX = (w - rowW) / 2 + pillW / 2;
      const pillY = lowerTop + pillH / 2 + 2;
      for (let i = 0; i < count; i++) {
        const pill = this.itemPills[i];
        pill.wrap.position.set(startX + i * (pillW + gap), pillY);
        pill.bg.clear()
          .roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 12)
          .fill(t.pillFill)
          .stroke({ width: 2, color: t.pillEdge });
        if (pill.icon) {
          pill.icon.position.set(-pillW / 2 + 18, 0);
          fitText(pill.text, Math.max(24, pillW - 38));
          pill.text.position.set(10, 0);
        } else {
          fitText(pill.text, pillW - 14);
          pill.text.position.set(0, 0);
        }
      }
      this.buyButton.position.set(w / 2, lowerBottom - 26);
    } else {
      this.buyButton.position.set(w / 2, (lowerTop + lowerBottom) / 2);
    }
  }

  private layoutCoinRow(cx: number, cy: number, maxW: number): void {
    if (!this.coinRow || !this.coinText) return;
    const icon = this.slots.coinIcon;
    if (icon) {
      fitText(this.coinText, Math.max(48, maxW - 36));
      const totalW = 30 + 6 + this.coinText.width;
      icon.position.set(-totalW / 2 + 15, 0);
      this.coinText.position.set(icon.x + 15 + 6 + this.coinText.width / 2, 0);
    } else {
      fitText(this.coinText, maxW);
      this.coinText.position.set(0, 0);
    }
    this.coinRow.position.set(cx, cy);
  }

  public override destroy(options?: PIXI.DestroyOptions): void {
    this.onBuy = () => {};
    this.removeAllListeners();
    super.destroy(options ?? { children: true });
  }
}
