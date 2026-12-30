// Random numbers that come out the same every time for the same seed. This is mulberry32 by
// Tommy Ettinger, which is in the public domain.
export function seeded(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// The numbers that `noise.mjs` makes in the shaders, for the few places where JavaScript has to
// know them too. They're whole numbers. `share` turns one into a number from 0 to 1.
export const scramble = x => {
  x = Math.imul(x ^ x >>> 16, 0x7feb352d);
  x = Math.imul(x ^ x >>> 15, 0x846ca68b);
  return (x ^ x >>> 16) >>> 0;
};
export const following = seed => scramble(seed + 0x9e3779b9);
export const cellSeed = (x, y) => scramble(x + following(y));
export const share = seed => (seed >>> 8) / 16777216;
