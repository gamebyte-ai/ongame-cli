// Repeatable random numbers, so a shell looks the same every time you rewind it. The
// mixing steps are lowbias32 by Chris Wellons, which is in the public domain.
export class Random {
  constructor(seed) { this.state = seed >>> 0; }
  next() {
    let x = this.state = (this.state + 0x9e3779b9) >>> 0;
    x = Math.imul(x ^ x >>> 16, 0x7feb352d);
    x = Math.imul(x ^ x >>> 15, 0x846ca68b);
    return ((x ^ x >>> 16) >>> 0) / 2 ** 32;
  }
  range(low, high) { return low + (high - low) * this.next(); }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
}

// The same mixing for shaders.
export const scramble = `
uint scramble(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu;
  return x ^ x >> 16u;
}
// From 0 up to 1, for a pair of whole numbers.
float chance(uint a, uint b) { return float(scramble(a ^ scramble(b)) >> 8u) / 16777216.; }
`;
