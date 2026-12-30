import * as T from 'three';
import {lens} from '../lens.mjs';
import {noise} from '../noise.mjs';
import {reading} from './reading.mjs';
import {layerReads} from '../switches.mjs';

// Every glint is one crystal face that mirrors the sun into the lens. This scatters
// crystals over the snow, gives each its own tilt, and lights only those that line up.
// Nothing is stored: a crystal's place and tilt come from the number of its square.
export class Sparkle {
  constructor(world, heights, {across, levels}) {
    Object.assign(this, {world, heights, across, levels});
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(across * across * levels * 3), 3));
    this.uniforms = {...world.uniforms, eyeWay: {value: new T.Vector2()}};
    this.points = new T.Points(geometry, new T.ShaderMaterial({
      uniforms: this.uniforms, glslVersion: T.GLSL3, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
      defines: {ACROSS: across}, vertexShader, fragmentShader,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  look(camera) {
    const {world, points, across, levels} = this, {x, y, z} = camera.position, way = camera.getWorldDirection(new T.Vector3()), {x: was, y: is} = world.switches.layers.sparkle.value;
    this.uniforms.eyeWay.value.set(way.x, way.z).normalize();
    // Under a gray sky nothing flashes.
    points.visible = was + is > 0 && world.uniforms.gray.value < 1;
    // From high up, the sets of squares closest to the lens have no snow near enough for them.
    let first = 0;
    for (; first < levels - 1; first++) {
      const far = REACH * 2 ** (first + 1.5) * 1.05;
      let high = -Infinity;
      for (let i = 0; i < 49; i++) high = Math.max(high, this.heights(x + (i % 7 / 3 - 1) * far, z + (Math.floor(i / 7) / 3 - 1) * far));
      if (y - high < far + .1) break;
    }
    points.geometry.setDrawRange(first * across * across, Infinity);
  }
}

const REACH = .22; // how far away the closest set of squares is, in metres
const rainbow = 'vec3 rainbow(float x) { return clamp(1.5 - abs(4. * vec3(x) - vec3(1., 2., 3.)), 0., 1.); }';

const vertexShader = `
uniform vec3 sun, sunColor; uniform float gray;
uniform vec2 eyeWay;
const float exact = .990, power = 95.; // how well a face has to line up, and how bright it flashes
flat out vec3 color;
flat out float disc, prism;
${noise}
${reading}
${layerReads}
${lens}
${rainbow}
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = 1.;
  int count = ACROSS * ACROSS, level = gl_VertexID / count, index = gl_VertexID % count;
  // Each set of squares covers a stretch of ground twice as far away as the last, with
  // squares twice as wide, so glints are as close together on the screen near and far.
  float reach = ${REACH} * exp2(float(level)), size = 2.7 * reach / float(ACROSS);
  vec2 middle = cameraPosition.xz + eyeWay * reach * 1.05;
  ivec2 cell = ivec2(index % ACROSS, index / ACROSS) - ACROSS / 2 + ivec2(floor(middle / size));
  uint seed = cellSeed(cell + level * 7919);
  vec2 p = (vec2(cell) + vec2(random(seed), random(seed))) * size;
  vec3 place = vec3(p.x, snowHeight(p, .008) + .002, p.y), view = cameraPosition - place;
  float far = length(view);
  view /= far;
  float step1 = log2(far / reach);
  if (random(seed) > min(step1 + .5, 1.5 - step1) * exp2(-1.6 * step1)) return;

  // Most of the squares lie outside the picture.
  vec4 seen = projectionMatrix * viewMatrix * vec4(place, 1.);
  if (outside(seen)) return;

  // Each crystal has a handful of faces. See how nearly one of them mirrors the sun.
  float share = sharpness(p);
  vec2 slope = share > .5 ? textureLod(nearDetail, nearPlace(p), 1.).xy : textureLod(farDetail, farPlace(p), 0.).xy;
  vec3 up = normalize(vec3(-slope.x, 1., -slope.y)), aim = normalize(sun + view);
  float lined = 0.;
  for (int i = 0; i < 5; i++) {
    float around = 6.2831853 * random(seed), upward = random(seed) * 2. - 1.;
    vec2 side = sqrt(1. - upward * upward) * vec2(cos(around), sin(around));
    lined = max(lined, dot(normalize(up * 1.35 + vec3(side.x, upward, side.y)), aim));
  }
  float flash = smoothstep(exact, 1., lined);
  if (flash <= 0.) return;

  // Only in the sun. Tips of crystals still catch it just inside the edge of a shadow.
  vec4 light = share > .5 ? textureLod(nearLight, nearPlace(p), 0.) : textureLod(farLight, farPlace(p), 0.);
  float close = share > .5 ? textureLod(nearGlow, nearPlace(p), 0.).g : textureLod(farGlow, farPlace(p), 0.).g;
  float lit = max(light.r, .6 * smoothstep(.014, .002, light.b) * smoothstep(.02, .10, close)) * pastBall(place);
  float sparkle = on(sparkleLayer, p);
  // A few blaze. Most barely show.
  float luck = random(seed), strength = (.030 + .10 * luck + .9 * pow(luck, 6.) + 5. * pow(luck, 18.)) * clamp(3.2 / far, .25, 1.);
  disc = max(1.7 * pixels / 1850. * (.8 + .9 * pow(luck, 6.)), discOf(far));
  float area = disc / (1.7 * pixels / 1850.);
  color = (1. - gray) * sunColor * vec3(.215, .275, .36) * power * strength * flash * lit * sparkle / (.35 + .65 * area * area);
  prism = random(seed) < .28 ? 1. : 0.;
  // Some light goes through the ice instead of bouncing off, and splits into colors.
  if (prism > 0.) color *= mix(vec3(1.), 2.1 * rainbow(fract(random(seed) + (1. - lined) / (1. - exact))), .62);
  if (max(color.r, max(color.g, color.b)) < .02) return;
  if (hidden(seen, .02 + far * .004)) return;
  gl_Position = seen;
  gl_PointSize = disc + 1.5;
}`;

const fragmentShader = `
flat in vec3 color; flat in float disc, prism;
out vec4 result;
${rainbow}
void main() {
  vec2 q = (gl_PointCoord - .5) * (disc + 1.5);
  float from = length(q), edge = disc * .5;
  float inside = smoothstep(edge + .6, edge - .6, from);
  // A sharp glint is a soft dot. A blurred one is an even disc with a brighter rim.
  float body = disc < 5. ? exp(-3. * from * from / (edge * edge + .4)) * 1.6 : inside * (.72 + .5 * smoothstep(.55, 1., from / edge));
  vec3 tint = prism > 0. && disc > 5. ? mix(vec3(1.), 2. * rainbow(q.y / disc + .5), .55) : vec3(1.);
  result = vec4(color * tint * body, 1.);
}`;
