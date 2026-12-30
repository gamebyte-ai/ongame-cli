import * as T from 'three';
import {airborne} from './airborne.mjs';
import {byChance} from './chances.mjs';
import {early} from '../lens.mjs';

// Falling snow. The flakes fill three boxes around the lens, each wider and sparser than
// the last. A flake that leaves one side of its box comes back in on the other.
export class Flakes {
  constructor(world, count) {
    this.world = world;
    this.chances = byChance(count, 77, 6);
    const quad = new T.InstancedBufferGeometry();
    quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 2, 1, 3]);
    quad.setAttribute('number', this.chances.numbers);
    this.mesh = new T.Mesh(quad, new T.ShaderMaterial({
      glslVersion: T.GLSL3, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
      uniforms: {...world.uniforms, snowfall: world.snowfall}, vertexShader, fragmentShader,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
  look() {
    const {world: {switches, snowfall}, chances, mesh} = this, {x: was, y: is} = switches.layers.flakes.value;
    mesh.visible = was + is > 0;
    mesh.geometry.instanceCount = chances.upTo(snowfall.value);
  }
}

const vertexShader = `
${airborne}
${early}
in uint number;
uniform float snowfall, shutter;
out vec4 color; out vec2 at; flat out float disc, offset, longer;
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  uint seed = scramble(number + 77u);
  float pick = random(seed);
  // Few flakes near the lens, many far away. Together they give the air its depth.
  float wide = pick < .055 ? 2.6 : pick < .30 ? 7. : 20.;
  vec3 box = vec3(wide, wide * .8, wide);
  vec3 home = vec3(random(seed), random(seed), random(seed)) * box;
  float luck = random(seed), size = .0014 + .0048 * pow(random(seed), 3.);
  if (random(seed) > snowfall) return;
  // Bigger flakes fall faster. Lighter ones go further with the wind.
  float fall = .55 + .8 * luck * luck + size * 60., sail = 1.25 - .5 * luck;
  vec3 speed = vec3(0., -fall, 0.) + windWay * gust * sail;
  // Eddies send each flake its own way for a moment.
  speed += (vec3(random(seed), random(seed), random(seed)) - .5) * (.7 + .22 * gust);
  vec3 moved = vec3(0., -fall * clock, 0.) + carried * sail;
  // Each one also swings from side to side as it falls.
  float beat = 1.3 + 2.4 * random(seed), start = 6.283 * random(seed), reach = .018 + .05 * random(seed);
  moved += reach * vec3(sin(clock * beat + start), .3 * sin(clock * beat * 2. + start), cos(clock * beat * .83 + start * 2.));
  vec3 corner = cameraPosition - box * vec3(.5, .42, .5);
  vec3 p = corner + mod(home + moved - corner, box);
  if (outside(p, .3)) return;
  p += swirl(p * .55, clock) * .16;
  float far = distance(cameraPosition, p);
  // Right in front of the lens a flake would only be a big white blob.
  if (far < .55 || (wide > 3. && far < wide * .12)) return;
  float above = p.y - snowHeight(p.xz, .05);
  if (above < 0.) return;
  vec4 b = projectionMatrix * viewMatrix * vec4(p, 1.), a = projectionMatrix * viewMatrix * vec4(p - speed * shutter * .53, 1.);
  if (hidden(b, .02)) return;
  float real = 2. * size * pixels / far, least = 1.75 * screen.y / 1350.;
  disc = max(real, least) + min(discOf(far) * 1.1, .016 * screen.y);
  float streak;
  vec4 seen = smear(a, b, position.xy, disc * .5, streak);
  longer = streak / disc;
  at = vec2(position.x * (1. + longer), position.y);
  // A flake is flat. As it turns, it flashes, then almost vanishes.
  float turned = abs(sin(clock * (1.5 + 4. * luck) + start));
  float flash = pow(turned, 30.) * step(.6, random(seed)) * 5.;
  float cover = min(1., real * real / (disc * disc));
  float fade = smoothstep(.55, 1.1, far) * smoothstep(wide * .52, wide * .40, far) * on(flakesLayer, p.xz) * smoothstep(0., .1, above);
  vec3 light = lightInAir(p, .72, .35) * (.8 + flash);
  offset = luck * 40.;
  // A long smear is fainter, because its light is spread out.
  float spread = 1. / (1. + .42 * longer);
  // Out of focus, a flake glows far more than it covers.
  color = vec4(light * 1.55 * min(.92, cover * 2.2), cover) * spread * (.45 + .55 * turned) * fade;
  gl_Position = seen;
}`;

const fragmentShader = `
in vec4 color; in vec2 at; flat in float disc, offset, longer; out vec4 result;
void main() {
  // A moving flake smears into a line with round ends.
  vec2 near = vec2(sign(at.x) * max(0., abs(at.x) - longer), at.y);
  float from = length(near), angle = atan(near.y, near.x);
  // Close and sharp, it's a ragged clump of crystals. Out of focus, an even disc.
  float ragged = 1. - .16 * sin(angle * 6. + offset) - .11 * sin(angle * 11. + offset * 3.);
  float edge = mix(ragged, 1., smoothstep(5., 14., disc)), soft = clamp(3. / disc, .34, .8);
  float body = smoothstep(edge, edge - soft, from) * (disc > 10. ? .8 + .25 * smoothstep(.5, 1., from) : 1.);
  // How much of the exposure it spent over this spot. The ends of a smear are faint.
  float chord = sqrt(max(0., 1. - at.y * at.y)), passed = min(at.x + chord, longer) - max(at.x - chord, -longer);
  body *= mix(1., clamp(passed / (2. * max(longer, .01)), 0., 1.), smoothstep(.05, .3, longer));
  float along = at.x / (1. + longer);
  body *= mix(1., 1. - along * along, smoothstep(.2, 1.2, longer));
  if (body <= 0.) discard;
  result = color * body;
}`;
