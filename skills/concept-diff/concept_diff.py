#!/usr/bin/env python3
"""Compare a live game capture with its approved concept, element by element. Every mode writes one PNG page and
prints one line per finding. Exit 0 = no finding, 1 = at least one finding, 2 = bad input.

    concept_diff.py screen CONCEPT LIVE --out P [--box name=x0,y0,x1,y1]... [--mask why=x0,y0,x1,y1]... [--anchor A]
    concept_diff.py text   CONCEPT LIVE --out P --box name=x0,y0,x1,y1 [--live-box x0,y0,x1,y1]
    concept_diff.py edges  CONCEPT LIVE --out P --box name=x0,y0,x1,y1 [--live-box x0,y0,x1,y1]
    concept_diff.py object CONCEPT LIVE --out P --pair name=CONCEPT_BOX@LIVE_BOX...
    concept_diff.py clip   ASSET...
    concept_diff.py motion BEFORE AFTER [--box x0,y0,x1,y1] --expect still|moving
    concept_diff.py labels SHOWN HIDDEN --out P --box name=x0,y0,x1,y1...

All boxes are in concept pixels. LIVE is scaled to the concept's width first; --live-box is in those scaled pixels.

screen  Layout first: each box is compared where the layout puts it (--anchor top|center|bottom says how the screen
        grows on a taller phone), never slid. The best-matching shift is measured and reported: a box more than
        SHIFT_TOL px off is LAYOUT_SHIFT. The style score is the same box after that shift, for colour and look only.
        --mask hides level-specific content (board pieces, a Hard badge, coins, score, name, level number):
        "fixed UI" scores skip it, "full" scores keep it.
text    One text element: top/middle/bottom colour of the letters (a gradient), the 1-4 px rings inside the letter
        edge (outline) and outside it (shadow, glow), and the plate behind the letters (its colour and any shine).
        Each side's letters are found on their own, so a changed value (Level 1 vs Level 12) is no finding.
        Ink that reaches the box's outer 5 px is plate art (a shine stripe), not letters. TEXT_MISSING when live
        shows no letters.
edges   One asset or frame by its edges only, so colour cannot hide a moved line: EDGE_SHIFT when the frame lines
        sit elsewhere, LINE_MISSING|MOVED|EXTRA for one straight frame line (a pill border, a 9-slice seam),
        CUT_<side> when a side lacks its edges (a coin cut on the right, or drawn under the pill).
object  One object (a bead, a tile, a gem), each side scaled to 128x128: colour by ring from the centre out
        (highlight, body, rim, edge) and the position of the brightest spot. One pair per state.
clip    Asset files with alpha: CLIPPED_ASSET when visible pixels touch the file's border (the art was cut).
motion  Two captures of one region: STATIC when it should move (a carousel after a swipe), MOVING when it should be
        still (a capture taken mid-animation is not a fair compare; capture again).
labels  Live labels on art, listed by text-overlap.js in the running game: one capture as shown and one with the
        labels hidden, boxes in the captures' own pixels. The page shows each box both ways; a letter left in the
        hidden crop is painted into the art. NOT_HIDDEN when a box did not change: the hide missed the label, or the
        art has the same value painted under it.

Needs python3 with numpy + Pillow.
"""
import argparse
import sys
import warnings

try:
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
except ImportError as e:
    sys.exit(f'concept_diff.py needs numpy and Pillow ({e.name} missing): python3 -m pip install numpy pillow')

CLOSE = 24        # a pixel "matches" when every channel is within this many levels
SHIFT_TOL = 3     # px a box may sit off its layout place before it is LAYOUT_SHIFT
EDGE_TOL = 1      # px the edges may move before it is EDGE_SHIFT
DE_TEXT = 10      # Lab colour gap of a letter part before it is reported
DE_RING = 10      # Lab colour gap of an object ring before it is reported
STYLE_MIN = 80    # % of fixed-UI pixels within CLOSE, after the shift, below which a box is STYLE_MISMATCH
MAX_SHIFT = 200   # px searched to MEASURE (never to hide) how far a box sits off its layout place
INK = 48          # channel gap from the row's plate colour that makes a pixel a letter
SHINE_L = 12      # L a plate pixel must be above its row's plate to count as shine
LINE_MATCH = 4    # px within which a live line is the same frame line as a concept line
ALPHA_VISIBLE = 16  # alpha above which a border pixel is visible art
CLIP_SHARE = 0.02   # share of one border that is visible before the asset counts as cut
BG = (24, 20, 36)
findings = []


def find(code, msg):
    findings.append(code)
    print(f'{code}: {msg}')


def parse_box(s):
    name, _, nums = s.rpartition('=')
    v = [int(round(float(n))) for n in nums.split(',')]
    if len(v) != 4 or v[2] <= v[0] or v[3] <= v[1]:
        raise argparse.ArgumentTypeError(f'want [name=]x0,y0,x1,y1 with x1>x0 and y1>y0, got {s!r}')
    return name or nums, v


def box_only(s):
    return parse_box(s)[1]


def load(path, width=None):
    im = Image.open(path).convert('RGB')
    if width and im.width != width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    return np.asarray(im, np.float32)


def load_pair(a):
    """Concept and live as float arrays, live scaled to the concept's width."""
    C = load(a.concept)
    return C, load(a.live, C.shape[1])


def resize(a, w, h):
    return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS), np.float32)


def fits(a, b, dx, dy):
    return b[0] + dx >= 0 and b[1] + dy >= 0 and b[2] + dx <= a.shape[1] and b[3] + dy <= a.shape[0]


def crop(a, b, dx=0, dy=0):
    x0, y0, x1, y1 = b
    if not fits(a, b, dx, dy):
        raise SystemExit(f'box {b} shifted by {dx},{dy} leaves the {a.shape[1]}x{a.shape[0]} picture')
    return a[y0 + dy:y1 + dy, x0 + dx:x1 + dx]


def gap(c, l):
    """Per-pixel max-channel gap; np.maximum over planes is ~11x faster than .max(axis=2) (550x520 float32: 0.9 ms vs 10.2 ms)."""
    d = np.abs(c - l)
    return np.maximum(np.maximum(d[..., 0], d[..., 1]), d[..., 2])


def changed_share(a, b, box):
    """Share (%) of the box's pixels that differ by more than CLOSE levels between two same-size pictures."""
    return float((gap(crop(a, box), crop(b, box)) > CLOSE).mean() * 100)


def scores(c, l, keep=None):
    """(mean max-channel gap 0-255, share of pixels within CLOSE levels) over `keep` (all pixels when None)."""
    d = gap(c, l)
    if keep is not None:
        d = d[keep]
    if d.size == 0:
        return float('nan'), float('nan')
    return float(d.mean()), float((d <= CLOSE).mean() * 100)


def best_shift(c, big, box, reach, keep=None):
    """Shift of `box` inside `big` whose pixels match `c` best (mean max-channel gap over `keep`)."""
    best = None
    x0, y0, x1, y1 = box
    for dy in range(-reach[1], reach[1] + 1):
        for dx in range(-reach[0], reach[0] + 1):
            if not fits(big, box, dx, dy):
                continue
            d = gap(big[y0 + dy:y1 + dy, x0 + dx:x1 + dx], c)
            g = d[keep].mean() if keep is not None else d.mean()
            if best is None or g < best[0] or (g == best[0] and abs(dx) + abs(dy) < abs(best[1]) + abs(best[2])):
                best = (g, dx, dy)
    return best


def measure_shift(c, big, box, reach, keep=None):
    """Coarse search at quarter size, then a +-4 px search at full size around both the coarse pick and zero, so a
    box off the quarter-size grid can never lose its real zero-shift match."""
    q = 4
    small = lambda a: np.asarray(Image.fromarray(a.astype(np.uint8)).reduce(q), np.float32)
    k = None if keep is None else np.asarray(Image.fromarray(keep.astype(np.uint8) * 255).reduce(q)) > 127
    cb = [v // q for v in box]
    cs = small(c)[:cb[3] - cb[1], :cb[2] - cb[0]]
    coarse = best_shift(cs, small(big), [cb[0], cb[1], cb[0] + cs.shape[1], cb[1] + cs.shape[0]],
                        (reach[0] // q, reach[1] // q), None if k is None else k[:cs.shape[0], :cs.shape[1]])
    picks = [best_shift(c, big, box, (q, q), keep)]
    if coarse is not None:
        cx, cy = coarse[1] * q, coarse[2] * q
        fine = best_shift(c, big, [box[0] + cx, box[1] + cy, box[2] + cx, box[3] + cy], (q, q), keep)
        if fine:
            picks.append((fine[0], cx + fine[1], cy + fine[2]))
    picks = [p for p in picks if p]
    if not picks:
        return 0, 0
    _, dx, dy = min(picks, key=lambda p: (p[0], abs(p[1]) + abs(p[2])))
    return dx, dy


def heat(c, l):
    h = np.clip(gap(c, l) * 2, 0, 255).astype(np.uint8)
    return np.dstack([h] * 3)


def page(rows, out, scale=1):
    """rows: [(title, [(label, HxWx3 array), ...]), ...] -> one PNG."""
    pad, head = 10, 34
    rows = [(t, [(n, np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize(
        (a.shape[1] * scale, a.shape[0] * scale), Image.NEAREST))) for n, a in ims]) for t, ims in rows]
    w = max(sum(a.shape[1] + pad for _, a in ims) for _, ims in rows) + pad
    h = sum(max(a.shape[0] for _, a in ims) + head + 18 for _, ims in rows) + pad
    S = Image.new('RGB', (max(w, 640), h), BG)
    D = ImageDraw.Draw(S)
    y = pad
    for title, ims in rows:
        D.text((pad, y), title, fill=(255, 220, 120))
        x = pad
        for name, a in ims:
            D.text((x, y + 16), name, fill=(255, 255, 255))
            S.paste(Image.fromarray(a), (x, y + head))
            x += a.shape[1] + pad
        y += max(a.shape[0] for _, a in ims) + head + 18
    S.save(out, compress_level=1)
    print(f'page: {out}')


# ---- colour ---------------------------------------------------------------------------------------------------------
def lab(rgb):
    c = np.asarray(rgb, np.float64) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]])
    xyz = xyz / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def describe(c_rgb, l_rgb):
    """Lab gap and what to change, e.g. 'dE 14: live is darker by L 12, greyer by C 6'."""
    a, b = lab(c_rgb), lab(l_rgb)
    de = float(np.linalg.norm(a - b))
    dl = b[0] - a[0]
    dc = np.hypot(b[1], b[2]) - np.hypot(a[1], a[2])
    dh = (np.degrees(np.arctan2(b[2], b[1]) - np.arctan2(a[2], a[1])) + 180) % 360 - 180
    parts = []
    if abs(dl) >= 4:
        parts.append(f'{"lighter" if dl > 0 else "darker"} by L {abs(dl):.0f}')
    if abs(dc) >= 4:
        parts.append(f'{"more saturated" if dc > 0 else "greyer"} by C {abs(dc):.0f}')
    if abs(dh) >= 8 and min(np.hypot(a[1], a[2]), np.hypot(b[1], b[2])) > 8:
        parts.append(f'hue turned {dh:+.0f} deg')
    return de, f'dE {de:.0f}' + (': live is ' + ', '.join(parts) if parts else '')


# ---- masks and edges ------------------------------------------------------------------------------------------------
def grow(m, r):
    """Dilate (r > 0) or erode (r < 0) a bool mask by |r| px with a square kernel."""
    if r == 0:
        return m
    im = Image.fromarray(m.astype(np.uint8) * 255)
    f = ImageFilter.MaxFilter if r > 0 else ImageFilter.MinFilter
    return np.asarray(im.filter(f(2 * abs(r) + 1))) > 127


def trim(m, n=4):
    """Clear the outer n px of a mask (box borders cross only the plate)."""
    m[:n], m[-n:], m[:, :n], m[:, -n:] = False, False, False, False
    return m


def flood(seed, m):
    """The pixels of mask m joined to seed through m (8 neighbours)."""
    while True:
        nxt = grow(seed, 1) & m
        if (nxt == seed).all():
            return seed
        seed = nxt


def ink(a):
    """Letter pixels of a text box: far from the plate colour of their own row (the plate's left and right 4 px), so a
    plate with a vertical gradient still separates. Ink joined to the outer 5 px is plate art (a shine stripe), not
    letters; light and dark ink are followed apart, so a stripe touching a dark letter outline leaves the letters."""
    plate = np.median(np.concatenate([a[:, :4], a[:, -4:]], 1), axis=1)[:, None, :]
    m = np.abs(a - plate).max(axis=2) > INK
    light = a.sum(axis=2) > plate.sum(axis=2)
    border = ~trim(np.ones_like(m), 5)
    keep = [side & ~flood(side & border, side) for side in (m & light, m & ~light)]
    return keep[0] | keep[1]


def sobel_xy(a):
    g = a.mean(axis=2)
    p = np.pad(g, 1, mode='edge')
    gx = (p[:-2, 2:] + 2 * p[1:-1, 2:] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[1:-1, :-2] + p[2:, :-2])
    gy = (p[2:, :-2] + 2 * p[2:, 1:-1] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[:-2, 1:-1] + p[:-2, 2:])
    return np.abs(gx), np.abs(gy)


def edge_map(a):
    m = np.hypot(*sobel_xy(a))
    return m > max(60.0, np.percentile(m, 85))


def lines(profile, floor):
    """Positions of straight lines: local peaks of an edge profile above `floor`."""
    p = profile
    return [i for i in range(1, len(p) - 1) if p[i] > floor and p[i] >= p[i - 1] and p[i] > p[i + 1]]


def compare_lines(name, axis, pc, pl):
    """Match the concept's straight lines to live ones; report a missing, moved or extra frame line."""
    floor = 0.35 * max(pc.max(), pl.max())
    lc, ll = lines(pc, floor), lines(pl, floor)
    for x in lc:
        d = min(ll, key=lambda y: abs(y - x), default=None)
        if d is None or abs(d - x) > LINE_MATCH:
            find('LINE_MISSING', f'{name}: the concept has a {axis} line at {x} px that live lacks')
        elif abs(d - x) > EDGE_TOL:
            find('LINE_MOVED', f'{name}: the {axis} line at {x} px sits at {d} px in live; re-cut the frame from the concept')
    for y in ll:
        if all(abs(y - x) > LINE_MATCH for x in lc):
            find('LINE_EXTRA', f'{name}: live has a {axis} line at {y} px the concept lacks (a seam, a doubled border, '
                               'a slice edge); fix the 9-slice or the asset cut')


def overlay_edges(c, l):
    o = np.zeros(c.shape + (3,), np.float32)
    o[c] += (90, 200, 255)
    o[l] += (255, 110, 60)
    return np.clip(o, 0, 255)


def pair_crops(C, L, box, live_box, reach):
    """Concept crop and the live crop that matches it best within `reach` px of live_box (box when None)."""
    c = crop(C, box)
    lb = live_box or box
    if (lb[2] - lb[0], lb[3] - lb[1]) != (c.shape[1], c.shape[0]):
        return c, resize(crop(L, lb), c.shape[1], c.shape[0]), 0, 0
    _, dx, dy = best_shift(c, L, lb, (reach, reach))
    return c, crop(L, lb, dx, dy), dx, dy


# ---- modes ----------------------------------------------------------------------------------------------------------
def cmd_screen(a):
    C, L = load_pair(a)
    lift = {'top': 0, 'center': (L.shape[0] - C.shape[0]) // 2, 'bottom': L.shape[0] - C.shape[0]}[a.anchor]
    masked = np.zeros(C.shape[:2], bool)
    for _, (x0, y0, x1, y1) in a.mask:
        masked[y0:y1, x0:x1] = True
    boxes = a.box or [('screen', [0, 0, C.shape[1], C.shape[0]])]
    Lb = L[lift:] if lift >= 0 else np.pad(L, ((-lift, 0), (0, 0), (0, 0)), mode='edge')  # live in concept rows
    reach = (min(MAX_SHIFT, 64), MAX_SHIFT)
    # edge-padded copy so a box that touches the capture's border (a full-width HUD) can still be measured as moved
    Lp = np.pad(Lb, ((reach[1], reach[1]), (reach[0], reach[0]), (0, 0)), mode='edge')
    rows = []
    for name, b in boxes:
        c = crop(C, b)
        l = crop(Lb, b)
        keep = ~crop(masked[..., None], b)[..., 0]
        full, fixed = scores(c, l), scores(c, l, keep)
        if not keep.any():  # all level content: no fixed UI to place or judge
            print(f'{name}: fully masked; nothing to judge')
            continue
        pb = [b[0] + reach[0], b[1] + reach[1], b[2] + reach[0], b[3] + reach[1]]
        dx, dy = measure_shift(c, Lp, pb, reach, None if keep.all() else keep)
        styled = crop(Lp, pb, dx, dy)
        style = scores(c, styled, keep)
        line = (f'{name}: layout full {full[1]:.1f}% / fixed UI {fixed[1]:.1f}% within {CLOSE} levels '
                f'(gap {full[0]:.1f} / {fixed[0]:.1f}); measured shift dx {dx:+d} dy {dy:+d}; '
                f'style after that shift {style[1]:.1f}% fixed UI')
        print(line)
        if max(abs(dx), abs(dy)) > SHIFT_TOL:
            find('LAYOUT_SHIFT', f'{name} sits {dx:+d},{dy:+d} px from the concept place; move it, do not re-crop')
        if style[1] < STYLE_MIN:  # NaN (all masked) compares False and never fires
            find('STYLE_MISMATCH', f'{name}: only {style[1]:.0f}% of the fixed UI matches the concept even after the '
                                   'shift: an element is missing or drawn differently; check it with text, edges or object')
        shade = c.copy()
        shade[~keep] = shade[~keep] * 0.35 + np.array([40, 60, 160]) * 0.65
        rows.append((line, [('concept (blue = masked)', shade), ('live at layout place', l),
                            ('overlay 50/50', (c + l) / 2), ('difference, layout', heat(c, l) * keep[..., None]),
                            (f'difference, style ({dx:+d},{dy:+d})', heat(c, styled) * keep[..., None])]))
    if rows:
        page(rows, a.out)


def text_parts(x, m):
    """One side's text read through its own letter mask m: {part: mean RGB, or None when the part is empty} for the
    letter fill thirds, the 1-4 px rings inside and outside the letter edge and the plate; the letter fill's top minus
    bottom L (None when letters under 3 px tall leave a third empty); and the share of plate pixels lighter than their
    own row's plate by SHINE_L+ (gloss, a shine stripe)."""
    grown = {r: grow(m, r) for r in range(-4, 6)}  # grown[r]: m dilated by r px, eroded when r < 0
    fill = grown[-2] if grown[-2].any() else m
    ys = np.nonzero(fill.any(axis=1))[0]
    cuts = np.linspace(ys[0], ys[-1] + 1, 4).astype(int)
    parts = {}
    for i, part in enumerate(('top', 'middle', 'bottom')):
        band = np.zeros_like(fill)
        band[cuts[i]:cuts[i + 1]] = True
        parts[f'letter fill {part}'] = band & fill
    for r in range(1, 5):
        parts[f'outline ring {r} px inside the letter edge'] = grown[1 - r] & ~grown[-r]
        parts[f'shadow/glow ring {r} px outside the letter edge'] = grown[r] & ~grown[r - 1]
    plate = parts['plate'] = trim(~grown[5])
    L_ = lab(x)[..., 0]
    with warnings.catch_warnings():  # rows with no plate pixel give NaN and never count
        warnings.simplefilter('ignore', RuntimeWarning)
        row = np.nanmedian(np.where(plate, L_, np.nan), axis=1)[:, None]
    means = {k: x[v].mean(axis=0) if v.any() else None for k, v in parts.items()}
    top, bottom = means['letter fill top'], means['letter fill bottom']
    fade = None if top is None or bottom is None else lab(top)[0] - lab(bottom)[0]
    return means, fade, float(((L_ - row) > SHINE_L)[plate].mean() * 100)


def cmd_text(a):
    """Letters are found on each side on its own, so a changed value in the same style (Level 1 against Level 12) is
    no finding. The numbers say what colour each side draws its letters, outline, glow and plate."""
    C, L = load_pair(a)
    name, b = a.box
    c, l, _, _ = pair_crops(C, L, b, a.live_box, 12)
    mc, ml = ink(c), ink(l)
    if mc.sum() < 30:
        raise SystemExit(f'{name}: no letters found; the box border must cross only the plate around the text')
    if ml.sum() < 30:
        find('TEXT_MISSING', f'{name}: live shows no letters in the box: the text is missing or nearly its plate colour')
    else:
        (pc, cg, sc), (pl, lg, sl) = text_parts(c, mc), text_parts(l, ml)
        for part, cm in pc.items():
            if cm is None or pl[part] is None:
                continue
            de, msg = describe(cm, pl[part])
            if de > DE_TEXT:
                code = 'TEXT_COLOUR' if part.startswith('letter') else 'PLATE_COLOUR' if part == 'plate' else 'TEXT_EDGE'
                find(code, f'{name} {part} {msg}')
            else:
                print(f'{name}: {part} {msg}')
        if cg is not None and lg is not None:
            print(f'{name}: letter fill top minus bottom L: concept {cg:+.0f}, live {lg:+.0f}')
            if abs(cg) >= 8 and abs(lg) < abs(cg) / 2:
                find('GRADIENT_MISSING', f'{name} concept letters change {cg:+.0f} L top to bottom, live {lg:+.0f}; add it')
            elif abs(lg) >= 8 and abs(cg) < abs(lg) / 2:
                find('GRADIENT_EXTRA', f'{name} live letters change {lg:+.0f} L top to bottom, concept {cg:+.0f}; remove it')
        print(f'{name}: plate highlight share concept {sc:.1f}%, live {sl:.1f}%')
        if abs(sc - sl) > 3:
            find('PLATE_SHINE', f'{name} plate highlights cover {sl:.1f}% live vs {sc:.1f}% concept; match the shine')
    page([(f'{name}: text style', [('concept', c), ('live (aligned)', l), ('letters found in concept', mc[..., None] * c),
                                    ('letters found in live', ml[..., None] * l), ('difference', heat(c, l))])],
         a.out, a.zoom)


def cmd_edges(a):
    """The live crop is first placed where its colours match best (screen mode judges that placement). Then only
    edges count: frame lines that still sit elsewhere, lines one side lacks, and a side that ends early."""
    C, L = load_pair(a)
    name, b = a.box
    c, l, px, py = pair_crops(C, L, b, a.live_box, 8)
    ce, le = edge_map(c), edge_map(l)
    hits = []
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            sl = np.roll(np.roll(le, -dy, 0), -dx, 1)
            hits.append(((ce & sl).sum(), -abs(dx) - abs(dy), dx, dy))
    _, _, dx, dy = max(hits)
    near = lambda x, y: (x & grow(y, 1)).sum() / x.sum() * 100 if x.any() else 100.0  # no edges: nothing missing
    found, extra = near(ce, le), near(le, ce)
    print(f'{name}: placed {px:+d},{py:+d} px from the box; concept edges found in live {found:.1f}%, live edges '
          f'found in concept {extra:.1f}%; lines line up best at {dx:+d},{dy:+d}')
    if max(abs(dx), abs(dy)) > EDGE_TOL:
        find('EDGE_SHIFT', f'{name} lines sit {dx:+d},{dy:+d} px off inside the element: the frame or the asset is cut '
                           'or scaled differently; re-cut it from the concept')
    elif min(found, extra) < 85:
        find('EDGE_MISMATCH', f'{name}: {100 - found:.0f}% of the concept lines are missing in live and '
                              f'{100 - extra:.0f}% of the live lines are not in the concept; see the edges panel')
    h, w = ce.shape
    for side, cut in (('left', np.s_[:, :w // 3]), ('right', np.s_[:, w - w // 3:]), ('top', np.s_[:h // 3]),
                      ('bottom', np.s_[h - h // 3:])):
        if ce[cut].sum() >= 10 and near(ce[cut], le[cut]) < 80:
            find(f'CUT_{side.upper()}', f'{name}: only {near(ce[cut], le[cut]):.0f}% of the concept edges on the {side} '
                                        'third are in live: the asset is cut there or something is drawn over it; re-cut '
                                        'it with padding, widen its mask or fix the draw order')
    (cx, cy), (lx, ly) = sobel_xy(c), sobel_xy(l)
    compare_lines(name, 'vertical', cx.mean(axis=0), lx.mean(axis=0))
    compare_lines(name, 'horizontal', cy.mean(axis=1), ly.mean(axis=1))
    page([(f'{name}: edges (blue = concept only, orange = live only, white = both)',
           [('concept', c), ('live (placed)', l), ('edges', overlay_edges(ce, le)), ('difference', heat(c, l))])],
         a.out, a.zoom)


def cmd_object(a):
    C, L = load_pair(a)
    S = 128
    yy, xx = np.mgrid[0:S, 0:S]
    r = np.hypot(yy - (S - 1) / 2, xx - (S - 1) / 2) / (S / 2)
    names = ('highlight', 'inner body', 'body', 'outer body', 'rim', 'edge')
    bands = np.linspace(0, 1, len(names) + 1)
    rows = []
    for name, cb, lb in a.pair:
        c = crop(C, cb)
        # bring the live object and a margin around it to the concept's size, then centre it on the concept
        fx, fy = c.shape[1] / (lb[2] - lb[0]), c.shape[0] / (lb[3] - lb[1])
        mx, my = (lb[2] - lb[0]) // 6, (lb[3] - lb[1]) // 6
        wb = [max(lb[0] - mx, 0), max(lb[1] - my, 0), min(lb[2] + mx, L.shape[1]), min(lb[3] + my, L.shape[0])]
        w = resize(crop(L, wb), round((wb[2] - wb[0]) * fx), round((wb[3] - wb[1]) * fy))
        x0, y0 = round((lb[0] - wb[0]) * fx), round((lb[1] - wb[1]) * fy)
        sb = [x0, y0, x0 + c.shape[1], y0 + c.shape[0]]
        fit = best_shift(c, w, sb, (c.shape[1] // 6, c.shape[0] // 6))
        if fit is None:
            raise SystemExit(f'{name}: the live box {lb} does not fit the live picture once scaled to the concept box')
        _, dx, dy = fit
        c, l = resize(c, S, S), resize(crop(w, sb, dx, dy), S, S)
        for i, ring in enumerate(names):
            m = (r >= bands[i]) & (r < bands[i + 1])
            de, msg = describe(c[m].mean(axis=0), l[m].mean(axis=0))
            if de > DE_RING:
                find('OBJECT_RING', f'{name} {ring} {msg}')
            else:
                print(f'{name}: {ring} {msg}')
        spot = lambda x: np.unravel_index(np.argmax(x.mean(axis=2) * (r < 0.9)), (S, S))
        (cy, cx), (ly, lx) = spot(c), spot(l)
        print(f'{name}: brightest spot concept at {cx},{cy}, live at {lx},{ly} (of {S}x{S})')
        if np.hypot(cx - lx, cy - ly) > S * 0.12:
            find('HIGHLIGHT_MOVED', f'{name} brightest spot sits at {lx},{ly} live vs {cx},{cy} concept; move the shine')
        rows.append((f'{name}', [('concept', c), ('live', l), ('difference', heat(c, l))]))
    page(rows, a.out, 2)


def cmd_clip(a):
    for path in a.assets:
        im = Image.open(path)
        if im.mode in ('P', 'LA', 'PA') or 'transparency' in im.info:  # palette or grey PNGs keep alpha elsewhere
            im = im.convert('RGBA')
        if 'A' not in im.getbands():
            print(f'{path}: no alpha channel; check its edges with the edges mode instead')
            continue
        al = np.asarray(im.getchannel('A'))
        cut = False
        for side, line in (('top', al[0]), ('bottom', al[-1]), ('left', al[:, 0]), ('right', al[:, -1])):
            share = (line > ALPHA_VISIBLE).mean()
            if share > CLIP_SHARE:
                cut = True
                find('CLIPPED_ASSET', f'{path} has visible pixels on {share * 100:.0f}% of its {side} border: the art '
                                      'was cut there; re-cut or regenerate it with transparent padding')
        if not cut:
            print(f'{path}: every border is transparent')


def cmd_motion(a):
    A = load(a.before)
    B = load(a.after, A.shape[1])[:A.shape[0]]
    changed = changed_share(A, B, a.box or [0, 0, A.shape[1], A.shape[0]])
    print(f'{changed:.2f}% of the region changed')
    if a.expect == 'moving' and changed < 1:
        find('STATIC', f'the region did not change ({changed:.2f}%): the carousel or animation does not move; '
                       'check its input handler and ticker')
    if a.expect == 'still' and changed > 0.5:
        find('MOVING', f'{changed:.2f}% changed between two captures: pause the animation (or wait for idle) and capture '
                       'again before comparing')


def cmd_labels(a):
    """Pixels cannot tell a live number from one painted into the art under it; with the labels hidden they can."""
    S, H = load(a.shown), load(a.hidden)
    if S.shape != H.shape:
        raise SystemExit(f'{a.hidden} is {H.shape[1]}x{H.shape[0]}, {a.shown} is {S.shape[1]}x{S.shape[0]}: '
                         'capture both the same way')
    rows = []
    for name, b in a.box:
        changed = changed_share(S, H, b)
        if changed < 1:
            find('NOT_HIDDEN', f'{name}: only {changed:.2f}% of the box changed. Either the hide missed the label '
                               '(capture again), or the art has the same value painted under it (open the art file)')
        else:
            print(f'{name}: read its hidden crop on the page; a letter or number left there is painted into the art')
        x0, y0, x1, y1 = b
        pad = (y1 - y0) // 2  # a baked value can be larger than the live label
        wide = (max(0, x0 - pad), max(0, y0 - pad), min(S.shape[1], x1 + pad), min(S.shape[0], y1 + pad))
        rows.append((f'{name}: {changed:.0f}% of the box changed',
                     [('shown', crop(S, wide)), ('labels hidden', crop(H, wide))]))
    page(rows, a.out, a.zoom)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = p.add_subparsers(dest='mode', required=True)

    def pair_args(s):
        s.add_argument('concept')
        s.add_argument('live')
        s.add_argument('--out', required=True)

    s = sub.add_parser('screen')
    s.set_defaults(fn=cmd_screen)
    pair_args(s)
    s.add_argument('--box', type=parse_box, action='append', default=[])
    s.add_argument('--mask', type=parse_box, action='append', default=[])
    s.add_argument('--anchor', choices=('top', 'center', 'bottom'), default='top')
    for mode in ('text', 'edges'):
        s = sub.add_parser(mode)
        s.set_defaults(fn=cmd_text if mode == 'text' else cmd_edges)
        pair_args(s)
        s.add_argument('--box', type=parse_box, required=True)
        s.add_argument('--live-box', type=box_only)
        s.add_argument('--zoom', type=int, default=3)
    s = sub.add_parser('object')
    s.set_defaults(fn=cmd_object)
    pair_args(s)

    def pair(v):
        name, _, boxes = v.partition('=')
        cb, _, lb = boxes.partition('@')
        if not lb:
            raise argparse.ArgumentTypeError(f'want name=CONCEPT_BOX@LIVE_BOX, got {v!r}')
        return name, box_only(cb), box_only(lb)
    s.add_argument('--pair', type=pair, action='append', required=True)
    s = sub.add_parser('clip')
    s.set_defaults(fn=cmd_clip)
    s.add_argument('assets', nargs='+')
    s = sub.add_parser('motion')
    s.set_defaults(fn=cmd_motion)
    s.add_argument('before')
    s.add_argument('after')
    s.add_argument('--box', type=box_only)
    s.add_argument('--expect', choices=('still', 'moving'), required=True)
    s = sub.add_parser('labels')
    s.set_defaults(fn=cmd_labels)
    s.add_argument('shown')
    s.add_argument('hidden')
    s.add_argument('--out', required=True)
    s.add_argument('--box', type=parse_box, action='append', required=True)
    s.add_argument('--zoom', type=int, default=3)
    a = p.parse_args(argv)
    try:
        a.fn(a)
    except (OSError, SystemExit) as e:
        print(f'error: {e}', file=sys.stderr)
        return 2
    return 1 if findings else 0


if __name__ == '__main__':
    sys.exit(main())
