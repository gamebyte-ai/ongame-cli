// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** The studio look for the bottom bar from template:shell-bottom-nav (reference m_p1hd3nro).
 *
 * - One continuous bar. Its top edge, with a bright rim, rises in a rounded bulge over the selected tab and
 *   slides with the template's plate. Unselected tabs sit on the flat bar, split by thin dividers.
 * - Icons are bigger: wrap each tab icon in `studioTabIcon` (or `studioAssetTabIcon` for the kit's glossy
 *   forge icons) so they draw 48 px wide; the selected one grows to ~59 px and lifts into the bulge.
 * - Only the selected tab shows its label (the template's rule); the skin gives it the kit's outlined font.
 *
 * The bar's code, motion, hit areas and moving icons stay the template's and menu-icons' (no copy here).
 */
import * as PIXI from 'pixi.js';
import type { BottomNav, BottomNavPalette } from './BottomNav.js';
import type { BottomTabsFrame } from './BottomTabs.js';
import { studioSprite, type StudioAssetKey } from './studioKitAssets.js';
import { STUDIO_FONT, STUDIO_KIT, studioGradients } from './studioKitTheme.js';

export const STUDIO_NAV_PALETTE: Readonly<BottomNavPalette> = Object.freeze({
  bar: STUDIO_KIT.royal, rim: STUDIO_KIT.rim, selected: STUDIO_KIT.sky, selectedRim: STUDIO_KIT.rim,
  text: STUDIO_KIT.text, badge: STUDIO_KIT.red, badgeRim: 0xffffff,
});

/** The template draws icons in a 36 px box; the studio bar draws them at this size. */
export const STUDIO_TAB_ICON_PX = 48;

/** Wraps a tab icon (for example a menu-icons `partedIcon(...).view`) so the template draws it 48 px wide.
 *  The template scales the returned container for the pick, so the 48 px scale sits on an inner box, and the
 *  icon's own parts and body motion stay untouched. */
export function studioTabIcon(view: PIXI.Container): PIXI.Container {
  const outer = new PIXI.Container();
  const box = outer.addChild(new PIXI.Container());
  box.scale.set(STUDIO_TAB_ICON_PX / 36);
  box.addChild(view);
  return outer;
}

/** Creates a studio-sized (48 px) tab icon directly from one of the kit's glossy forge icon assets
 *  (`'icon-shop'`, `'icon-home'`, `'icon-settings'`, `'icon-lock'`, `'icon-gift'`, etc.). */
export function studioAssetTabIcon(key: StudioAssetKey): PIXI.Container {
  const view = new PIXI.Container();
  const art = studioSprite(key, 36, 36);
  if (art) {
    view.addChild(art);
  } else {
    view.addChild(new PIXI.Graphics().circle(0, 0, 15).fill(STUDIO_KIT.gold).stroke({ width: 2, color: STUDIO_KIT.goldEdge }));
  }
  return studioTabIcon(view);
}

const CORNER = 16;
const FILLET = 9;

/** Draws the bar's top edge, left to right, with the bulge over the plate. */
function topEdge(g: PIXI.Graphics, f: BottomTabsFrame): PIXI.Graphics {
  const left = f.plateX - f.plateWidth / 2, right = f.plateX + f.plateWidth / 2, top = f.plateTop, base = f.barTop;
  return g.moveTo(0, base)
    .lineTo(Math.max(0, left - FILLET), base).quadraticCurveTo(left, base, left, base - FILLET)
    .lineTo(left, top + CORNER).quadraticCurveTo(left, top, left + CORNER, top)
    .lineTo(right - CORNER, top).quadraticCurveTo(right, top, right, top + CORNER)
    .lineTo(right, base - FILLET).quadraticCurveTo(right, base, Math.min(f.width, right + FILLET), base)
    .lineTo(f.width, base);
}

export class StudioNavSkin {
  private readonly g = new PIXI.Graphics();
  private last = [NaN, NaN, NaN, NaN, NaN];
  public constructor(private readonly nav: BottomNav) {
    // The template adds its flat bar and its plate first; the skin draws both as one shape instead.
    const [bar, plate] = nav.children;
    if (!(bar instanceof PIXI.Graphics) || !(plate instanceof PIXI.Graphics))
      throw new Error('StudioNavSkin needs the BottomNav from template:shell-bottom-nav');
    bar.visible = plate.visible = false;
    this.g.label = 'studio-nav-skin';
    this.g.eventMode = 'none';
    nav.addChildAt(this.g, 2);
    for (const tab of nav.children) {
      if (!tab.label?.startsWith('tab-')) continue;
      for (const c of tab.children) if (c instanceof PIXI.Text) studioCaptionStyle(c);
    }
    this.update();
  }

  /** Call after nav.update(dt) and nav.resize(...). Repaints only when the bar moved or resized. */
  public update(): void {
    const f = this.nav.model.snapshot();
    const l = this.last;
    if (l[0] === f.width && l[1] === f.height && l[2] === f.barTop && l[3] === f.plateX && l[4] === f.plateWidth) return;
    l[0] = f.width; l[1] = f.height; l[2] = f.barTop; l[3] = f.plateX; l[4] = f.plateWidth;
    const slot = f.plateWidth + 6;
    const g = this.g.clear();
    topEdge(g, f).lineTo(f.width, f.barBottom).lineTo(0, f.barBottom).closePath().fill(studioGradients().bar);
    // The selected slot reads brighter, like the reference's raised active tab.
    g.roundRect(f.plateX - f.plateWidth / 2 + 3, f.plateTop + 3, f.plateWidth - 6, f.controlsBottom - f.plateTop - 3, CORNER - 3)
      .fill({ color: 0xffffff, alpha: 0.16 });
    topEdge(g, f).stroke({ width: 3.5, color: STUDIO_KIT.goldShine });
    for (let i = 1; i < f.tabs.length; i++) {
      const x = f.tabs[i].hit.x;
      if (Math.abs(x - f.plateX) < slot * 0.75) continue;
      g.moveTo(x, f.barTop + 12).lineTo(x, f.controlsBottom - 10);
    }
    g.stroke({ width: 2, color: STUDIO_KIT.navyDeep, alpha: 0.55 });
  }

  public destroy(): void { this.g.destroy(); }
}

function studioCaptionStyle(caption: PIXI.Text): void {
  caption.style.fontFamily = STUDIO_FONT;
  caption.style.fontWeight = '900';
  caption.style.stroke = { color: STUDIO_KIT.outline, width: 3, join: 'round' };
}
