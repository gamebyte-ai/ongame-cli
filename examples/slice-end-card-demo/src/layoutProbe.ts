import type { LayoutBox } from './testHook';

/**
 * THE DEFAULT `__game.layout()` FOR A PIXIJS HUD — what the play gate's `layout_fits` check measures.
 *
 * It walks the HUD stage in draw order and reports, in viewport CSS px:
 *   · every visible text node as `text`;
 *   · every node a player can press (an interactive node with a press listener or a pointer cursor) as `control`,
 *     sized by its `hitArea` when it has one, since that is what a finger hits;
 *   · every other visible sprite, graphic, nine-slice, tiling sprite or mesh as `box`. A graphic that only strokes
 *     rectangles (a frame) is published as its stroke bands, read off its own drawing instructions: its inside is
 *     not painted, so a text inside the frame is not drawn over.
 * Draw order is the scene graph's: depth first, children sorted by `zIndex` where the parent sorts them. A text's
 * `inside` is the last box drawn before it by its parent or a sibling that holds the text's centre: the plate or row
 * the text was laid on. A separate overlay's text is not a label of the scenery it happens to cross.
 *
 * It reads nodes by their shape (`renderPipeId`, `getBounds`, `eventMode`), not by importing pixi classes, so it
 * stays a reader. Nothing in the game may call it or depend on it. Particle containers are left out: confetti and
 * sparks pass over everything by design.
 */

/** The few members of a PixiJS v8 Container this reads. */
export interface LayoutNode {
  label?: string;
  text?: unknown;
  renderPipeId?: string;
  visible?: boolean;
  renderable?: boolean;
  alpha?: number;
  children?: LayoutNode[];
  sortableChildren?: boolean;
  zIndex?: number;
  eventMode?: string;
  cursor?: string;
  hitArea?: unknown;
  culled?: boolean;
  /** False on a node Pixi uses as a mask: it clips, it is not painted. */
  includeInBuild?: boolean;
  /** The node that clips this one and its children, if any. */
  mask?: unknown;
  _maskOptions?: { inverse?: boolean };
  /** A drawn node's OWN local bounds (PixiJS ViewContainer), without its children. */
  bounds?: { x: number; y: number; width: number; height: number };
  listenerCount?: (event: string) => number;
  getBounds(): { x: number; y: number; width: number; height: number };
  toGlobal?(p: { x: number; y: number }): { x: number; y: number };
  [key: string]: unknown;
}

/** Where the HUD is drawn: its root node, its canvas, and the canvas's size in Pixi units (the renderer's screen). */
export interface LayoutRoot {
  stage: LayoutNode;
  canvas: { getBoundingClientRect(): { x: number; y: number; width: number; height: number } };
  screenWidth: number;
}

const TEXT = new Set(['text', 'bitmapText', 'htmlText']);
const DRAWN = new Set(['sprite', 'graphics', 'nineSliceSprite', 'tilingSprite', 'mesh']);
const PRESS = ['pointertap', 'pointerdown', 'pointerup', 'tap', 'click', 'touchstart', 'mousedown'];

function pressable(n: LayoutNode): boolean {
  if (n.eventMode !== 'static' && n.eventMode !== 'dynamic') return false;
  if (n.cursor === 'pointer') return true;
  for (const e of PRESS) {
    if (typeof n[`on${e}`] === 'function') return true;
    try {
      if ((n.listenerCount?.(e) ?? 0) > 0) return true;
    } catch {
      /* not an emitter */
    }
  }
  return false;
}

type Rect = { x: number; y: number; width: number; height: number };

/** A local rectangle mapped to global by all four corners, so a rotated one keeps its size. */
function toGlobalRect(n: LayoutNode, h: unknown): Rect | null {
  const r = h as { x?: unknown; y?: unknown; width?: unknown; height?: unknown } | null | undefined;
  if (!r || typeof r.width !== 'number' || typeof r.height !== 'number' || typeof r.x !== 'number' || typeof r.y !== 'number' || !n.toGlobal) return null;
  const h2 = r as Rect;
  const g = n.toGlobal;
  const c = [
    g.call(n, { x: h2.x, y: h2.y }), g.call(n, { x: h2.x + h2.width, y: h2.y }),
    g.call(n, { x: h2.x, y: h2.y + h2.height }), g.call(n, { x: h2.x + h2.width, y: h2.y + h2.height }),
  ];
  const xs = c.map((p) => p.x);
  const ys = c.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

/** A hit-area shape's own local rectangle: Rectangle, Circle, Ellipse, Polygon and RoundedRectangle all have getBounds(). */
function shapeBounds(h: unknown): unknown {
  const s = h as { getBounds?: () => unknown } | null | undefined;
  if (s && typeof s.getBounds === 'function') {
    try {
      return s.getBounds();
    } catch {
      return null;
    }
  }
  return h;
}

type Ins = { action?: unknown; data?: { style?: { width?: unknown; alignment?: unknown }; path?: { shapePath?: { shapePrimitives?: unknown } } } };
type Prim = { shape?: { type?: unknown; x?: unknown; y?: unknown; width?: unknown; height?: unknown; radius?: unknown }; transform?: { a: number; b: number; c: number; d: number; tx: number; ty: number } };

/**
 * The parts an outline-only Graphics paints, in its local units: four bands per stroked rectangle, as wide as the stroke
 * and placed by its alignment (1 inside the edge, 0 outside, 0.5 across it; measured on Pixi 8.22's built geometry).
 * A rounded rectangle's corner arcs bow inward up to its radius, so each corner adds its whole square. Null when the node fills or draws a
 * texture, strokes anything but an axis-aligned rectangle, or its instructions cannot be read: then it is a solid box.
 */
function strokeBands(n: LayoutNode): Rect[] | null {
  const ins = (n.context as { instructions?: unknown } | null | undefined)?.instructions;
  if (!Array.isArray(ins) || ins.length === 0) return null;
  const bands: Rect[] = [];
  for (const i of ins as Ins[]) {
    if (i?.action === 'cut') continue; // a cut removes paint, it adds none
    if (i?.action !== 'stroke') return null; // a fill or a texture paints the inside
    const w = i.data?.style?.width;
    const al = i.data?.style?.alignment ?? 0.5;
    const prims = i.data?.path?.shapePath?.shapePrimitives;
    if (typeof w !== 'number' || typeof al !== 'number' || !Array.isArray(prims)) return null;
    for (const p of prims as Prim[]) {
      const s = p?.shape;
      const t = p?.transform ?? { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
      if (!s || (s.type !== 'rectangle' && s.type !== 'roundedRectangle') || t.b !== 0 || t.c !== 0) return null;
      if (typeof s.x !== 'number' || typeof s.y !== 'number' || typeof s.width !== 'number' || typeof s.height !== 'number') return null;
      const xs = [t.a * s.x + t.tx, t.a * (s.x + s.width) + t.tx];
      const ys = [t.d * s.y + t.ty, t.d * (s.y + s.height) + t.ty];
      const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
      const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
      const inner = w * al;
      const outer = w * (1 - al);
      const W = x1 - x0 + 2 * outer;
      bands.push(
        { x: x0 - outer, y: y0 - outer, width: W, height: w }, // top
        { x: x0 - outer, y: y1 - inner, width: W, height: w }, // bottom
        { x: x0 - outer, y: y0 - outer, width: w, height: y1 - y0 + 2 * outer }, // left
        { x: x1 - inner, y: y0 - outer, width: w, height: y1 - y0 + 2 * outer }, // right
      );
      if (s.type === 'roundedRectangle') {
        if (typeof s.radius !== 'number') return null;
        // A context scale stretches the arc differently on each axis, so each corner is as wide and tall as its own radius.
        const cw = Math.min(Math.abs(s.radius * t.a), (x1 - x0) / 2) + outer;
        const ch = Math.min(Math.abs(s.radius * t.d), (y1 - y0) / 2) + outer;
        for (const [cx, cy] of [[x0 - outer, y0 - outer], [x1 + outer - cw, y0 - outer], [x0 - outer, y1 + outer - ch], [x1 + outer - cw, y1 + outer - ch]]) {
          bands.push({ x: cx!, y: cy!, width: cw, height: ch });
        }
      }
    }
  }
  return bands;
}

/** Every box on the HUD now. Throws when the stage cannot be reached, so the gate says so instead of passing empty. */
export function readLayout(root: LayoutRoot | null): LayoutBox[] {
  if (!root) throw new Error('layout: the HUD stage is not reachable yet');
  const r = root.canvas.getBoundingClientRect();
  const scale = root.screenWidth > 0 ? r.width / root.screenWidth : 1;
  const css = (b: { x: number; y: number; width: number; height: number }) => ({
    x: r.x + b.x * scale, y: r.y + b.y * scale, width: b.width * scale, height: b.height * scale,
  });
  const out: LayoutBox[] = [];
  const parents = new Map<LayoutBox, LayoutNode | null>();
  let z = 0;
  // A box under a mask is measured as the part the mask lets through; a box the mask hides entirely is not drawn.
  const clipTo = (b: Rect, clip: Rect | null): Rect | null => {
    if (!clip) return b;
    const x = Math.max(b.x, clip.x);
    const y = Math.max(b.y, clip.y);
    const w = Math.min(b.x + b.width, clip.x + clip.width) - x;
    const h = Math.min(b.y + b.height, clip.y + clip.height) - y;
    return w > 0 && h > 0 ? { x, y, width: w, height: h } : null;
  };
  // A text keeps its own edge wherever its mask's edge lies on or past the canvas's edge. gamelabs.js clips every
  // ScreenView to a mask of the screen's size: cut there, a text too long for the screen would read as exactly
  // screen-wide and fitting, and the screen edge is the gate's to judge. A mask edge inside the screen (a scroll
  // window) still cuts it. The 1-unit slack absorbs the engine flooring its mask to whole units.
  const screenW = root.screenWidth > 0 ? root.screenWidth : r.width;
  const screenH = r.height / scale;
  const textClip = (b: Rect, seen: Rect, clip: Rect | null): Rect => {
    if (!clip) return seen;
    const x0 = clip.x <= 1 ? b.x : seen.x;
    const y0 = clip.y <= 1 ? b.y : seen.y;
    const x1 = clip.x + clip.width >= screenW - 1 ? b.x + b.width : seen.x + seen.width;
    const y1 = clip.y + clip.height >= screenH - 1 ? b.y + b.height : seen.y + seen.height;
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  };
  const walk = (n: LayoutNode, parentClip: Rect | null, parent: LayoutNode | null): void => {
    // Pixi ANDs `renderable` and culling into every descendant's display status: none of that subtree is drawn.
    if (n.visible === false || n.renderable === false || n.culled === true || (typeof n.alpha === 'number' && n.alpha <= 0)) return;
    if (n.renderPipeId === 'particle') return;
    if (n.includeInBuild === false) return; // a mask: it clips what it is set on, it paints nothing itself
    const m = n.mask as LayoutNode | null | undefined;
    let clip = parentClip;
    if (m && typeof m.getBounds === 'function' && n._maskOptions?.inverse !== true) {
      // Pixi marks a mask unmeasurable, so its getBounds() is empty: clip by the mask's own geometry instead.
      const mb = toGlobalRect(m, m.bounds) ?? m.getBounds();
      clip = clipTo(mb, parentClip) ?? { x: mb.x, y: mb.y, width: 0, height: 0 };
    }
    const myZ = z++;
    const before = out.length;
    // Ids are unique (a `#` and the draw index), because a text names its plate by id and labels repeat.
    const id = (k: string) => `${n.label || k} #${myZ}`;
    // A drawn node is measured by its own geometry: getBounds() would grow a plate to hold an overflowing child.
    const add = (kind: LayoutBox['kind'], label: string, b: Rect) => {
      const seen = clipTo(b, clip);
      if (seen) {
        const box = { id: label, kind, z: myZ, ...css(kind === 'text' ? textClip(b, seen, clip) : seen) };
        out.push(box);
        parents.set(box, parent);
      }
    };
    const own = () => toGlobalRect(n, n.bounds) ?? n.getBounds();
    if (n.renderPipeId && TEXT.has(n.renderPipeId)) {
      const t = String(n.text ?? '').trim();
      if (t) add('text', id(t.slice(0, 40)), own());
    } else if (n.renderPipeId && DRAWN.has(n.renderPipeId)) {
      const bands = (n.renderPipeId === 'graphics' ? strokeBands(n) : null)?.map((b) => toGlobalRect(n, b));
      if (!bands || bands.some((b) => !b)) add('box', id(n.renderPipeId), own());
      else bands.forEach((b, k) => add('box', `${id('outline')} band ${k}`, b as Rect));
    }
    // A control is what a finger hits: its hitArea (every Pixi shape, circle and polygon too, has getBounds()), else
    // the node with its children. A custom hit area with no bounds falls back to the node's.
    if (pressable(n)) add('control', `${id('control')} hit`, toGlobalRect(n, shapeBounds(n.hitArea)) ?? n.getBounds());
    const kids = [...(n.children ?? [])];
    if (n.sortableChildren) kids.sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)); // stable: ties keep child order
    for (const k of kids) walk(k, clip, n);
    // Infer ownership only from a text's parent and siblings, not from other branches underneath an overlay.
    // Include this node's own geometry so a Graphics/Sprite parent still bounds its overflowing label.
    const mine = out.slice(before);
    for (const t of mine) {
      if (t.kind !== 'text' || parents.get(t) !== n) continue;
      const cx = t.x + t.width / 2;
      const cy = t.y + t.height / 2;
      const plates = mine.filter((b) => b.kind === 'box' && (b.z === myZ || parents.get(b) === n)
        && b.z < t.z && cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height);
      const plate = plates[plates.length - 1];
      if (plate) t.inside = plate.id;
    }
  };
  walk(root.stage, null, null);
  return out;
}
