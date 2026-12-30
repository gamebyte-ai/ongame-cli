import {sky} from './sky.mjs';
import {reading} from '../snow/reading.mjs';
import {SOAK} from '../snow/light.mjs';
import {dither} from '../noise.mjs';

// Light for everything that isn't the ground: trees, flakes and the ball.
export const look = `
${sky}
${reading}
${dither}
uniform sampler2D sunDepth;
uniform mat4 sunView;
// How much sun gets past the trees and the ball to a point. Soft, because the sun is a disc.
float pastTrees(vec3 p, float soft) {
  vec3 q = (sunView * vec4(p, 1.)).xyz * .5 + .5;
  float ball = pastBall(p);
  if (ball <= 0. || any(greaterThan(abs(q.xy - .5), vec2(.5)))) return ball;
  float turn = 6.283 * dither((p.xy + p.z * .43) * 1000.), open = 0.;
  for (int i = 0; i < 8; i++) {
    float a = turn + float(i) * 2.39996, r = sqrt((float(i) + .5) / 8.) * soft;
    open += step(q.z - .0006, textureLod(sunDepth, q.xy + vec2(cos(a), sin(a)) * r, 0.).r);
  }
  return open / 8. * ball;
}
// Sunlit snow throws warm light back up at whatever stands on it. Most of the ground close
// by is in the shade of the thing itself, so only a part counts.
vec3 bounceOn(vec3 facing) { return sunColor * sun.y * .07 * (.5 - .5 * facing.y); }
uniform sampler2D crystals, clods, clodSlopes;
// Crystals and lumps on any surface, looked at from three sides so they never stretch.
// The first three numbers tip the surface, the last says how deep the gaps are.
vec4 crustOn(vec3 p, vec3 up) {
  vec3 side = up * up * up * up;
  side /= side.x + side.y + side.z;
  vec4 a = texture(crystals, p.zy / .3), b = texture(crystals, p.xz / .3), c = texture(crystals, p.xy / .3);
  vec2 d = texture(clodSlopes, p.zy / .62).xy, e = texture(clodSlopes, p.xz / .62).xy, f = texture(clodSlopes, p.xy / .62).xy;
  vec3 tip = side.x * vec3(0., a.y, a.x) + side.y * vec3(b.x, 0., b.y) + side.z * vec3(c.x, c.y, 0.);
  vec3 lump = side.x * vec3(0., d.y, d.x) + side.y * vec3(e.x, 0., e.y) + side.z * vec3(f.x, f.y, 0.);
  float far = distance(cameraPosition, p);
  return vec4((tip * min(1.5, .42 + .16 * far) + lump * .17) * grain, mix(.55, dot(side, vec3(a.z, b.z, c.z)), grain));
}
// The lumps alone, at any scale: how high they are, and how they tip the surface.
float clodsOn(vec3 p, vec3 up) {
  vec3 side = up * up;
  side /= side.x + side.y + side.z;
  return dot(side, vec3(texture(clods, p.zy).r, texture(clods, p.xz).r, texture(clods, p.xy).r));
}
vec3 lumpsOn(vec3 p, vec3 up) {
  vec3 side = up * up;
  side /= side.x + side.y + side.z;
  vec2 d = texture(clodSlopes, p.zy / 1.7).xy, e = texture(clodSlopes, p.xz / 1.7).xy, f = texture(clodSlopes, p.xy / 1.7).xy;
  return side.x * vec3(0., d.y, d.x) + side.y * vec3(e.x, 0., e.y) + side.z * vec3(f.x, f.y, 0.);
}
// Snow that lies on things. Thin parts let the sun through, and undersides see little sky.
// around says how much of what hides the sky is snow too, which passes light on.
vec3 snowOnThings(vec3 up, vec3 view, float thick, float open, float sunny, float gaps, float around) {
  float facing = dot(up, sun);
  float lands = max(0., (facing + .02) / 1.02);
  vec3 through = .0020 / (thick + ${SOAK}) * exp(-thick * vec3(9., 4., 0.)) * (.10 + .90 * pow(max(0., dot(-view, sun)), 3.)) * smoothstep(.35, -.35, facing);
  vec3 arrives = (lands + through * .7) * sunny * (.90 + .9 * pow(max(0., dot(-view, sun)), 4.));
  vec3 keeps = vec3(.69, .81, .91);
  return (arrives * sunColor + (skylightOn(up) + bounceOn(up)) * open / (1. - keeps * around * (1. - open))) * SNOW * (.52 + .84 * gaps);
}
vec3 snowOnThings(vec3 up, vec3 view, float thick, float open, float sunny, float gaps) { return snowOnThings(up, view, thick, open, sunny, gaps, 1.); }`;
