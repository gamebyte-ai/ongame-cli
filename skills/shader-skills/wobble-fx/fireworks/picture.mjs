import * as T from 'three';
import {Pass, View, genTarget} from './pass.mjs';

// From light to a picture. Everything is drawn into a target that can hold very bright values.
// The brightest parts then glow into their surroundings, and at the end it all has to fit into
// what a screen can show.
const levels = 7;

export class Picture {
  constructor(renderer, samples, transparent = false) {
    this.renderer = renderer;
    this.light = new View(renderer, samples);
    this.small = Array.from({length: levels}, () => genTarget(4));
    this.wide = Array.from({length: levels - 1}, () => genTarget(4));
    const source = {value: null}, texel = {value: new T.Vector2()};
    Object.assign(this, {source, texel});
    this.shrink = new Pass(renderer, shrink, {source, texel, first: {value: 0}});
    this.grow = new Pass(renderer, grow, {source, texel, here: {value: null}});
    this.finish = new Pass(renderer, finish, {source, glow: {value: null}, bloom: {value: 1}, exposure: {value: 1}, transparent: {value: +transparent}});
  }

  resize(width, height) {
    this.light.setSize(width, height);
    const fit = (target, i) => target.setSize(Math.max(1, width >> i + 1), Math.max(1, height >> i + 1));
    this.small.forEach(fit);
    this.wide.forEach(fit);
  }

  // Put what's in `light` on the screen, or into `target`.
  draw({bloom, exposure, target = null}) {
    const {small, wide, source, texel, light, finish: {uniforms}} = this, from = picture => { source.value = picture.texture; texel.value.set(1 / picture.width, 1 / picture.height); };
    small.forEach((next, i) => { from(i ? small[i - 1] : light); this.shrink.uniforms.first.value = i ? 0 : 1; this.shrink.draw(next); });
    for (let i = wide.length - 1; i >= 0; i--) {
      from(wide[i + 1] ?? small[i + 1]);
      this.grow.uniforms.here.value = small[i].texture;
      this.grow.draw(wide[i]);
    }
    source.value = light.texture;
    uniforms.glow.value = wide[0].texture;
    uniforms.bloom.value = bloom;
    uniforms.exposure.value = exposure;
    this.finish.draw(target);
  }
}

const shrink = `
in vec2 at; out vec4 result;
uniform sampler2D source;
uniform vec2 texel;
uniform float first;
// Clamping also stops a single broken pixel from spreading over the whole picture.
vec3 near(float x, float y) { return clamp(texture(source, at + vec2(x, y) * texel).rgb, 0., 60.); }
void main() {
  vec3 color = near(0., 0.) * .25 + (near(-1., -1.) + near(1., -1.) + near(-1., 1.) + near(1., 1.)) * .125 + (near(-2., 0.) + near(2., 0.) + near(0., -2.) + near(0., 2.)) * .0625;
  // Only what's bright glows. Dark water and walls don't.
  if (first > 0.) color *= smoothstep(.15, 1.3, max(color.r, max(color.g, color.b)));
  result = vec4(color, 1.);
}`;

const grow = `
in vec2 at; out vec4 result;
uniform sampler2D source, here;
uniform vec2 texel;
vec3 near(float x, float y) { return texture(source, at + vec2(x, y) * texel).rgb; }
void main() {
  vec3 soft = (near(0., 0.) * 4. + (near(-1., 0.) + near(1., 0.) + near(0., -1.) + near(0., 1.)) * 2. + near(-1., -1.) + near(1., -1.) + near(-1., 1.) + near(1., 1.)) / 16.;
  result = vec4(mix(texture(here, at).rgb, soft, .72), 1.);
}`;

const finish = `
in vec2 at; out vec4 result;
uniform sampler2D source, glow;
uniform float bloom, exposure, transparent;
// Interleaved gradient noise by Jorge Jimenez. It hides the steps between dark shades.
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec3 color = texture(source, at).rgb + texture(glow, at).rgb * bloom * 1.8;
  // Every channel fills up by itself, like the pixels of a camera, so the middle of a bright
  // spark turns white and its color shows around it.
  color = 1. - exp(-color * exposure);
  color = pow(color, vec3(1. / 2.2));
  // A soft S-curve, like film has: darker shadows, crisper lights.
  color = mix(color, color * color * (3. - 2. * color), .55);
  // Over a page the light itself says how much it covers, so a dark sky lets the page through.
  float cover = mix(1., max(color.r, max(color.g, color.b)), transparent);
  result = vec4(color + (noise(gl_FragCoord.xy) - .5) / 255. * cover, cover);
}`;
