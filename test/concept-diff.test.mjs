/**
 * skills/concept-diff on synthetic pictures: a window 48 px off its layout place is LAYOUT_SHIFT (the old slide-to-fit
 * tool scored it as a match); masked level content leaves the fixed-UI score at 100%; flat letters against gradient
 * letters, a moved frame line, a coin cut on the right, a darker bead body, a cut asset file and a carousel that does
 * not move are each reported. text-overlap.js lists stacked Pixi labels and labels on art; `labels` shows a label's
 * box shown and hidden.
 *
 * The picture tests need python3 with numpy + Pillow; without them they are skipped, not passed.
 * Run: node --test test/concept-diff.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { after, test } from 'node:test';

const DIR = path.resolve(import.meta.dirname, '../skills/concept-diff');
const ready = spawnSync('python3', ['-c', 'import numpy, PIL'], { encoding: 'utf8' }).status === 0;
const skip = ready ? false : 'needs python3 with numpy + Pillow';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'concept-diff-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const at = (f) => path.join(tmp, f);
const diff = (...args) => spawnSync('python3', [path.join(DIR, 'concept_diff.py'), ...args], { encoding: 'utf8' });

// Each picture: a sky-blue screen with a cream window; `kind` picks what differs.
const MAKE = `
import sys, numpy as np
from PIL import Image, ImageDraw
out, kind = sys.argv[1], sys.argv[2]
im = Image.new('RGB', (300, 500), (120, 190, 240)); d = ImageDraw.Draw(im)
dy = 48 if kind == 'moved' else 0
d.rounded_rectangle((50, 150 + dy, 250, 330 + dy), 18, fill=(250, 238, 210), outline=(150, 90, 40), width=4)
d.rectangle((70, 175 + dy, 230, 200 + dy), fill=(80, 170, 60))
if kind == 'pieces':
    d.ellipse((100, 230, 140, 270), fill=(220, 40, 40))
# A label: cream letters on a green plate. 'gradient' fades them top to bottom, 'short' is a shorter value, 'plate'
# has no letters, 'outlined' draws them in a dark outline, 'stripe' adds a light shine stripe touching that outline.
if kind in ('flat', 'gradient', 'short', 'plate', 'outlined', 'stripe'):
    im = Image.new('RGB', (120, 60), (60, 160, 60)); a = np.asarray(im).copy()
    if kind == 'stripe':
        a[:, 100:108] = (170, 230, 170)
    if kind in ('outlined', 'stripe'):
        a[13:47, 18:100] = (20, 70, 20)
    for x0 in {'short': (20, 50), 'plate': ()}.get(kind, (20, 50, 80)):
        for y in range(15, 45):
            a[y, x0:x0 + 18] = (255, 250 - 3 * (y - 15), 220 - 5 * (y - 15)) if kind == 'gradient' else (255, 250, 220)
    im = Image.fromarray(a)
if kind in ('frame', 'frame-moved'):  # a pill with an inner border line
    im = Image.new('RGB', (120, 60), (250, 238, 210)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 119, 59), outline=(150, 90, 40), width=3)
    y = 14 if kind == 'frame' else 18
    d.line((6, y, 113, y), fill=(150, 90, 40), width=2)
if kind in ('coin', 'coin-cut'):
    im = Image.new('RGB', (80, 80), (120, 190, 240)); d = ImageDraw.Draw(im)
    d.ellipse((15, 15, 65, 65), fill=(240, 190, 40), outline=(160, 100, 20), width=3)
    if kind == 'coin-cut':
        d.rectangle((52, 0, 80, 80), fill=(120, 190, 240))
if kind in ('bead', 'bead-dark'):
    im = Image.new('RGB', (200, 200), (250, 238, 210)); d = ImageDraw.Draw(im)
    x = 20 if kind == 'bead' else 110
    d.ellipse((x, 60, x + 64, 124), fill=(40, 180, 220) if kind == 'bead' else (20, 90, 120))
    d.ellipse((x + 16, 70, x + 30, 84), fill=(255, 255, 255))
if kind in ('asset', 'asset-cut'):
    im = Image.new('RGBA', (40, 40), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((5, 5, 35 if kind == 'asset' else 50, 35), fill=(240, 190, 40, 255))
im.save(out)
`;
const pic = (name, kind) => {
  const out = at(`${name}.png`);
  if (!fs.existsSync(out)) assert.equal(spawnSync('python3', ['-c', MAKE, out, kind]).status, 0);
  return out;
};

test('a window 48 px below its concept place is LAYOUT_SHIFT, not a match', { skip }, () => {
  const r = diff('screen', pic('concept', 'base'), pic('moved', 'moved'), '--out', at('s.png'),
    '--box', 'window=40,140,260,340', '--anchor', 'top');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /LAYOUT_SHIFT: window sits \+0,\+48 px/);
  assert.ok(fs.existsSync(at('s.png')));
  const same = diff('screen', pic('concept', 'base'), pic('concept', 'base'), '--out', at('s0.png'));
  assert.equal(same.status, 0, same.stdout + same.stderr);
});

test('masked level content keeps the fixed-UI score at 100% while the full score drops', { skip }, () => {
  const r = diff('screen', pic('concept', 'base'), pic('pieces', 'pieces'), '--out', at('m.png'),
    '--box', 'window=40,140,260,340', '--mask', 'board pieces=90,220,150,280');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const [, full, fixed] = r.stdout.match(/layout full ([\d.]+)% \/ fixed UI ([\d.]+)%/);
  assert.equal(Number(fixed), 100);
  assert.ok(Number(full) < 100);
});

test('flat letters against gradient letters are GRADIENT_MISSING', { skip }, () => {
  const r = diff('text', pic('grad', 'gradient'), pic('flat', 'flat'), '--out', at('t.png'), '--box', 'label=0,0,120,60');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /GRADIENT_MISSING: label/);
  // a shorter value in the same style (Level 1 against Level 12) is no finding: each side's letters are its own
  const v = diff('text', pic('flat', 'flat'), pic('short', 'short'), '--out', at('t2.png'), '--box', 'label=0,0,120,60');
  assert.equal(v.status, 0, v.stdout + v.stderr);
  const gone = diff('text', pic('flat', 'flat'), pic('plate', 'plate'), '--out', at('t3.png'), '--box', 'label=0,0,120,60');
  assert.equal(gone.status, 1, gone.stdout + gone.stderr);
  assert.match(gone.stdout, /TEXT_MISSING: label/);
});

test('a light stripe on the live plate is PLATE_SHINE; letters whose outline it touches still count', { skip }, () => {
  const r = diff('text', pic('outlined', 'outlined'), pic('stripe', 'stripe'), '--out', at('t4.png'),
    '--box', 'label=0,0,120,60');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /PLATE_SHINE: label/);
  assert.doesNotMatch(r.stdout, /TEXT_MISSING|TEXT_COLOUR/);
});

test('a frame line 4 px lower is LINE_MOVED; a coin cut on the right is CUT_RIGHT', { skip }, () => {
  const f = diff('edges', pic('frame', 'frame'), pic('frame-moved', 'frame-moved'), '--out', at('e.png'),
    '--box', 'pill=0,0,120,60');
  const [, was, now] = f.stdout.match(/LINE_MOVED: pill: the horizontal line at (\d+) px sits at (\d+) px/) ?? [];
  assert.equal(now - was, 4, f.stdout + f.stderr);
  const c = diff('edges', pic('coin', 'coin'), pic('coin-cut', 'coin-cut'), '--out', at('c.png'), '--box', 'coin=0,0,80,80');
  assert.match(c.stdout, /CUT_RIGHT: coin/, c.stdout + c.stderr);
  const same = diff('edges', pic('coin', 'coin'), pic('coin', 'coin'), '--out', at('c0.png'), '--box', 'coin=0,0,80,80');
  assert.equal(same.status, 0, same.stdout + same.stderr);
});

test('a darker bead body elsewhere on the screen is OBJECT_RING darker', { skip }, () => {
  const r = diff('object', pic('bead', 'bead'), pic('bead-dark', 'bead-dark'), '--out', at('o.png'),
    '--pair', 'blue idle=16,56,88,128@104,54,176,126');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /OBJECT_RING: blue idle body dE \d+: live is darker/);
});

test('an asset whose art touches its border is CLIPPED_ASSET', { skip }, () => {
  const r = diff('clip', pic('asset', 'asset'), pic('asset-cut', 'asset-cut'));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /asset\.png: every border is transparent/);
  assert.match(r.stdout, /CLIPPED_ASSET: .*asset-cut\.png .* right border/);
});

test('a carousel that does not move after a swipe is STATIC', { skip }, () => {
  const r = diff('motion', pic('concept', 'base'), pic('concept', 'base'), '--expect', 'moving');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /STATIC/);
  assert.equal(diff('motion', pic('concept', 'base'), pic('moved', 'moved'), '--expect', 'moving').status, 0);
});

test('text-overlap.js lists stacked labels and labels on art, and hides and shows them', () => {
  const box = (x, y, w, h) => () => ({ x, y, width: w, height: h });
  const label = (text, b, extra = {}) => ({ text, getBounds: b, children: [], ...extra });
  const coin = { texture: { label: 'coin.png' }, getBounds: box(100, 300, 80, 30), children: [] };
  const app = (children) => ({ stage: { children }, screen: { width: 400 },
    canvas: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800 }) } });
  const run = (a, ctx = {}) => JSON.parse(JSON.stringify(vm.runInNewContext(
    fs.readFileSync(path.join(DIR, 'text-overlap.js'), 'utf8'), Object.assign(ctx, { __PIXI_APP__: a, Math }))));
  const labels = [label('2,000', box(100, 300, 80, 30)), label('2,500', box(104, 302, 80, 30)),
    label('Shop', box(10, 10, 60, 30)), label('hidden', box(100, 300, 80, 30), { visible: false })];
  const ctx = {};
  const out = run(app([coin, ...labels]), ctx);
  assert.deepEqual(out.stacked.map((s) => [s.a.text, s.b.text]), [['2,000', '2,500']]);
  assert.deepEqual(out.onArt.map((t) => [t.text, t.art]), [['2,000', ['coin.png']], ['2,500', ['coin.png']]]);
  assert.equal(out.onArt[0].box, '210,620,370,680');  // stage px x2 (800 css px / 400 screen px) + canvas offset
  ctx.__liveTexts.hide();
  assert.deepEqual(labels.map((l) => l.visible), [false, false, false, false]);
  ctx.__liveTexts.show();
  assert.deepEqual(labels.map((l) => l.visible), [true, true, true, false]);
  // the review's case: a number painted into the coin art under one live label has no second text to stack with
  const one = run(app([coin, label('2,000', box(100, 300, 80, 30))]));
  assert.deepEqual([one.stacked.length, one.onArt.length], [0, 1]);
  assert.throws(() => run(undefined), /__PIXI_APP__ is not set/);
});

test('labels shows each label box shown and hidden; a box that did not change is NOT_HIDDEN', { skip }, () => {
  const r = diff('labels', pic('flat', 'flat'), pic('plate', 'plate'), '--out', at('l.png'), '--box', '2,000=10,10,110,50');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /2,000: read its hidden crop/);
  assert.ok(fs.existsSync(at('l.png')));
  const same = diff('labels', pic('flat', 'flat'), pic('flat', 'flat'), '--out', at('l2.png'), '--box', '2,000=10,10,110,50');
  assert.equal(same.status, 1, same.stdout + same.stderr);
  assert.match(same.stdout, /NOT_HIDDEN: 2,000/);
});

test('a missing picture or a box outside the picture exits 2 with one error line, not a traceback', { skip }, () => {
  const r = diff('screen', at('nope.png'), pic('concept', 'base'), '--out', at('x.png'));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /^error: /);
  const off = diff('screen', pic('concept', 'base'), pic('concept', 'base'), '--out', at('x.png'), '--box', 'w=0,0,900,900');
  assert.equal(off.status, 2, off.stdout + off.stderr);
  assert.ok(!fs.existsSync(at('x.png')), 'no page is written for bad input');
});

test('a fixed UI drawn differently in place is STYLE_MISMATCH; object boxes of different shapes still compare', { skip }, () => {
  const r = diff('screen', pic('concept', 'base'), pic('bead', 'bead'), '--out', at('y.png'), '--box', 'w=0,0,200,200');
  assert.match(r.stdout, /STYLE_MISMATCH: w: only \d+% of the fixed UI matches/, r.stdout + r.stderr);
  const o = diff('object', pic('bead', 'bead'), pic('bead', 'bead'), '--out', at('o2.png'),
    '--pair', 'tall=16,40,88,140@16,56,88,128');
  assert.ok(o.status === 0 || o.status === 1, o.stdout + o.stderr);
  assert.match(o.stdout, /tall: brightest spot/);
});

test('identical textured pictures, a fully masked box and two flat crops give no finding', { skip }, () => {
  const noise = at('noise.png');
  assert.equal(spawnSync('python3', ['-c', `import numpy as np; from PIL import Image
Image.fromarray(np.random.default_rng(3).integers(0, 256, (100, 100, 3), dtype=np.uint8)).save('${noise}')`]).status, 0);
  const n = diff('screen', noise, noise, '--out', at('n.png'), '--box', 'tex=19,19,39,39');
  assert.equal(n.status, 0, n.stdout + n.stderr);
  const m = diff('screen', pic('concept', 'base'), pic('pieces', 'pieces'), '--out', at('m2.png'),
    '--box', 'board=90,220,150,280', '--mask', 'pieces=90,220,150,280');
  assert.equal(m.status, 0, m.stdout + m.stderr);
  assert.match(m.stdout, /board: fully masked/);
  const f = diff('edges', pic('concept', 'base'), pic('concept', 'base'), '--out', at('f.png'), '--box', 'sky=0,0,40,40');
  assert.equal(f.status, 0, f.stdout + f.stderr);
});

test('a full-width HUD element moved sideways is LAYOUT_SHIFT; a palette PNG cut at its border is CLIPPED_ASSET', { skip }, () => {
  const make = (out, x, pal) => assert.equal(spawnSync('python3', ['-c', `from PIL import Image, ImageDraw
im = Image.new('RGBA' if ${pal} else 'RGB', (300, 80), (0, 0, 0, 0) if ${pal} else (40, 60, 120))
ImageDraw.Draw(im).rectangle((${x}, 20, ${x} + 40, 60), fill=(255, 255, 255, 255) if ${pal} else (255, 255, 255))
(im.convert('P') if ${pal} else im).save('${out}', transparency=0) if ${pal} else im.save('${out}')`]).status, 0);
  make(at('hud-a.png'), 130, 'False');
  make(at('hud-b.png'), 150, 'False');
  const r = diff('screen', at('hud-a.png'), at('hud-b.png'), '--out', at('h.png'), '--box', 'hud=0,0,300,80');
  assert.match(r.stdout, /LAYOUT_SHIFT: hud sits \+20,\+0 px/, r.stdout + r.stderr);
  make(at('pal-cut.png'), 270, 'True');
  const c = diff('clip', at('pal-cut.png'));
  assert.match(c.stdout, /CLIPPED_ASSET: .*pal-cut\.png .* right border/, c.stdout + c.stderr);
});

// The step runs by itself only when each place that builds or checks a screen names it.
test('the asset, code, polish, Unity and verify steps and /make-game all send the agent here', () => {
  const root = path.resolve(DIR, '../..');
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  for (const f of ['commands/make-game.md', 'skills/phases/assets/SKILL.md', 'skills/phases/code/SKILL.md',
    'skills/phases/polish/SKILL.md', 'skills/unity/SKILL.md']) {
    assert.ok(read(f).includes('skills/concept-diff/SKILL.md'), f);
  }
  assert.ok(read('skills/game-verify/SKILL.md').includes('../concept-diff/SKILL.md'));
  // The phases name these two sections.
  const skill = read('skills/concept-diff/SKILL.md');
  assert.match(skill, /^## 1\. Measure the parts before you build them$/m);
  assert.ok(skill.includes('under "UI parts"') && read('skills/phases/code/SKILL.md').includes('Read "UI parts"'));
});
