import {lens} from '../lens.mjs';
import {noise} from '../noise.mjs';
import {look} from '../world/look.mjs';
import {wind} from './drifts.mjs';

// What every kind of snow in the air shares: how it catches light, how it drifts, and
// how a small flat picture is turned to face the lens.
export const airborne = `
${noise}
${look}
${lens}
uniform float clock, gust;
uniform vec3 carried; // how far the wind has blown since the start
const vec3 windWay = vec3(${wind[0]}, 0., ${wind[1]});

// Snow in the air passes most light onward, so it blazes with the sun behind it. How much goes
// which way follows the Henyey-Greenstein phase function.
vec3 lightInAir(vec3 p, float onward, float gold) {
  vec3 way = normalize(p - cameraPosition);
  float toward = dot(way, sun), g = onward;
  float phase = min(1.1, (1. - g * g) / pow(1. + g * g - 2. * g * toward, 1.5) * .105 + .07);
  float open = pastSnow(p) * pastTrees(p, .0011);
  // Seen against a low sun, powder is golden.
  return sunColor * mix(vec3(.92, .95, 1.05), vec3(1.04, .87, .64), gold) * phase * open + skylightOn(vec3(0., .6, 0.)) * 1.05;
}
// Something small smears into a line while the shutter is open. This places one corner of a flat
// picture that faces the lens and covers that line. before and now are where the thing was
// when the shutter opened and closed. wide is half its size and streak how far it got, in pixels.
vec4 smear(vec4 before, vec4 now, vec2 corner, float wide, out float streak) {
  vec2 a = before.xy / before.w * screen * .5, b = now.xy / now.w * screen * .5, along = b - a;
  streak = length(along);
  vec2 ahead = streak > .01 ? along / streak : vec2(1., 0.), side = vec2(-ahead.y, ahead.x);
  vec2 q = mix(a, b, corner.x * .5 + .5) + (ahead * corner.x + side * corner.y) * wide;
  return vec4(q / screen * 2. * now.w, now.z, now.w);
}
// Slow swirls that carry neighbours together.
vec3 swirl(vec3 p, float t) {
  return vec3(wave(p.zy * .9 + vec2(t * .23, 7.)), .6 * wave(p.xz * .8 + vec2(t * .19, 31.)), wave(p.xy * .9 + vec2(t * .21, 57.)));
}`;
