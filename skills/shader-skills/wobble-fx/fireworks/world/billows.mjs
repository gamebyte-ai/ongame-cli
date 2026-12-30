import * as T from 'three';
import {Pass} from '../pass.mjs';
import {scramble} from '../random.mjs';

// Noise that fills space, drawn once into small textures that tile: `lumps` is a pile of soft balls, `curls` a finer pile and `waves`
// has slow waves. `bends` has three more waves, from places far apart. Together they push the smoke around in every direction. The
// smoke reads all of them so often that each has a texture of its own, with nothing in it that isn't needed.
export function genBillows(renderer, size = 96) {
  const target = new T.WebGL3DRenderTarget(size, size, size, {count: 4, format: T.RedFormat, type: T.UnsignedByteType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter}), [lumps, curls, waves, bends] = target.textures;
  for (const texture of target.textures) texture.wrapS = texture.wrapT = texture.wrapR = T.RepeatWrapping;
  bends.format = T.RGBAFormat;
  curls.minFilter = T.LinearMipmapLinearFilter;
  const slice = {value: 0}, pass = new Pass(renderer, shader, {slice});
  return {
    lumps, curls, waves, bends,
    build() {
      for (let i = 0; i < size; i++) {
        slice.value = (i + .5) / size;
        // Only the last slice completes them. That's when the smaller versions of the curls can be made.
        curls.generateMipmaps = i === size - 1;
        pass.draw(target, i);
      }
    },
  };
}

const shader = `
in vec2 at;
layout(location = 0) out vec4 lumps;
layout(location = 1) out vec4 curls;
layout(location = 2) out vec4 slowWaves;
layout(location = 3) out vec4 bends;
uniform float slice;
${scramble}
vec3 random(ivec3 cell, int period) {
  uvec3 c = uvec3((cell % period + period) % period);
  uint seed = scramble(c.x + scramble(c.y + scramble(c.z + uint(period) * 131u)));
  return vec3(chance(seed, 1u), chance(seed, 2u), chance(seed, 3u));
}
// How near the closest of many scattered points is. Turned upside down it looks like a pile
// of soft balls. This is Steven Worley's noise.
float balls(vec3 p, int period) {
  p *= float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 inside = fract(p);
  float nearest = 9.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    ivec3 next = ivec3(x, y, z);
    vec3 d = vec3(next) + random(cell + next, period) - inside;
    nearest = min(nearest, dot(d, d));
  }
  return 1. - min(1., sqrt(nearest));
}
// Random values at the corners of a grid, blended smoothly.
float waves(vec3 p, int period) {
  p *= float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 f = fract(p), blend = f * f * (3. - 2. * f);
  float sum = 0.;
  for (int i = 0; i < 8; i++) {
    ivec3 corner = ivec3(i & 1, i >> 1 & 1, i >> 2);
    vec3 share = mix(1. - blend, blend, vec3(corner));
    sum += share.x * share.y * share.z * random(cell + corner, period).x;
  }
  return sum;
}
float slow(vec3 p) { return waves(p, 4) * .5 + waves(p, 8) * .27 + waves(p, 16) * .15 + waves(p, 32) * .08; }
void main() {
  vec3 p = vec3(at, slice);
  lumps = vec4(balls(p, 4) * .55 + balls(p, 8) * .28 + balls(p, 16) * .17);
  curls = vec4(balls(p, 8) * .5 + balls(p, 16) * .3 + balls(p, 32) * .2);
  slowWaves = vec4(slow(p));
  bends = vec4(slowWaves.r, slow(p + .37), slow(p + .71), 1.);
}`;
