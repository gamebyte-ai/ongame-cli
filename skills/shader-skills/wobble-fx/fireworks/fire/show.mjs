import * as T from 'three';
import {flown} from './flight.mjs';
import {Random} from '../random.mjs';
import {rising} from './shells.mjs';
import {Shape, Sparks} from './sparks.mjs';

const {smoothstep} = T.MathUtils, smokeLasts = 20;

// Turns a list of launches and a moment into everything that's in the sky right then: which
// shells to draw, how brightly each one lights the bay, and the smoke it left. It looks at the
// clock and at nothing else.
//
// A launch says which `shell` bursts `at` what place, and in which second (`burst`). It can add
// its `size`, two `colors`, a `seed` that makes it one of a kind, how long the way up takes
// (`climb`), and how much smoke it leaves (`smoky`).
export class Show extends T.Scene {
  shapes = new Map();
  slots = [];

  // `pads` are the places on the ground that shells climb from. Each one leaves the nearest.
  constructor(shared, detail, pads) {
    super();
    Object.assign(this, {shared, detail, pads});
  }

  pose(launches, time) {
    const lights = [], puffs = [];
    this.used = 0;
    this.drawn = new Set();
    for (const launch of launches) {
      const {shell, burst, climb = 2.4, size = 1} = launch, age = time - burst;
      if (age < -climb || age > smokeLasts) continue;
      // The tail goes on glowing for a moment after its shell has burst.
      if (climb > 0 && age < rising.lasts * 1.25 && this.shared.tail.value > 0) this.drawPart('rising', rising, launch, age + climb, climb);
      if (age < 0) continue;
      const parts = shell.parts.map(part => ({...part, speed: part.speed * size, carry: part.carry * size, size: part.size * Math.sqrt(size), wide: part.wide * Math.sqrt(size)}));
      parts.forEach((part, i) => { if (age < goneAfter(part)) this.drawPart(shell.key + i, part, launch, age); });
      const light = lightOf(shell, parts, launch, age);
      if (light) lights.push(light);
      if (launch.smoky !== 0) puffs.push(this.smokeOf(launch, age));
    }
    this.slots.forEach((sparks, i) => { sparks.visible = i < this.used; });
    // Letters come in every size, so their shapes would pile up.
    for (const [key, shape] of this.shapes) if (shape.once && !this.drawn.has(key)) { shape.dispose(); this.shapes.delete(key); }
    return {lights, puffs};
  }

  // One part of a shell. The meshes for it are made when they're needed and then used again.
  drawPart(key, numbers, {shell, at, seed, colors}, age, climb = 0) {
    if (!this.shapes.has(key)) this.shapes.set(key, Object.assign(new Shape(numbers.arrows()), {once: shell.once && !climb}));
    this.drawn.add(key);
    const sparks = this.slots[this.used] ??= new Sparks(this.shared), {uniforms} = sparks;
    if (this.used++ === this.children.length) this.add(sparks);
    const [first, last, dust] = [numbers.first, numbers.last, numbers.dust].map(name => tint(name, colors));
    sparks.load(this.shapes.get(key), {...numbers, first, last, dust}, this.detail, age);
    // Nobody can aim a shell so that it opens exactly toward the crowd, except for letters.
    const tilt = shell.flat ? 0 : new Random(seed).range(-.5, .5);
    uniforms.spin.value.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt, tilt, tilt * .6, 'YXZ')));
    uniforms.origin.value.set(...at);
    const away = ([x, , z]) => Math.hypot(x - at[0], z - at[2]), barge = this.pads.reduce((a, b) => away(b) < away(a) ? b : a);
    uniforms.ground.value.set(barge[0] + new Random(seed).range(-15, 15), barge[1], barge[2]);
    uniforms.age.value = age;
    uniforms.climb.value = climb;
    uniforms.seed.value = seed;
  }

  // Before it's drawn: for the water, or for the eye.
  simplify(mirrored) { for (let i = 0; i < this.used; i++) this.slots[i].simplify(mirrored); }

  // Smoke puffs out at once, then thins as it spreads and drifts away.
  smokeOf({at: [x, y, z], size = 1, seed, smoky = 1}, age) {
    const wind = this.shared.wind.value, open = 1 - Math.exp(-age * .9);
    return {
      at: [x + wind.x * age * .8, y - 9 * open, z + wind.z * age * .8], radius: (70 + 74 * open + 2.6 * age) * size,
      thick: smoky * Math.min(1, age * .8) * Math.exp(-age / 9) * (1 - age / smokeLasts), seed: seed % 97 * .37, old: 1 - Math.exp(-age / 7),
    };
  }
}

// `main` and `second` stand for the two colors a shell is launched with.
const tint = (name, colors) => name === 'main' ? colors[0] : name === 'second' ? colors[1] : name;

// When the last spark, speck and crackle of a part is out.
const goneAfter = ({life, lasts, pop}) => life * 1.2 + Math.max(lasts * 1.25, pop ? 1.6 : 0);

// A burst as a lamp: a white flash that swells and fades, then whatever color its sparks have right
// then, until they burn out. Seen from far away the light of many sparks is paler than each of them.
const color = new T.Color(), white = new T.Color(1, .95, .86);
function lightOf({power}, [{speed, carry, life, lasts, first, last, ember, dust}], {at: [x, y, z], size = 1, colors, seed}, age) {
  const end = life + lasts * .35 + .5;
  if (age > end || !power) return null;
  const flash = 2.4 * Math.exp(-age * 6) * (1 - Math.exp(-age * 12)), burning = (1 - Math.exp(-age * 9)) * (1 - smoothstep(age, end * .25, end)), t = age / life;
  color.set(tint(first, colors)).lerp(new T.Color(tint(last, colors)), smoothstep(t, .12, .32)).lerp(new T.Color(dust), ember * .4);
  const pale = (color.r + color.g + color.b) / 3;
  color.lerp(new T.Color(pale, pale, pale), .12).lerp(white, .6 * (1 - smoothstep(t, 0, .08)));
  const flicker = 1 + .05 * Math.sin(age * 31 + seed) + .04 * Math.sin(age * 47 + seed * 2);
  return {at: [x + age, y - 5 * age, z], wide: flown(speed, carry, age), color: color.clone(), power: 150000 * power * size * (flash + burning) * flicker};
}
