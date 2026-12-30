import * as T from 'three';
import {lampLight} from '../fire/lamps.mjs';

// The night air. Things far away sink into it, the city lights it from below, and every burst
// makes it glow.
export const genAir = lamps => ({
  ...lamps.uniforms,
  night: {value: new T.Color(.0012, .0030, .0085)}, horizon: {value: new T.Color(.0050, .0085, .0185)},
  cityGlow: {value: new T.Color(.030, .020, .0125)}, cityWay: {value: new T.Vector2(.52, -.854)},
  still: {value: new T.Color(.0055, .012, .021)}, // the water as long as nothing is reflected in it
  haze: {value: .00016}, // the share of light lost per metre
});

export const air = `
${lampLight}
uniform vec3 night, horizon, cityGlow;
uniform vec2 cityWay;
uniform float haze;
// The light of the air itself, looking far into it.
vec3 airAt(vec3 way) {
  float up = max(0., way.y), toward = max(0., dot(way.xz, cityWay) / max(length(way.xz), 1e-4));
  return mix(night, horizon, exp(-up * 6.)) + cityGlow * exp(-up * 7.5) * (.10 + .90 * toward * toward * toward);
}
// A color as it looks from far away.
vec3 throughAir(vec3 color, vec3 eye, vec3 at) {
  float far = distance(eye, at), left = exp(-far * haze);
  vec3 way = (at - eye) / far;
  return color * left + airAt(vec3(way.x, max(way.y, 0.), way.z)) * (1. - left) + lampsInAir(eye, way, far) * haze * .030;
}`;
