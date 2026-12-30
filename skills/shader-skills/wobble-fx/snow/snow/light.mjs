import {dither} from '../noise.mjs';
import {layerReads} from '../switches.mjs';

// Light on the snow, worked out on its own map.

// How deep light gets into fresh snow before it has bounced every way, in metres.
export const SOAK = '.0028';

// Walk from each spot toward the sun and see what is in the way.
export const lightShader = `
in vec2 at; out vec4 result;
${dither}
uniform sampler2D heights, shade;
uniform vec4 area;
uniform vec3 sun;
uniform float spread;

float heightAt(vec2 place, float reach) { return textureLod(heights, place, max(0., log2(reach / area.w))).r; }

void main() {
  float cell = area.w, here = textureLod(heights, at, 0.).r;
  vec2 toward = normalize(sun.xz);
  float climb = sun.y / length(sun.xz);

  // How much sun gets past the snow ahead, how much snow the light would have to
  // cross to get here, and how high the shadow reaches above this spot.
  float open = 1., snow = 0., reaches = -1., last = 0., lastAt = 0., squarely = 1.;
  bool outside = false;
  float t = cell * 1.2;
  // The steps get longer as they go. On the finest map they end 2.4 metres out, which covers a track
  // and leaves the far end of a big drift's shadow in the light.
  for (int i = 0; i < 44; i++) {
    float stride = max(cell * .8, t * .115);
    vec2 place = at + toward * t / area.z;
    if (any(greaterThan(abs(place - .5), vec2(.5)))) break;
    float over = heightAt(place, t * .05) - (here + t * climb);
    open = min(open, 1. - smoothstep(-t * spread - .001, t * spread + .002, over));
    reaches = max(reaches, over);
    // Light glows through the snow right here. Once it has crossed open air, more snow just blocks it.
    // How squarely the sun meets the far side decides how much gets in: a lot through the wall
    // of a track, next to nothing over the back of a gentle drift.
    if (over < -.001 && !outside) {
      float falls = (last - over) / (t - lastAt);
      squarely = falls / sqrt(1. + falls * falls);
      outside = true;
    }
    last = over; lastAt = t;
    snow += stride * smoothstep(0., .006, over) * (outside ? 40. : 1.);
    if (i == 0 && outside) snow = 0.;
    t += stride;
  }
  float past = texture(shade, at).r;
  open *= past;
  // Sun that strikes the far side at a slant, or through a tree, has less to give. Count
  // that as more snow in the way.
  snow = (snow + ${SOAK}) / clamp(squarely * past, .004, 1.) - ${SOAK};

  // How much sky this spot can see. Look in eight directions for the horizon.
  float sky = 0.;
  vec2 lean = vec2(0.);
  for (int i = 0; i < 8; i++) {
    float angle = (float(i) + .5 * dither(gl_FragCoord.xy)) * .785398;
    vec2 way = vec2(cos(angle), sin(angle));
    float horizon = 0., far = cell * 1.6;
    for (int j = 0; j < 6; j++) {
      float rise = heightAt(at + way * far / area.z, far * .3) - here;
      horizon = max(horizon, rise / sqrt(rise * rise + far * far));
      far *= 2.15;
    }
    sky += 1. - horizon;
    lean += way * (1. - horizon);
  }
  // A hundred metres of snow lets nothing through, and the map can't hold much larger numbers.
  result = vec4(open, min(snow, 100.), max(0., reaches), sky / 8.);
}`;

export const glowShader = {
  // Sunlight that lands on each spot, plus what gets through thin snow from behind.
  arrive: `
in vec2 at; out vec4 result;
uniform sampler2D detail, lightMap;
uniform vec3 sun; uniform vec4 area;
${layerReads}
void main() {
  vec4 light = texture(lightMap, at);
  vec2 slope = texture(detail, at).xy;
  vec3 up = normalize(vec3(-slope.x, 1., -slope.y));
  float lands = max(0., dot(up, sun)) * light.r;
  // Snow scatters light so well that twice the snow passes about half of it. Ice takes a
  // little red out along the way, which only shows after a few centimetres.
  vec3 through = .0056 / (light.g + ${SOAK}) * exp(-light.g * vec3(9., 4., 0.)) * smoothstep(.0, .010, light.g) * on(scatterLayer, (at - .5) * area.z + area.xy);
  result = vec4(lands + through, light.a);
}`,
  // Light wanders inside the snow before it comes out. Blend in wider and wider blurs.
  spread: `
in vec2 at; out vec4 result;
uniform sampler2D arrived;
uniform vec4 area;
vec4 soft(vec2 p, float level) {
  // A smooth read between coarse cells, so no blocks show.
  vec2 size = vec2(textureSize(arrived, int(level)));
  vec2 q = p * size - .5, f = fract(q), g = f * f * (3. - 2. * f);
  return textureLod(arrived, (floor(q) + g + .5) / size, level);
}
void main() {
  float cell = area.z / float(textureSize(arrived, 0).x);
  float near = log2(.006 / cell), wide = log2(.022 / cell);
  result = soft(at, max(0., near)) * .7 + soft(at, max(0., wide)) * .3;
}`,
};
