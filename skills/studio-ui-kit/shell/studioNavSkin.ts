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

/** Standard studio Dev tab metadata for dev and web previews (always omit in store builds: MODE !== 'store'). */
export const STUDIO_DEV_TAB = Object.freeze({ id: 'dev', label: 'Dev' } as const);

/** Appends the studio Dev tab to a lobby tab list when `includeDev` is true (e.g. `import.meta.env.MODE !== 'store'`). */
export function studioBottomTabs<T extends { id: string }>(
  tabs: readonly T[],
  devTab?: T,
  includeDev = false,
): T[] {
  if (!includeDev || !devTab || tabs.some((t) => t.id === devTab.id)) return [...tabs];
  return [...tabs, devTab];
}

const CORNER = 16;
const FILLET = 9;

/** Draws the bar's top edge, left to right, with the bulge over the plate. */
function topEdge(g: PIXI.Graphics, f: BottomTabsFrame, plateX = f.plateX, plateWidth = f.plateWidth): PIXI.Graphics {
  const left = plateX - plateWidth / 2, right = plateX + plateWidth / 2, top = f.plateTop, base = f.barTop;
  return g.moveTo(0, base)
    .lineTo(Math.max(0, left - FILLET), base).quadraticCurveTo(left, base, left, base - FILLET)
    .lineTo(left, top + CORNER).quadraticCurveTo(left, top, left + CORNER, top)
    .lineTo(right - CORNER, top).quadraticCurveTo(right, top, right, top + CORNER)
    .lineTo(right, base - FILLET).quadraticCurveTo(right, base, Math.min(f.width, right + FILLET), base)
    .lineTo(f.width, base);
}

interface TabMicroState {
  id: string;
  icon: PIXI.Container;
  pop: number;
}

export class StudioNavSkin {
  private readonly g = new PIXI.Graphics();
  private readonly nav: BottomNav;
  private readonly themeId?: StudioThemeId;
  private readonly tabIcons: TabMicroState[] = [];
  private last = [NaN, NaN, NaN, NaN, NaN];
  private lastTheme: StudioThemeId | null = null;
  private lastTargetPlateX = NaN;
  private smoothPlateX = NaN;
  private smoothPlateW = NaN;
  private activeTabId: string | null = null;
  private idleAge = 0;
  private reduced = false;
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
      let icon: PIXI.Container | undefined;
      for (const c of tab.children) {
        if (c instanceof PIXI.Text) studioCaptionStyle(c, spec.id);
        else if (!icon && c instanceof PIXI.Container) icon = c;
      }
      if (icon) this.tabIcons.push({ id: tab.label.slice(4), icon, pop: 0 });
    }
    this.update();
  }

  /** Honours prefers-reduced-motion: snaps bulge transitions and pauses icon micro-animations. */
  public setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    if (reduced) {
      for (const t of this.tabIcons) {
        t.pop = 0;
        t.icon.rotation = 0;
      }
    }
  }

  /** Call after nav.update(dt) and nav.resize(...). Pass `dt` (seconds) for smooth bulge gliding and icon micro-animations. */
  public update(dt?: number): void {
    const f = this.nav.model.snapshot();
    const spec = resolveStudioTheme(this.themeId);
    const step = dt !== undefined ? Math.max(0, Math.min(0.1, dt)) : 0;

    // Smooth bulge slide + width interpolation when frame dt is supplied (snaps on first paint or reduced motion).
    if (this.reduced || step <= 0 || Number.isNaN(this.smoothPlateX)) {
      this.smoothPlateX = f.plateX;
      this.smoothPlateW = f.plateWidth;
    } else {
      const k = 1 - Math.exp(-16 * step);
      this.smoothPlateX += (f.plateX - this.smoothPlateX) * k;
      this.smoothPlateW += (f.plateWidth - this.smoothPlateW) * k;
      if (Math.abs(f.plateX - this.smoothPlateX) < 0.25) this.smoothPlateX = f.plateX;
      if (Math.abs(f.plateWidth - this.smoothPlateW) < 0.25) this.smoothPlateW = f.plateWidth;
    }

    // Per-tab icon micro-animations (spring pop/tilt on tab switch + gentle idle bob on selected tab).
    if (f.plateX !== this.lastTargetPlateX || this.activeTabId === null) {
      this.lastTargetPlateX = f.plateX;
      let nextActiveId = this.activeTabId;
      for (let i = 0; i < f.tabs.length; i++) {
        const t = f.tabs[i];
        if (Math.abs(t.hit.x + t.hit.width * 0.5 - f.plateX) <= Math.max(12, t.hit.width * 0.45)) {
          nextActiveId = t.id;
          break;
        }
      }
      if (nextActiveId !== this.activeTabId) {
        this.activeTabId = nextActiveId;
        if (!this.reduced) {
          for (const t of this.tabIcons) {
            if (t.id === nextActiveId) t.pop = 1;
          }
        }
      }
    }
    if (!this.reduced && step > 0) {
      this.idleAge += step;
      for (const t of this.tabIcons) {
        if (t.pop > 0) {
          t.pop = Math.max(0, t.pop - step / 0.28);
          t.icon.rotation = Math.sin(t.pop * Math.PI * 2) * 0.11 * t.pop;
        } else if (t.id === this.activeTabId) {
          t.icon.rotation = Math.sin(this.idleAge * 2.4) * 0.03;
        } else if (t.icon.rotation !== 0) {
          const next = t.icon.rotation * Math.max(0, 1 - step * 12);
          t.icon.rotation = Math.abs(next) < 1e-4 ? 0 : next;
        }
      }
    }

    const l = this.last;
    if (
      this.lastTheme === spec.id &&
      l[0] === f.width && l[1] === f.height && l[2] === f.barTop &&
      l[3] === this.smoothPlateX && l[4] === this.smoothPlateW
    ) return;
    this.lastTheme = spec.id;
    l[0] = f.width; l[1] = f.height; l[2] = f.barTop; l[3] = this.smoothPlateX; l[4] = this.smoothPlateW;
    const px = this.smoothPlateX;
    const pw = this.smoothPlateW;
    const slot = pw + 6;
    const g = this.g.clear();
    const gr = studioGradients(spec.id);
    topEdge(g, f, px, pw).lineTo(f.width, f.barBottom).lineTo(0, f.barBottom).closePath().fill(gr.bar);
    // The selected slot reads lighter, like the reference's raised tab.
    g.roundRect(px - pw / 2 + 3, f.plateTop + 3, pw - 6, f.controlsBottom - f.plateTop - 3, CORNER - 3)
      .fill(gr.navActive ?? { color: 0xffffff, alpha: 0.12 });
    topEdge(g, f, px, pw).stroke({ width: spec.nav.rimWidth, color: spec.palette.rim });
    if (spec.nav.bottomLip) {
      g.moveTo(0, f.barBottom - 2).lineTo(f.width, f.barBottom - 2)
        .stroke({ width: 3, color: spec.nav.bottomLip.color, alpha: spec.nav.bottomLip.alpha });
    }
    for (let i = 1; i < f.tabs.length; i++) {
      const x = f.tabs[i].hit.x;
      if (Math.abs(x - px) < slot * 0.75) continue;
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
