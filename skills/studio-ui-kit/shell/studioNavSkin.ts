// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** The studio look for the bottom bar from template:shell-bottom-nav (reference m_p1hd3nro).
 *
 * - One continuous bar. Its top edge, with a light rim, rises in a rounded bulge over the selected tab and
 *   slides with the template's plate. Unselected tabs sit on the flat bar, split by thin dividers.
 * - Icons are bigger: wrap each tab icon in `studioTabIcon` (48 px instead of the template's 36 px box;
 *   the selected one grows to about 59 px and lifts into the bulge).
 * - Only the selected tab shows its label (the template's rule); the skin gives it the kit's outlined font.
 *
 * The bar's code, motion, hit areas and moving icons stay the template's and menu-icons' (no copy here).
 */
import * as PIXI from 'pixi.js';
import type { BottomNav, BottomNavPalette } from './BottomNav.js';
import type { BottomTabsFrame } from './BottomTabs.js';
import {
  STUDIO_THEMES, resolveStudioTheme, studioGradients,
  type StudioThemeId, type StudioThemeSpec,
} from './studioKitTheme.js';

function navPaletteFor(spec: StudioThemeSpec): Readonly<BottomNavPalette> {
  const p = spec.palette;
  return Object.freeze({
    bar: p.royal, rim: p.rim, selected: spec.nav.selected, selectedRim: p.rim,
    text: p.text, badge: p.red, badgeRim: 0xffffff,
  });
}

const NAV_PALETTES: Readonly<Record<StudioThemeId, Readonly<BottomNavPalette>>> = Object.freeze({
  'royal-blue-gold': navPaletteFor(STUDIO_THEMES['royal-blue-gold']),
  'bead-bay': navPaletteFor(STUDIO_THEMES['bead-bay']),
});

export const STUDIO_NAV_PALETTE: Readonly<BottomNavPalette> = NAV_PALETTES['royal-blue-gold'];
export const BEAD_BAY_NAV_PALETTE: Readonly<BottomNavPalette> = NAV_PALETTES['bead-bay'];

/** Returns the BottomNavPalette matching `theme` (defaults to the active starter theme). */
export function studioNavPalette(theme?: StudioThemeId): Readonly<BottomNavPalette> {
  return NAV_PALETTES[resolveStudioTheme(theme).id];
}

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
  private readonly nav: BottomNav;
  private readonly themeId?: StudioThemeId;
  private last = [NaN, NaN, NaN, NaN, NaN];
  private lastTheme: StudioThemeId | null = null;
  public constructor(nav: BottomNav, theme?: StudioThemeId) {
    this.nav = nav;
    this.themeId = theme;
    // The template adds its flat bar and its plate first; the skin draws both as one shape instead.
    const [bar, plate] = nav.children;
    if (!(bar instanceof PIXI.Graphics) || !(plate instanceof PIXI.Graphics))
      throw new Error('StudioNavSkin needs the BottomNav from template:shell-bottom-nav');
    bar.visible = plate.visible = false;
    this.g.label = 'studio-nav-skin';
    this.g.eventMode = 'none';
    nav.addChildAt(this.g, 2);
    const spec = resolveStudioTheme(this.themeId);
    for (const tab of nav.children) {
      if (!tab.label?.startsWith('tab-')) continue;
      for (const c of tab.children) if (c instanceof PIXI.Text) studioCaptionStyle(c, spec.id);
    }
    this.update();
  }

  /** Call after nav.update(dt) and nav.resize(...). Repaints only when the bar moved, resized, or changed theme. */
  public update(): void {
    const f = this.nav.model.snapshot();
    const spec = resolveStudioTheme(this.themeId);
    const l = this.last;
    if (this.lastTheme === spec.id && l[0] === f.width && l[1] === f.height && l[2] === f.barTop && l[3] === f.plateX && l[4] === f.plateWidth) return;
    this.lastTheme = spec.id;
    l[0] = f.width; l[1] = f.height; l[2] = f.barTop; l[3] = f.plateX; l[4] = f.plateWidth;
    const slot = f.plateWidth + 6;
    const g = this.g.clear();
    const gr = studioGradients(spec.id);
    topEdge(g, f).lineTo(f.width, f.barBottom).lineTo(0, f.barBottom).closePath().fill(gr.bar);
    // The selected slot reads lighter, like the reference's raised tab.
    g.roundRect(f.plateX - f.plateWidth / 2 + 3, f.plateTop + 3, f.plateWidth - 6, f.controlsBottom - f.plateTop - 3, CORNER - 3)
      .fill(gr.navActive ?? { color: 0xffffff, alpha: 0.12 });
    topEdge(g, f).stroke({ width: spec.nav.rimWidth, color: spec.palette.rim });
    if (spec.nav.bottomLip) {
      g.moveTo(0, f.barBottom - 2).lineTo(f.width, f.barBottom - 2)
        .stroke({ width: 3, color: spec.nav.bottomLip.color, alpha: spec.nav.bottomLip.alpha });
    }
    for (let i = 1; i < f.tabs.length; i++) {
      const x = f.tabs[i].hit.x;
      if (Math.abs(x - f.plateX) < slot * 0.75) continue;
      g.moveTo(x, f.barTop + 12).lineTo(x, f.controlsBottom - 10);
    }
    g.stroke({ width: 2, color: spec.palette.navy, alpha: 0.45 });
  }

  public destroy(): void {
    this.g.destroy();
  }
}

function studioCaptionStyle(caption: PIXI.Text, theme?: StudioThemeId): void {
  const spec = resolveStudioTheme(theme);
  caption.style.fontFamily = spec.fontFamily;
  caption.style.fontWeight = '900';
  caption.style.stroke = { color: spec.nav.captionOutline, width: 3, join: 'round' };
}
