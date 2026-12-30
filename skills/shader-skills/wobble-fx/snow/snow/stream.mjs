import * as T from 'three';
import {airborne} from './airborne.mjs';
import {byChance} from './chances.mjs';
import {early} from '../lens.mjs';

// Snow blown along the ground. Grains skip downwind close to the surface and bunch up
// into long ribbons that wander from side to side. Behind every crest they fly on.
export const ribbons = `
// How much snow is blowing past a place, from 0 to 1.
float ribbon(vec2 p, vec3 carried) {
  vec2 q = vec2(dot(p, windWay.xz), dot(p, vec2(-windWay.z, windWay.x)));
  float gone = length(carried) * 1.5;
  float bend = .55 * wave(vec2((q.x - gone) * .22, q.y * .3)) + .34 * wave(vec2((q.x - gone * .9) * .55, q.y * .5 + 30.)) + .15 * wave(vec2((q.x - gone * 1.1) * 1.3, q.y * .9 + 9.));
  float lanes = wave(vec2((q.x - gone) * .15, (q.y + bend) * 2.1)) + .55 * wave(vec2((q.x - gone * 1.15) * .42, (q.y + bend) * 5.6 + 20.));
  return smoothstep(.0, .66, lanes);
}`;

export class Stream {
  constructor(world, {grains, veils}) {
    this.world = world;
    this.group = new T.Group();
    this.uniforms = {...world.uniforms, middle: {value: new T.Vector2()}};
    this.chances = byChance(grains, 4242, 5);
    [this.veils, this.grains] = [[veils, veilVertex, veilFragment], [grains, grainVertex, grainFragment]].map(([count, vertexShader, fragmentShader]) => {
      const quad = new T.InstancedBufferGeometry();
      quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
      quad.setIndex([0, 1, 2, 2, 1, 3]);
      quad.instanceCount = count;
      const mesh = new T.Mesh(quad, new T.ShaderMaterial({
        glslVersion: T.GLSL3, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, uniforms: this.uniforms, vertexShader, fragmentShader,
      }));
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return quad;
    });
    this.grains.setAttribute('number', this.chances.numbers);
  }
  look(camera, target) {
    this.uniforms.middle.value.set(camera.position.x, camera.position.z).lerp(new T.Vector2(target.x, target.z), .95);
    const {switches, gust: {value: gust}} = this.world, {x: was, y: is} = switches.layers.stream.value;
    this.group.visible = was + is > 0 && gust >= .5;
    this.grains.instanceCount = this.chances.upTo(T.MathUtils.smoothstep(gust, .5, 2.4) + .001);
  }
}

const flow = `
${airborne}
${ribbons}
uniform float shutter; uniform vec2 middle;
const float WIDE = 10.;
// The floor of the wind. It follows the snow up a slope and flies on past the top.
float windFloor(vec2 p) {
  float height = snowHeight(p, .03);
  for (int i = 1; i <= 5; i++) { float back = .16 * float(i * i); height = max(height, snowHeight(p - windWay.xz * back, .06) - back * .19 - .01); }
  return height;
}`;

const grainVertex = `
${flow}
${early}
in uint number;
out vec4 color; out vec2 at;
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  if (gust < .5) return;
  uint seed = scramble(number + 4242u);
  vec2 home = vec2(random(seed), random(seed)) * WIDE;
  float luck = random(seed), low = -log(1. - .94 * random(seed));
  float pace = 1.25 + .65 * luck, start = 6.283 * random(seed);
  vec2 corner = middle - WIDE * .5, p = corner + mod(home + carried.xz * pace - corner, WIDE);
  float stream = on(streamLayer, p), chance = random(seed), most = smoothstep(.5, 2.4, gust);
  if (stream <= 0. || chance > most || outside(vec3(p.x, snowHeight(p, .03), p.y), 1.) || chance > ribbon(p, carried) * most) return;
  // Most grains stay within a few centimetres of the snow and hop as they go.
  float hop = abs(sin(clock * (5. + 7. * luck) + start));
  float height = .004 + low * (.014 + .011 * gust) * (.35 + hop);
  vec3 now = vec3(p.x, windFloor(p) + height, p.y);
  float far = distance(cameraPosition, now);
  vec4 b = projectionMatrix * viewMatrix * vec4(now, 1.), a = projectionMatrix * viewMatrix * vec4(now - windWay * gust * pace * shutter, 1.);
  if (hidden(b, .02 + far * .004)) return;
  float real = .0013 * pixels / far, disc = max(real, .95 * screen.y / 1350.) + discOf(far) * .5;
  float streak;
  vec4 seen = smear(a, b, position.xy, disc * .5, streak);
  at = position.xy;
  vec2 edge = abs(p - middle) / WIDE * 2.;
  // Most are too faint to see one by one. Together they make a shimmer.
  float near = smoothstep(4.5, 1.2, far);
  float cover = min(1., real * real / (disc * disc) * 3.) * (.05 + .15 * near + .80 * disc / (disc + streak)) * smoothstep(1., .75, max(edge.x, edge.y)) * (.30 + .7 * near * pow(luck, 5.));
  color = vec4(lightInAir(now, .72, .6) * 1.25, .8) * min(.8, cover) * stream;
  gl_Position = seen;
}`;
const grainFragment = `
in vec4 color; in vec2 at; out vec4 result;
void main() { result = color * smoothstep(1., .2, dot(at, at)); }`;

// Between the grains hangs finer dust. Long, low, soft strips stand in for it.
const veilVertex = `
${flow}
out vec2 at; flat out vec3 lit; flat out float offset, fade, farAway;
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  if (gust < .5) return;
  uint seed = scramble(uint(gl_InstanceID) + 909u);
  vec2 home = vec2(random(seed), random(seed)) * WIDE;
  float luck = random(seed), pace = 1.2 + .3 * luck;
  vec2 corner = middle - WIDE * .5, p = corner + mod(home + carried.xz * pace - corner, WIDE);
  float thick = ribbon(p, carried), stream = on(streamLayer, p);
  if (thick * stream < .05) return;
  float tall = (.015 + .026 * luck) * (.7 + .22 * gust), wide = .35 + .65 * random(seed);
  vec3 now = vec3(p.x, windFloor(p) + tall * .55, p.y);
  vec4 center = viewMatrix * vec4(now, 1.);
  if (center.z > -.25) return;
  // Lay the strip along the wind and let it follow the slope.
  vec3 ends = vec3(windWay.x * .3, windFloor(p + windWay.xz * .3) - windFloor(p), windWay.z * .3);
  vec2 way = (viewMatrix * vec4(normalize(ends), 0.)).xy;
  float across = length(way);
  way = across > .05 ? way / across : vec2(1., 0.);
  at = position.xy; offset = luck * 71.; farAway = -center.z;
  center.xy += way * at.x * wide * max(.25, across) + vec2(-way.y, way.x) * at.y * tall;
  vec2 edge = abs(p - middle) / WIDE * 2.;
  fade = .12 * thick * smoothstep(1., .7, max(edge.x, edge.y)) * smoothstep(.5, 3., gust) * stream * smoothstep(.3, .9, farAway);
  lit = lightInAir(now + vec3(0., .02, 0.), .72, .2);
  gl_Position = projectionMatrix * center;
}`;
const veilFragment = `
${airborne}
in vec2 at; flat in vec3 lit; flat in float offset, fade, farAway; out vec4 result;
void main() {
  float ends = 1. - at.x * at.x, body = ends * ends * (1. - at.y * at.y);
  body *= .80 + 1.3 * layered(vec2(at.x * 3.4, at.y * 1.1) + offset, 3);
  float room = farAt(gl_FragCoord.xy / screen) - farAway;
  float alpha = clamp(body, 0., 1.) * fade * smoothstep(-.05, .12, room);
  // It adds light more than it hides what is behind it.
  result = vec4(lit * alpha * 1.25, alpha * .6);
}`;
