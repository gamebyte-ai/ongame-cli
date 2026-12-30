import {Random} from '../random.mjs';

// Every shell is the same thing with different numbers: a list of arrows, one per spark, and
// how those sparks burn. An arrow says which way a spark leaves and how fast compared with the
// others. Everything is in metres and seconds.
//
//   speed   how fast sparks leave       life    how long they burn
//   carry   how far until they're slow  lasts   how long their trail glows
//   split   when each breaks into four  pop     how much they crackle at the end
//   blink   how much they flicker       specks  how much glitter falls out of the trail
//   loose   how unevenly they fly       ember   whether the trail is glowing dust (1) or keeps the
//                                               color the spark had there (0)
//   bright, size and trail, wide: how bright and how large the spark and its trail are
//   solid   whether it looks solid (1): round and lit from one side, with its far side hidden
//
// Colors run from `first` to `last` as a spark burns. `main` and `second` stand for the two a
// shell is launched with. For the whole shell, `power` is how much light it casts on the bay, and
// `flat` marks a shape that has to face the crowd.
export const star = {
  speed: 200, carry: 62, split: 0, loose: 1, life: 2.5, lasts: .5, wide: .62, size: 1.05, bright: 2.4, trail: .8, pop: 0, blink: 0, specks: .1, ember: 1, solid: 0,
  first: 'main', last: 'main', dust: '#ffb05e',
};
const gold = '#ffb05e', silver = '#dfe8ff', painted = {...star, speed: 260, carry: 32, loose: .03, life: 3.6, size: 1.4, bright: 2.2, trail: .3, lasts: .3, specks: 0, ember: 0, solid: 1};

export const shells = {
  chrysanthemum: {name: 'Chrysanthemum', power: 1, parts: [
    {...star, arrows: () => ball(290), life: 3.4, lasts: 2.3, wide: .62, size: .85, bright: 1.6, trail: .6, specks: .5, pop: .55, ember: .22, first: '#ffcf8a', last: 'main'},
    {...star, arrows: () => ball(60, .34, 2), life: 2.2, lasts: .5, size: 1, bright: 1.5, trail: .5, first: 'second', last: 'second', ember: .3},
  ]},
  willow: {name: 'Willow', power: 1.05, parts: [
    {...star, arrows: () => ball(340), speed: 205, carry: 72, life: 6.2, lasts: 4.4, wide: .58, size: .8, bright: .8, trail: .72, specks: 1, pop: .5, first: '#ffe0ac', last: '#ffb45a'},
  ]},
  peony: {name: 'Peony', power: 1.1, parts: [
    {...star, arrows: () => ball(250), size: 1.3, bright: 1.7, trail: .45, lasts: .35, specks: 0, ember: .2},
    {...star, arrows: () => ball(70, .48, 2), life: 2.2, size: 1.25, bright: 1.7, trail: .3, lasts: .3, specks: 0, first: 'second', last: 'second', ember: .2},
  ]},
  palm: {name: 'Palm', power: 1, parts: [
    {...star, arrows: () => palm(8, 5), speed: 74, carry: 130, loose: .25, life: 6.5, lasts: 6, wide: 2.4, size: 1.2, bright: .8, trail: 1.5, specks: 5, first: '#ffe6bd', last: '#ffbe6c'},
  ]},
  crossette: {name: 'Crossette', power: .75, parts: [
    {...star, arrows: () => forked(13), loose: .1, speed: 175, split: .85, life: 2.7, lasts: .9, wide: 1.2, size: 1.6, trail: 1.2, specks: .5, ember: .2},
  ]},
  ring: {name: 'Ring', power: .7, parts: [
    {...star, arrows: () => ring(84), loose: .2, life: 2.8, size: 2, trail: .5, lasts: .6, specks: 0, ember: .2},
    {...star, arrows: () => ball(90, .46, 3), life: 2.6, size: 1.5, bright: 1.7, trail: .3, first: 'second', last: 'second', specks: 0, ember: .2},
  ]},
  heart: {name: 'Heart', power: .7, parts: [
    {...star, arrows: () => heart(84), loose: .06, life: 3.2, size: 2, trail: .45, specks: 0, ember: .2},
    {...star, arrows: () => heart(46, .56), loose: .06, life: 3.2, size: 1.6, bright: 1.7, trail: .3, first: 'second', last: 'second', specks: 0, ember: .2},
  ]},
  strobe: {name: 'Strobe', power: .5, parts: [
    {...star, arrows: () => ball(190), carry: 50, life: 4.8, lasts: .25, size: 1.7, bright: 2, blink: 1, specks: 0, first: silver, last: silver, dust: silver},
  ]},
  // The striped ball from our other labs. Its sparks have to fly alike, or nobody would know it.
  ball: {name: 'Ball', flat: true, power: .8, parts: [
    {...painted, arrows: () => skin(.3, 1), first: '#ff5a14', last: '#ff4a0c'},
    {...painted, arrows: () => skin(0, .235), bright: 2, first: '#fff1d0', last: '#fff1d0'},
    {...painted, arrows: () => [...seam(.27), ...seam(-.27)], size: 1.05, bright: 1.7, first: '#1fa6b8', last: '#1fa6b8'},
  ]},
  // Fired straight from the barge as a fan.
  mine: {name: 'Mine', flat: true, power: .55, parts: [
    {...star, arrows: () => fan(54), speed: 230, carry: 74, life: 2.4, lasts: 1.2, wide: .95, size: 1.6, trail: 1, specks: .8, ember: .55, first: '#ffe0ac'},
  ]},
};
for (const [key, shell] of Object.entries(shells)) shell.key = key;

// What a shell looks like while it climbs: one spark that sheds gold dust.
export const rising = {...star, arrows: () => [[0, 1, 0]], loose: 0, lasts: 1.2, wide: .55, size: .5, bright: .42, trail: .24, specks: 420, first: '#ffe6b8', last: '#ffe6b8'};

// ── Arrows ──

// Evenly in every direction, like seeds on a sunflower wrapped around a ball.
function ball(count, size = 1, seed = 1, stray = .05) {
  const random = new Random(seed);
  return Array.from({length: count}, (_, i) => {
    const y = 1 - (i + .5) / count * 2, turn = i * 2.39996323 + random.range(-stray, stray), side = Math.sqrt(1 - y * y);
    return [side * Math.cos(turn) * size, y * size, side * Math.sin(turn) * size];
  });
}
// The part of the striped ball whose height above or below its middle is between these two, and a line around it at one height.
const skin = (from, to) => ball(900, 1, 5, .01).filter(([, y]) => Math.abs(y) >= from && Math.abs(y) <= to).map(leaning);
const seam = high => ring(110).map(([x, z]) => leaning([x * Math.sqrt(1 - high * high), high, z * Math.sqrt(1 - high * high)]));
// It leans to the right, and you look up at it, so the stripe bends around it.
function leaning([x, y, z]) {
  const [a, b] = [-.36, -.36], up = y * Math.cos(b) - z * Math.sin(b);
  return [x * Math.cos(a) - up * Math.sin(a), x * Math.sin(a) + up * Math.cos(a), y * Math.sin(b) + z * Math.cos(b)];
}
// A few heavy sparks in two crowns, the upper one steeper, so that each one climbs, tips over and falls.
function palm(low, high) {
  const random = new Random(4), crown = (count, lift, start) => Array.from({length: count}, (_, i) => {
    const turn = (i + start) / count * 2 * Math.PI + random.range(-.12, .12), up = lift + random.range(-.08, .08), far = random.range(.92, 1.08), side = Math.sqrt(1 - up * up);
    return [side * Math.cos(turn) * far, up * far, side * Math.sin(turn) * far];
  });
  return [...crown(low, .28, .2), ...crown(high, .74, .5)];
}
function ring(count) {
  return Array.from({length: count}, (_, i) => { const turn = i / count * 2 * Math.PI; return [Math.cos(turn), Math.sin(turn), 0]; });
}
// The heart curve from https://mathworld.wolfram.com/HeartCurve.html
function heart(count, size = 1) {
  return Array.from({length: count}, (_, i) => {
    const t = i / count * 2 * Math.PI, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [x / 17 * size, (y + 2) / 17 * size, 0];
  });
}
// Upward, with a spread to both sides.
function fan(count) {
  const random = new Random(6);
  return Array.from({length: count}, (_, i) => { const lean = ((i + .5) / count - .5) * 1.5, far = random.range(.45, 1.1); return [Math.sin(lean) * far, Math.cos(lean) * far, random.range(-.12, .12)]; });
}
// Four copies of every spark, which part ways later at right angles to its path.
function forked(count) {
  return ball(count, 1, 9).flatMap(([x, y, z]) => {
    const level = Math.hypot(x, z) || 1, across = [z / level, 0, -x / level], up = [-x * y / level, level, -z * y / level];
    return [0, 1, 2, 3].map(i => { const [a, b] = [Math.cos((i + .5) * Math.PI / 2), Math.sin((i + .5) * Math.PI / 2)]; return [x, y, z, ...across.map((v, k) => v * a + up[k] * b)]; });
  });
}
