// Random numbers and noise for the shaders. Whole-number hashing gives the same
// result on every graphics chip. `scramble` is lowbias32 by Chris Wellons, which is in
// the public domain.
export const noise = `
uint scramble(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; return x ^ (x >> 16u); }
uint cellSeed(ivec2 cell) { return scramble(uint(cell.x) + scramble(uint(cell.y) + 0x9e3779b9u)); }
float random(inout uint seed) { seed = scramble(seed + 0x9e3779b9u); return float(seed >> 8u) / 16777216.; }
vec2 random2(ivec2 cell) { uint seed = cellSeed(cell); float x = random(seed); return vec2(x, random(seed)); }

// Smooth noise from -1 to 1. Hills and hollows are about one unit apart. This is Ken Perlin's
// gradient noise with the smoother blend he gave it in 2002.
float wave(vec2 p) {
  ivec2 cell = ivec2(floor(p));
  vec2 f = fract(p), blend = f * f * f * (f * (f * 6. - 15.) + 10.);
  float corner[4];
  for (int i = 0; i < 4; i++) {
    ivec2 step = ivec2(i & 1, i >> 1);
    float angle = 6.2831853 * random2(cell + step).x;
    corner[i] = dot(vec2(cos(angle), sin(angle)), f - vec2(step));
  }
  return 1.5 * mix(mix(corner[0], corner[1], blend.x), mix(corner[2], corner[3], blend.x), blend.y);
}
// The same noise at several sizes, added up.
float layered(vec2 p, int count) {
  float sum = 0., share = .5;
  for (int i = 0; i < count; i++) { sum += share * wave(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 17.3; share *= .5; }
  return sum;
}`;

// A pattern of numbers from 0 to 1 in which neighbours always differ, so it hides steps in
// blurs and gradients. This is interleaved gradient noise by Jorge Jimenez.
export const dither = `
float dither(vec2 pixel) { return fract(52.9829189 * fract(dot(pixel, vec2(.06711056, .00583715)))); }`;
