import * as T from 'three';
import {flight} from './flight.mjs';
import {scramble} from '../random.mjs';

// Draws one shell: its sparks, their trails, the glitter that falls out of them and the crackle
// at the end. Everything shares one set of numbers, and the only one that changes from frame to
// frame is `age`.
const glows = {transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor};
const pops = 8; // flashes for each spark that ends in a crackle

export class Sparks extends T.Group {
  uniforms = {
    origin: {value: new T.Vector3()}, ground: {value: new T.Vector3()}, spin: {value: new T.Matrix3()}, age: {value: 0}, seed: {value: 0}, climb: {value: 0},
    speed: {value: 1}, carry: {value: 1}, split: {value: 0}, loose: {value: 1}, life: {value: 1}, lasts: {value: 1}, wide: {value: 1}, size: {value: 1}, bright: {value: 1}, trail: {value: 1}, ember: {value: 1}, pop: {value: 0}, blink: {value: 0}, solid: {value: 0}, enough: {value: 0},
    first: {value: new T.Color()}, last: {value: new T.Color()}, dust: {value: new T.Color()},
  };

  constructor(shared) {
    super();
    Object.assign(this.uniforms, shared);
    [this.trails, this.glitter, this.heads, this.crackle] = [[trailVertex, trailFragment], [glitterVertex, dotFragment], [headVertex, dotFragment], [crackleVertex, dotFragment]].map(([vertexShader, fragmentShader]) => {
      const mesh = new T.Mesh(undefined, new T.ShaderMaterial({uniforms: this.uniforms, vertexShader: common + vertexShader, fragmentShader: common + fragmentShader, ...glows}));
      mesh.frustumCulled = false;
      this.add(mesh);
      return mesh;
    });
  }

  // Get ready to draw a shell. `numbers` come from shells.mjs.
  load(shape, numbers, {segments, specks}, age) {
    Object.assign(this, {shape, pieces: Math.min(segments, Math.ceil(8 + 9 * numbers.lasts))}); // short trails need fewer pieces
    this.glitter.geometry = shape.dots(Math.max(1, Math.round(specks * numbers.specks)));
    this.heads.geometry = shape.dots(1);
    this.crackle.geometry = shape.dots(pops);
    this.glitter.visible = numbers.specks > 0;
    this.crackle.visible = numbers.pop > 0 && age > numbers.life * .53; // no spark is out before that
    for (const key of ['speed', 'carry', 'split', 'loose', 'life', 'lasts', 'wide', 'size', 'bright', 'trail', 'ember', 'pop', 'blink', 'solid']) this.uniforms[key].value = numbers[key];
    for (const key of ['first', 'last', 'dust']) this.uniforms[key].value.set(numbers[key]);
  }
  // The ripples smear the view in the water, so its trails get by with half the pieces, and it needs fewer of the dim specks.
  simplify(mirrored) {
    this.trails.geometry = this.shape.ribbons(mirrored ? Math.ceil(this.pieces / 2) : this.pieces);
    this.uniforms.enough.value = mirrored ? .3 : .02;
  }
}

// The arrows of a shell as geometry. Every spark gets one copy of a ribbon or a few dots.
export class Shape {
  made = new Map();
  constructor(arrows) {
    this.count = arrows.length;
    this.launch = new T.InstancedBufferAttribute(new Float32Array(arrows.flatMap(([x, y, z]) => [x, y, z])), 3);
    this.fork = new T.InstancedBufferAttribute(new Float32Array(arrows.flatMap(([, , , x = 0, y = 0, z = 0]) => [x, y, z])), 3);
  }
  cached(key, make) {
    if (!this.made.has(key)) {
      const geometry = Object.assign(new T.InstancedBufferGeometry(), {instanceCount: this.count});
      geometry.setAttribute('launch', this.launch).setAttribute('fork', this.fork);
      make(geometry);
      this.made.set(key, geometry);
    }
    return this.made.get(key);
  }
  ribbons(segments) {
    return this.cached('ribbons' + segments, geometry => {
      const corners = [], index = [];
      for (let i = 0; i <= segments; i++) {
        corners.push(i / segments, -1, 0, i / segments, 1, 0);
        if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      }
      geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3)).setIndex(index);
    });
  }
  dispose() { for (const geometry of this.made.values()) geometry.dispose(); }
  // One triangle around each dot. That draws much faster than a point.
  dots(each) {
    return this.cached('dots' + each, geometry => {
      const corners = [];
      for (let i = 0; i < each; i++) corners.push(-1.7321, -1, i, 1.7321, -1, i, 0, 2, i);
      geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3));
    });
  }
}

const common = `
uniform vec3 origin, ground, wind, first, last, dust;
uniform mat3 spin;
uniform float age;       // seconds since the burst, or since the launch for a shell on its way up
uniform float climb;     // how long the way up takes, or 0 for a burst
uniform float split;     // when every spark breaks into four, or 0
uniform float life;      // how long a spark burns
uniform float lasts;     // how long its trail keeps glowing
uniform float loose;     // how much sparks differ. Letters and hearts need them tidy
uniform float wide, size, bright, trail, ember, pop, blink, solid, seed;
uniform float enough;    // how much light a speck needs to be worth drawing
uniform float trails, heat, randomness, glitter, crackle; // more layers, from 0 (off) to 1 (on)
uniform float tall;      // the picture's height in pixels
const float unseen = 2e-5; // light too weak to change a pixel
uniform float shutter;   // how long the picture is exposed, in seconds
${scramble}
${flight}

float dice(uint spark, uint which) { return chance(spark * 16u + which, uint(seed)); }
float differs() { return loose * randomness; }
// Real sparks don't all burn equally long, leave equally fast or shine equally bright.
float dies(uint spark) { return climb > 0. ? climb : life * mix(1., .62 + .56 * dice(spark, 0u), differs()); }
// All sparks start at one spot, where they would add up to a white disc. So the less a burst has
// opened, the dimmer each of them is, as if a camera held back until they have room.
float kindled() { return climb > 0. ? 1. : pow(clamp(flown(age) / flown(life * .5), 0., 1.), 1.7); }
// Sparks twinkle a few times a second. Going smoothly from one value to the next keeps that from looking
// like dropped frames.
float twinkling(uint spark, uint start, float t) { uint step_ = start + uint(t); return mix(chance(spark, step_), chance(spark, step_ + 1u), smoothstep(0., 1., fract(t))); }
// Which way the shell is turned. Something solid turns the same side to every camera. A camera also stretches whatever is far
// from the middle of its view, and a ball would look like an egg, so its width and height lie flat against the picture.
mat3 turned() {
  mat3 eye = transpose(mat3(viewMatrix)); // the camera's right, up and back
  return solid > 0. ? mat3(eye[0], eye[1], normalize(cameraPosition - origin)) : spin;
}
// Something solid hides the sparks on its far side, and is lit from the upper left. Without that it would look like a flat disc.
float faces(vec3 launch) {
  vec3 out_ = normalize(launch);
  return mix(1., smoothstep(-.06, .10, out_.z) * mix(.06, 1.7, pow(max(0., dot(out_, vec3(-.45, .55, .70))), 1.6)), solid);
}
float shines(uint spark) { return mix(1., .22 + 2. * dice(spark, 6u) * dice(spark, 6u) + .25 * dice(spark, 7u), differs()); }

// Where a spark was, t seconds after the burst.
vec3 sparkAt(uint spark, vec3 launch, vec3 fork, float t) {
  if (climb > 0.) {
    // On its way up a shell slows down until it stands still, and that's when it bursts.
    float left = 1. - clamp(t / climb, 0., 1.);
    float along = 1. - pow(left, 1.5);
    return mix(ground, origin, vec3(along, 1. - left * left, along)) + vec3(sin(t * (9. + 8. * dice(0u, 10u)) + seed), 0., cos(t * 11. + seed)) * (.1 + .35 * dice(0u, 11u)) * left;
  }
  vec3 stray = vec3(dice(spark, 1u), dice(spark, 2u), dice(spark, 3u)) - .5;
  vec3 way = (launch + stray * .24 * length(launch) * differs()) * (1. + differs() * (.26 * dice(spark, 4u) - .17));
  vec3 at = turned() * way * flown(t);
  if (split > 0. && t > split) at += turned() * fork * carry * .62 * log(1. + speed * (t - split) / carry * 1.6);
  return origin + at + wind * t * .35 - vec3(0., fallen(t), 0.);
}
// A spark sheds glowing dust on its way. It's so light that the air stops it on the spot, so a
// trail is the same path a moment earlier, sinking a little.
vec3 dustAt(uint spark, vec3 launch, vec3 fork, float shed) {
  return sparkAt(spark, launch, fork, shed) + (wind * .65 - vec3(0., 2.4 * gravity, 0.)) * (age - shed);
}
// Something that glows because it's hot loses blue first, then green, and red last.
vec3 glowing(float hot) { return vec3(hot, .72 * pow(hot, 2.2), .40 * pow(hot, 4.8)); }
// The color of a spark after this share of its life: white-hot, then its first color, its last
// color and a dull ember. show.mjs has the same steps for the light it casts.
vec3 burning(float t) {
  vec3 color = mix(first, last, smoothstep(.12, .32, t));
  color = mix(vec3(1., .95, .86) * 1.6, color, smoothstep(.02, .13, t));
  return mix(color, vec3(.5, .10, .012), smoothstep(.82, 1., t));
}`;

const trailVertex = `
attribute vec3 launch, fork;
varying float vSide, vShed, vBright, vNewest;
flat varying uint vSpark;
void main() {
  uint spark = uint(gl_InstanceID);
  float end = dies(spark), newest = min(age, end), oldest = max(0., age - lasts);
  gl_Position = vec4(9.);
  if (age <= 0. || newest <= oldest || trails <= 0.) return;
  // position.x runs from 0 at the spark to 1 where its trail ends, position.y from edge to edge.
  float shed = mix(newest, oldest, position.x);
  vec4 here = viewMatrix * vec4(dustAt(spark, launch, fork, shed), 1.), ahead = viewMatrix * vec4(dustAt(spark, launch, fork, shed + .04), 1.);
  if (here.z > -1.) return;
  vec2 way = ahead.xy * here.z - here.xy * ahead.z;
  way = length(way) > 1e-6 ? -normalize(way) : vec2(0., 1.);
  // A line thinner than a pixel would flicker, so blur it by about a pixel. Two blurs add up like the sides of a right triangle.
  // The wider it gets, the dimmer it is, so it gives the same light.
  float pixel = -here.z * 2. / (projectionMatrix[1][1] * tall), narrow = wide * mix(1., climb > 0. ? .3 : .5, position.x) * .5, drawn = length(vec2(narrow, pixel * .6));
  here.xy += vec2(-way.y, way.x) * position.y * drawn * 1.6;
  gl_Position = projectionMatrix * here;
  vSide = position.y * 1.6;
  vShed = shed;
  vNewest = newest;
  vSpark = spark;
  // A spark sheds dust at a steady rate, so where it flew fast the dust is spread thin.
  float dense = climb > 0. ? exp(-position.x * 4.) + .3 : .40 + (1. + speed * shed / carry) / (1. + speed * 1.3 / carry);
  vBright = trail * trails * shines(spark) * faces(launch) * mix(1., kindled(), heat) * narrow / drawn * mix(1., dense, drag) * (split > 0. && shed < split ? .25 : 1.) * (1. - smoothstep(.012, .030, narrow / -here.z));
}`;

const trailFragment = `
varying float vSide, vShed, vBright, vNewest;
flat varying uint vSpark;
void main() {
  float old = clamp((age - vShed) / lasts, 0., 1.), across = exp(-vSide * vSide * 2.2);
  gl_FragColor = vec4(0.);
  if (vBright * across * (1. - old) < unseen) return;
  // Glitter breaks it up into grains that twinkle and die one by one.
  float along = climb > 0. ? vShed * 150. : flown(vShed) / 1.2 + vShed * 9., grain = floor(along);
  uint me = vSpark * 4096u + uint(grain);
  float now = age * 10. + dice(vSpark, 8u), twinkle = mix(twinkling(me, uint(seed), now), twinkling(me + 1u, uint(seed), now), smoothstep(0., 1., along - grain));
  float broken = mix(.22, 1., smoothstep(old * .95 - .14, old * .95 + .26, twinkle)) * (.45 + 1.05 * twinkle * twinkle);
  // The streak behind a climbing shell starts solid and breaks up later.
  float left = pow(1. - old, 1.35) * mix(1., mix(1., broken, climb > 0. ? smoothstep(.05, .5, old) : 1.), glitter);
  // Dust cools from gold to red. A colored trail keeps the color its spark had right there.
  vec3 cooling = glowing(1.2 - .85 * pow(old, .75)) * mix(vec3(1.), dust * 1.35, .5), own = burning(vShed / life) * (1. - .55 * old);
  vec3 color = mix(vec3(1.5), mix(own, cooling, ember) * 1.7, heat);
  // The end of a trail thins out instead of being cut off.
  gl_FragColor = vec4(color * vBright * left * smoothstep(0., .10, vNewest - vShed + .02) * across, 0.);
}`;

const dotSetup = `
attribute vec3 launch, fork;
varying vec2 vDot;
varying vec3 vColor;
varying float vLong;
// Set this to a random number for things there are thousands of. Then the dim ones are thinned out: the dimmer one is, the likelier it
// is left out, and the ones that stay shine that much brighter. So together they give the same light.
float luck = -1.;
// A round dot, or a short streak if it moved while the picture was exposed. Like the lines, it's blurred by about a pixel.
void drawDot(vec3 now, vec3 before, float across, vec3 color) {
  float peak = max(color.r, max(color.g, color.b));
  if (peak < unseen) return;
  vec4 a = viewMatrix * vec4(now, 1.), b = viewMatrix * vec4(before, 1.);
  if (a.z > -1. || b.z > -1.) return;
  float pixel = -a.z * 2. / (projectionMatrix[1][1] * tall), drawn = length(vec2(across, pixel * .6)), light = peak * across * across / (pixel * pixel);
  if (luck >= 0. && light < enough) {
    if (luck * enough > light) return;
    color *= enough / light;
  }
  vec2 way = a.xy - b.xy * a.z / b.z;
  float half_ = length(way) * .5;
  way = half_ > 1e-5 ? way / half_ * .5 : vec2(0., 1.);
  vLong = half_ / drawn;
  // The triangle has to reach around the whole streak.
  vDot = position.xy * 1.35 * vec2(1., 1. + vLong * 1.4);
  a.xy += (vec2(way.y, -way.x) * vDot.x + way * vDot.y) * drawn - way * half_;
  gl_Position = projectionMatrix * a;
  vColor = color * (across * across) / (drawn * drawn) / (1. + vLong) * (1. - smoothstep(.012, .030, across / -a.z)); // fades before it fills the view
}`;

const dotFragment = `
varying vec2 vDot;
varying vec3 vColor;
varying float vLong;
void main() {
  vec2 off = vec2(vDot.x, max(0., abs(vDot.y) - vLong));
  float d = dot(off, off);
  // A flat disc until it burns.
  gl_FragColor = vec4(vColor * mix(1. - smoothstep(.85, 1.1, d), exp(-d * 2.4) * 1.25, heat), 0.);
}`;

const headVertex = dotSetup + `
void main() {
  uint spark = uint(gl_InstanceID);
  float end = dies(spark), left = end - age;
  gl_Position = vec4(9.);
  if (age <= 0. || left <= 0.) return;
  float shimmer = mix(1., .65 + .7 * twinkling(spark, uint(seed), age * 16.), glitter * loose);
  // Some sparks go out and come back, over and over.
  if (blink > 0. && age > .3 * end) shimmer *= mix(1., step(.55, chance(spark, uint(age * 7. + dice(spark, 9u) * 7.))) * 2.4, blink);
  vec3 light = mix(vec3(1.6), (climb > 0. ? first : burning(age / end)) * bright * 5. * shimmer * shines(spark) * kindled(), heat) * smoothstep(0., .25, left) * faces(launch);
  drawDot(sparkAt(spark, launch, fork, age), sparkAt(spark, launch, fork, max(0., age - shutter * trails)), size * mix(mix(2.3, 1.1, trails), 1., heat), light);
}`;

// Glitter: loose specks around the trail. Each one was shed at its own moment and wanders off.
const glitterVertex = dotSetup + `
void main() {
  uint spark = uint(gl_InstanceID), me = spark * 512u + uint(position.z);
  gl_Position = vec4(9.);
  float newest = min(age, dies(spark)), lives = lasts * (.35 + .9 * chance(me, 3u));
  float shed = newest * chance(me, uint(seed) + 5u), old = (age - shed) / lives;
  if (age <= 0. || old >= 1. || trails <= 0. || glitter <= 0.) return;
  luck = chance(me, 14u);
  vec3 push = vec3(chance(me, 7u), chance(me, 8u), chance(me, 9u)) - .5;
  // Behind a climbing shell it falls out in puffs, close to the path, and drops away.
  float since = age - shed, spread = climb > 0. ? .3 + 2.6 * since : wide * .8 + (1.4 + wide * 1.2) * sqrt(since) * 3.2;
  vec3 at = dustAt(spark, launch, fork, shed) + push * spread - vec3(0., (climb > 0. ? 7. * since : 3.2) * chance(me, 11u) * since * gravity, 0.);
  float twinkle = twinkling(me, 40u, age * 12. + chance(me, 12u));
  vec3 color = mix(vec3(1.), mix(burning(shed / life), glowing(1.15 - .75 * old) * mix(vec3(1.), dust * 1.35, .5), max(ember, .5)) * 1.8, heat);
  drawDot(at, at, climb > 0. ? .16 + .2 * chance(me, 13u) : .30 + wide * .08, color * trail * trails * glitter * shines(spark) * mix(1., kindled(), heat) * 4.6 * (1. - old) * (.15 + 1.8 * twinkle * twinkle * twinkle) * (climb > 0. ? 3. * (1. - old) * smoothstep(-.03, .3, since) : 1.));
}`;

// The crackle: little flashes around the place where a spark went out, each at its own moment.
const crackleVertex = dotSetup + `
void main() {
  uint spark = uint(gl_InstanceID), me = spark * 16u + uint(position.z);
  gl_Position = vec4(9.);
  float end = dies(spark), since = age - end * .86 - 1.3 * chance(me, uint(seed) + 31u);
  if (climb > 0. || crackle <= 0. || since < 0. || since > .3) return;
  luck = chance(me, 36u);
  vec3 push = vec3(chance(me, 32u), chance(me, 33u), chance(me, 34u)) - .5;
  vec3 at = sparkAt(spark, launch, fork, end * .98) + push * 21. - vec3(0., 3. * max(0., age - end), 0.);
  drawDot(at, at, .45 + .8 * pow(chance(me, 35u), 2.), vec3(1., .93, .80) * pop * crackle * 60. * exp(-since * 15.));
}`;
