// Draw order, tap picking and support checks for 2D scenes with stacked objects
// (tidy, hidden-object, sort and pick-up puzzles). Rules: skills/game-design/scene-composition.md.
// Engine-free: copy into the game's src/ and feed it scene coordinates. Pixi: set each sprite's
// zIndex from drawOrder() and route pointer taps through pickAt().

export interface Point { x: number; y: number }

export interface StackItem {
  id: string;
  /** Hit and overlap box in scene coordinates (top-left corner). */
  x: number; y: number; w: number; h: number;
  /** Contact point: where the object touches the surface it stands on. */
  foot: Point;
  /** Surface stack height: 0 floor, 1 on a table, 2 on something on the table (its support's layer + 1). */
  layer?: number;
  /** Id of the item this one lies on. The item below cannot be taken while this one is present. */
  restsOn?: string;
  /** Exact hit test (alpha or polygon) in scene coordinates. Defaults to the box. */
  hit?: (p: Point) => boolean;
}

/** Share of an item's box that another item in front must cover to block it. */
export const BLOCK_OVERLAP = 0.2;

const inBox = (i: StackItem, p: Point) => p.x >= i.x && p.x <= i.x + i.w && p.y >= i.y && p.y <= i.y + i.h;

const overlapShare = (back: StackItem, front: StackItem) => {
  const w = Math.min(back.x + back.w, front.x + front.w) - Math.max(back.x, front.x);
  const h = Math.min(back.y + back.h, front.y + front.h) - Math.max(back.y, front.y);
  return w > 0 && h > 0 ? (w * h) / (back.w * back.h) : 0;
};

/** Back-to-front order: lower surface layer first, then higher on screen (smaller foot.y) first. */
export function drawOrder<T extends StackItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.foot.y - b.foot.y || a.foot.x - b.foot.x);
}

const blocks = (item: StackItem, rank: number) => (o: StackItem, i: number) =>
  o.restsOn === item.id || (i > rank && overlapShare(item, o) >= BLOCK_OVERLAP);

/** Items that stop `item` from being taken: anything lying on it, or drawn in front and covering it. */
export function blockers<T extends StackItem>(item: T, items: readonly T[]): T[] {
  const order = drawOrder(items);
  return order.filter(blocks(item, order.indexOf(item)));
}

/**
 * The front-most item under the tap. A tap never passes through to an item behind it.
 * `blocked` is true when the picked item is still covered: play a refusal wiggle, do not take it.
 */
export function pickAt<T extends StackItem>(items: readonly T[], p: Point): { item: T; blocked: boolean } | null {
  const order = drawOrder(items);
  for (let i = order.length - 1; i >= 0; i--) {
    const item = order[i];
    if (item.hit ? item.hit(p) : inBox(item, p)) return { item, blocked: order.some(blocks(item, i)) };
  }
  return null;
}

/** Ids of items whose foot is on no support surface (polygons in scene coordinates): they float. */
export function floating(items: readonly StackItem[], surfaces: readonly (readonly Point[])[]): string[] {
  const inside = (p: Point, poly: readonly Point[]) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };
  const ids = new Set(items.map((i) => i.id));
  return items.filter((i) => !(i.restsOn && ids.has(i.restsOn)) && !surfaces.some((s) => inside(i.foot, s))).map((i) => i.id);
}
