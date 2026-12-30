import {sky} from './sky.mjs';
import {reading} from '../snow/reading.mjs';
import {dither} from '../noise.mjs';

// Light for everything that isn't the ground.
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
`;
