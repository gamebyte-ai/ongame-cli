import * as T from 'three';

// What the bursts look like to everything they light: a few lamps in the sky. The bridge, the
// city, the water, the smoke and the haze all read the same list.
const most = 8;

export class Lamps {
  uniforms = {
    lampAt: {value: Array.from({length: most}, () => new T.Vector4())}, // place, and how wide the burst is
    lampColor: {value: Array.from({length: most}, () => new T.Color())},
    lampCount: {value: 0}, // how many of them shine
  };
  // Takes {at, wide, color, power} for every burst that shines right now and keeps the brightest. Each
  // loses as much power as the first one that's left out still has, so none ever switches on or off.
  set(lights, amount) {
    const {lampAt, lampColor, lampCount} = this.uniforms, best = [...lights].sort((a, b) => b.power - a.power), left = best[most]?.power ?? 0;
    lampCount.value = amount > 0 ? Math.min(most, best.length) : 0;
    for (let i = 0; i < most; i++) {
      const light = best[i];
      lampColor.value[i].setRGB(0, 0, 0);
      if (!light) continue;
      lampAt.value[i].set(...light.at, light.wide);
      lampColor.value[i].copy(light.color).multiplyScalar((light.power - left) * amount);
    }
  }
}

export const lampLight = `
uniform vec4 lampAt[${most}];
uniform vec3 lampColor[${most}];
uniform int lampCount;
// Light fades with the square of the distance. A burst is wide, and even a fresh one is no point, so
// close to it that levels off.
// A wrap above 0 lets light reach around an edge, for things as soft as smoke.
vec3 lampsOn(vec3 at, vec3 normal, float wrap) {
  vec3 light = vec3(0.);
  for (int i = 0; i < lampCount; i++) {
    vec3 way = lampAt[i].xyz - at;
    light += lampColor[i] * max(0., (dot(normal, normalize(way)) + wrap) / (1. + wrap)) / (dot(way, way) + lampAt[i].w * lampAt[i].w * .35 + 3000.);
  }
  return light;
}
// A burst mirrored in glass or metal. It is sharper the smoother the surface.
vec3 lampsMirrored(vec3 at, vec3 way, float sharp) {
  vec3 light = vec3(0.);
  for (int i = 0; i < lampCount; i++) {
    vec3 to = lampAt[i].xyz - at;
    float far = length(to), wide = lampAt[i].w / far;
    light += lampColor[i] / (far * far + lampAt[i].w * lampAt[i].w) * exp((dot(way, to / far) - 1.) * sharp / (1. + wide * wide * sharp));
  }
  return light;
}
// What a burst adds to the air between the eye and a place. Air spreads a little light toward the
// eye everywhere along the line of sight, and for a lamp that adds up to two arctangents.
vec3 lampsInAir(vec3 eye, vec3 way, float far) {
  vec3 light = vec3(0.);
  for (int i = 0; i < lampCount; i++) {
    vec3 to = lampAt[i].xyz - eye;
    float along = dot(to, way), off = sqrt(max(1., dot(to, to) - along * along + lampAt[i].w * lampAt[i].w * .30));
    light += lampColor[i] * atan(far * off, off * off - (far - along) * along) / off; // the two arctangents as one
  }
  return light;
}`;
