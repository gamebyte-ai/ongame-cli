import {Random} from '../random.mjs';
import {shells} from './shells.mjs';

// What goes up when nobody launches anything, in the finale and in the breakdown. A launch is
// described in show.mjs. Places are in metres. The middle of the bridge is at x = 0, the barges in front of it at z = -700 and those behind it around -1800.

const gold = ['#ffb45a', '#ffd9a0'], red = ['#ff3a22', '#ffd08a'], blue = ['#3a7dff', '#dfe8ff'], green = ['#2fe070', '#ffe08a'], violet = ['#a24dff', '#ffd0ff'], teal = ['#28d0e8', '#ffffff'], pink = ['#ff3d8c', '#ffe0b0'];
export const palette = [red, blue, green, violet, teal, pink, ['#ffb04a', '#fff0d0'], ['#ff7a2a', '#ffe9b0']];
export const colorsFor = (key, random) => key === 'willow' || key === 'palm' ? gold : random.pick(palette);

// The show runs from the clock alone, like everything else: slot number 12 always holds the same
// shells, whether time gets there forward or backward.
const slot = 1.75, kinds = ['chrysanthemum', 'chrysanthemum', 'willow', 'peony', 'chrysanthemum', 'palm', 'crossette', 'willow', 'ring', 'peony', 'strobe', 'heart'];
export function showAt(clock) {
  const list = [];
  for (let i = Math.max(0, Math.floor((clock - 20) / slot)); i * slot < clock + 3; i++) {
    const random = new Random(i * 7919 + 5), burst = 1.6 + i * slot + random.range(-.2, .2), key = i % 14 === 6 ? 'ball' : i % 2 ? random.pick(kinds) : kinds[i % kinds.length], size = random.range(.85, 1.15);
    // One in three goes up behind the bridge.
    const behind = i % 3 === 1, at = behind ? [random.range(-60, 380), random.range(300, 390), random.range(-1850, -1680)] : [random.range(-260, 260), random.range(200, 285), random.range(-860, -700)];
    list.push({shell: shells[key], burst, at, size: behind ? size * 1.5 : size, seed: i * 31 + 7, colors: colorsFor(key, random)});
    // Now and then two more go up on either side.
    if (i % 5 === 4) for (const side of [-1, 1]) list.push({shell: shells.chrysanthemum, burst, at: [side * 330, 215, -860], size: .85, seed: i * 31 + 9 + side, colors: random.pick(palette)});
  }
  return list;
}

// The finale: colors first, then gold that falls to the water, and the ball last. The left and the right mirror each other. A `narrow` screen gets only what bursts
// near the middle, because all of it in one place would be a white cloud.
export function finaleAt(start, narrow = 1) {
  const both = (beat, key, [x, y, z], colors, size) => [-x, x].map(x => [beat, key, [x, y, z], colors, size]);
  const list = [
    [0, 'mine', [0, 5, -700], gold], ...both(0, 'mine', [150, 5, -700], gold), ...both(0, 'chrysanthemum', [200, 216, -740], red, 1.05),
    [1, 'chrysanthemum', [0, 262, -760], blue, 1.3], ...both(2, 'chrysanthemum', [330, 206, -860], teal, 1.05), ...both(3, 'chrysanthemum', [118, 318, -860], violet, .85),
    [4, 'mine', [0, 5, -700], gold], ...both(4, 'mine', [150, 5, -700], gold), ...both(4, 'mine', [300, 5, -700], gold),
    [5, 'palm', [0, 230, -740], gold, 1.3], ...both(6.5, 'willow', [232, 240, -790], gold, 1.12),
    [7.5, 'willow', [0, 270, -730], gold, 1.45], ...both(8.5, 'willow', [440, 220, -910], gold, 1.1), [11.5, 'ball', [0, 236, -690], gold, 1.2],
  ];
  return list.filter(([beat, , [x]]) => Math.abs(x) <= 130 + 400 * narrow && (narrow > .6 || beat !== 3 && beat !== 5)).map(([beat, key, [x, y, z], colors, size = 1], i) => ({shell: shells[key], burst: start + beat * .55, at: [x * Math.max(.75, narrow), y, z], colors, size, seed: 90 + i * 11, smoky: .2, ...key === 'mine' && {climb: 0}}));
}

// What each step of the breakdown shows: the second it bursts, what, where, in which colors and how large.
// One shell at a time, right above the middle of the bridge.
const middle = [0, 240, -700], twice = (key, a, b = a) => [[.45, key, middle, a, 1.15], [2.35, key, middle, b, 1.15]];
const steps = {
  flat: [[.1, 'chrysanthemum', middle, red, 1.15]],
  heat: twice('chrysanthemum', red, blue), bloom: twice('chrysanthemum', green, violet), randomness: twice('chrysanthemum', red, teal),
  glitter: [[.45, 'willow', middle, gold, 1.15], [2.35, 'chrysanthemum', middle, pink, 1.15]], crackle: [[.2, 'chrysanthemum', middle, gold, 1.15], [2.3, 'chrysanthemum', middle, teal, 1.15]],
  tail: [[.7, 'peony', [-132, 226, -720], red, 1], [.75, 'peony', [132, 226, -720], red, 1], [1.8, 'chrysanthemum', [0, 270, -720], gold, 1.1], [2.8, 'peony', [-132, 226, -720], blue, 1], [2.85, 'peony', [132, 226, -720], blue, 1]],
  // One of each pair bursts behind the camera, and lights the side of the tower that you see.
  light: [[.4, 'chrysanthemum', [236, 390, -1776], gold, 1.8], [.4, 'chrysanthemum', [930, 340, -1240], ['#ffd6a0', '#ffd9a0'], .8], [2.3, 'chrysanthemum', [236, 400, -1776], red, 1.8], [2.3, 'chrysanthemum', [640, 350, -1090], ['#ff6a40', '#ffd08a'], .8]],
  reflections: [[.4, 'chrysanthemum', [0, 176, -740], teal, 1.2], [2.3, 'chrysanthemum', [0, 184, -740], red, 1.2]],
  smoke: [[.4, 'chrysanthemum', middle, red, 1.1], [1.4, 'peony', [40, 226, -760], blue, 1.1], [2.6, 'willow', [-30, 250, -760], gold, 1.1]],
};
// `narrow` moves them toward the middle of a tall screen.
export function stepAt(key, start, narrow = 1) {
  return (steps[key] ?? twice('chrysanthemum', red)).map(([at, shell, [x, y, z], colors, size], i) => ({shell: shells[shell], burst: start + at, at: [x * narrow, y, z], colors, size, seed: 11 + i * 8, climb: Math.min(2.4, at)}));
}
