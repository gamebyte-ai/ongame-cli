import * as T from 'three';
import {Pass, genTarget} from '../pass.mjs';
import {noise} from '../noise.mjs';
import {layerReads} from '../switches.mjs';

// The sky, worked out from how air scatters sunlight. Two small maps come out of it: how
// bright the air is in every direction, and how much light the whole sky throws on a
// surface that faces any direction. Both are redone only when the sun moves.
//
// The scattering numbers for air, dust and ozone, and the shortcut for light that bounces
// more than once, are from Sébastien Hillaire's paper "A Scalable and Production Ready Sky
// and Atmosphere Rendering Technique" (2020).
const GROUND = 6360, TOP = 6460;                           // kilometres
const SMALL = [5.802e-3, 13.558e-3, 33.1e-3], LARGE = 3.996e-3; // light scattered by the air itself and by dust, per kilometre
const OZONE = [.650e-3, 1.881e-3, .085e-3];                // light that ozone takes away
const air = `
const float PI = 3.14159265, GROUND = ${GROUND}., TOP = ${TOP}.;
const vec3 SMALL = vec3(${SMALL}), OZONE = vec3(${OZONE});
uniform float dust;                                       // how hazy it is, where 1 is an ordinary clear day
// How much each kilometre scatters and takes away at a height: by air, then by dust.
void airAt(float height, out vec3 small, out float large, out vec3 lost) {
  small = SMALL * exp(-height / 8.);
  large = ${LARGE} * dust * exp(-height / 1.2);
  lost = small + large * 1.11 + OZONE * max(0., 1. - abs(height - 25.) / 15.);
}
// Distance to a ball around the middle of the earth, or -1.
float toBall(vec3 from, vec3 way, float radius) {
  float b = dot(from, way), d = b * b - dot(from, from) + radius * radius;
  if (d < 0.) return -1.;
  d = sqrt(d);
  return -b - d > 0. ? -b - d : -b + d;
}
// The share of light left after crossing all the air in one direction.
vec3 through(vec3 from, vec3 way) {
  if (toBall(from, way, GROUND) > 0. && dot(from, way) < 0.) return vec3(0.);
  float far = toBall(from, way, TOP);
  vec3 sum = vec3(0.), small, lost; float large;
  for (int i = 0; i < 20; i++) {
    // Steps grow with distance, because most of the air is close to the ground.
    float a = float(i) / 20., b = float(i + 1) / 20.;
    airAt(length(from + way * far * (a * a + b * b) * .5) - GROUND, small, large, lost);
    sum += lost * far * (b * b - a * a);
  }
  return exp(-sum);
}
// Air sends light evenly forward and back, and less to the sides: Rayleigh scattering.
float smallPhase(float c) { return 3. / (16. * PI) * (1. + c * c); }
// Dust sends most light onward. This is the Henyey-Greenstein formula.
float largePhase(float c, float g) { return (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * c, 1.5)); }`;

// The share of sunlight that comes through all the air to the clearing. This is `through` above
// once more, because asking the graphics chip for one color would make everything wait for it.
function sunlightThrough(up, dust) {
  const from = GROUND + 1.9, rise = from * up, far = Math.sqrt(rise * rise - from * from + TOP * TOP) - rise, sum = [0, 0, 0];
  for (let i = 0; i < 20; i++) {
    const a = i / 20, b = (i + 1) / 20, t = far * (a * a + b * b) / 2, height = Math.sqrt(from * from + 2 * rise * t + t * t) - GROUND;
    const small = Math.exp(-height / 8), large = LARGE * dust * Math.exp(-height / 1.2), ozone = Math.max(0, 1 - Math.abs(height - 25) / 15);
    for (let c = 0; c < 3; c++) sum[c] += (SMALL[c] * small + large * 1.11 + OZONE[c] * ozone) * far * (b * b - a * a);
  }
  return sum.map(lost => Math.exp(-lost));
}

// Shaders read both maps by the angle around from the sun and the height above the horizon.
const places = `
vec2 skyPlace(vec3 way, vec3 sun) {
  vec2 a = normalize(way.xz + 1e-5), b = normalize(sun.xz + 1e-5);
  float around = acos(clamp(dot(a, b), -1., 1.)) / 3.14159265, up = asin(clamp(way.y, -1., 1.)) / 1.5707963;
  // Most of the map goes to the strip above the horizon, where the colors change fastest.
  return vec2(sqrt(around), .5 + .5 * sign(up) * sqrt(abs(up)));
}`;

export class Sky {
  constructor(renderer, world) {
    this.renderer = renderer;
    this.bounced = genTarget(32);
    this.map = genTarget(256);
    this.light = genTarget(64);
    this.dust = {value: 1};
    Object.assign(world.uniforms, {skyMap: {value: this.map.texture}, skyLight: {value: this.light.texture}, night: {value: 0}, gray: {value: 0}});
    const {sun, gray} = world.uniforms, shared = {dust: this.dust, sun, gray, dim: {value: 1}, bounced: {value: this.bounced.texture}, strength: {value: new T.Vector3()}};
    this.strength = shared.strength;
    this.dim = shared.dim;
    // Light that has bounced twice or more, as if it came evenly from all sides.
    this.bouncing = new Pass(renderer, `
      in vec2 at; out vec4 result;
      ${air}
      void main() {
        float height = GROUND + .02 + at.y * at.y * (TOP - GROUND - .04), c = at.x * 2. - 1.;
        vec3 from = vec3(0., height, 0.), sunWay = vec3(sqrt(1. - c * c), c, 0.), second = vec3(0.), kept = vec3(0.);
        for (int i = 0; i < 48; i++) {
          float up = 1. - (float(i) + .5) / 24., around = float(i) * 2.39996, r = sqrt(1. - up * up);
          vec3 way = vec3(cos(around) * r, up, sin(around) * r), left = vec3(1.), small, lost; float large;
          float low = toBall(from, way, GROUND), far = low > 0. ? low : toBall(from, way, TOP);
          for (int j = 0; j < 16; j++) {
            vec3 p = from + way * far * (float(j) + .5) / 16.;
            airAt(length(p) - GROUND, small, large, lost);
            vec3 step1 = exp(-lost * far / 16.), scattered = small + large, share = (1. - step1) / max(lost, 1e-7) * scattered * left;
            second += share * through(p, sunWay) / (4. * PI);
            kept += share;
            left *= step1;
          }
          // Snow and cloud below throw a good part of the light back up.
          if (low > 0.) { vec3 p = from + way * low; second += left * through(p * 1.0001, sunWay) * max(0., dot(normalize(p), sunWay)) * .5 / PI; }
        }
        result = vec4(second / 48. / (1. - min(vec3(.95), kept / 48.)), 1.);
      }`, {dust: this.dust});
    this.scattering = new Pass(renderer, `
      in vec2 at; out vec4 result;
      ${air}
      uniform vec3 sun, strength; uniform float gray, dim; uniform sampler2D bounced;
      void main() {
        float around = at.x * at.x * PI, up = at.y * 2. - 1.;
        up = sign(up) * up * up * PI / 2.;
        vec2 toSun = normalize(sun.xz + 1e-5);
        vec2 side = toSun * cos(around) + vec2(-toSun.y, toSun.x) * sin(around);
        vec3 way = vec3(side.x * cos(up), sin(up), side.y * cos(up)), from = vec3(0., GROUND + 1.9, 0.), left = vec3(1.), sum = vec3(0.), small, lost; float large;
        float low = toBall(from, way, GROUND), far = low > 0. && way.y < 0. ? low : toBall(from, way, TOP), c = dot(way, sun);
        for (int i = 0; i < 40; i++) {
          float a = float(i) / 40., b = float(i + 1) / 40.;
          vec3 p = from + way * far * (a * a + b * b) * .5;
          float long1 = far * (b * b - a * a), height = length(p) - GROUND;
          airAt(height, small, large, lost);
          vec3 step1 = exp(-lost * long1), all = texture(bounced, vec2(dot(normalize(p), sun) * .5 + .5, sqrt(clamp(height / (TOP - GROUND), 0., 1.)))).rgb;
          vec3 lit = through(p, sun) * (small * smallPhase(c) + large * mix(largePhase(c, .76), largePhase(c, -.1), .15)) + all * (small + large);
          sum += left * lit * (1. - step1) / max(lost, 1e-7);
          left *= step1;
        }
        // Under thick cloud the light comes from everywhere, a little more of it from above.
        vec3 cloudy = strength * vec3(.030, .0325, .0355) * (.80 + .32 * max(0., way.y));
        // A camera set for evening light shows the low sky as peach, not as the green it measures.
        // The lower the sun, the more of the green it takes out.
        sum *= mix(vec3(1.05, .945, 1.03), vec3(1.12, .86, 1.04), smoothstep(.09, .03, sun.y));
        result = vec4(mix(sum * strength * dim, cloudy, gray), 1.);
      }`, shared);
    // Light from half the sky at once. Below the horizon lies snow, which sends most of it back.
    this.gathering = new Pass(renderer, `
      in vec2 at; out vec4 result;
      uniform vec3 sun, fromSnow; uniform sampler2D skyMap;
      ${places}
      void main() {
        float around = at.x * at.x * 3.14159265, up = at.y * 2. - 1.;
        up = sign(up) * up * up * 1.5707963;
        vec2 toSun = normalize(sun.xz + 1e-5), side = toSun * cos(around) + vec2(-toSun.y, toSun.x) * sin(around);
        vec3 facing = vec3(side.x * cos(up), sin(up), side.y * cos(up)), a = normalize(abs(facing.y) < .9 ? cross(facing, vec3(0., 1., 0.)) : cross(facing, vec3(1., 0., 0.))), b = cross(facing, a), sum = vec3(0.);
        for (int i = 0; i < 160; i++) {
          float t = (float(i) + .5) / 160., r = sqrt(t), angle = float(i) * 2.39996;
          vec3 way = a * cos(angle) * r + b * sin(angle) * r + facing * sqrt(1. - t);
          sum += way.y > 0. ? texture(skyMap, skyPlace(way, sun)).rgb : fromSnow;
        }
        result = vec4(sum / 160., 1.);
      }`, {sun, skyMap: {value: this.map.texture}, fromSnow: {value: new T.Vector3()}});
    this.world = world;
  }

  // Work out the sky for one of the `lights`.
  update({bright, dust, gray, dim, night}) {
    const {renderer, world} = this;
    world.uniforms.gray.value = gray; world.uniforms.night.value = night; this.dim.value = dim;
    if (dust !== this.dust.value || !this.ready) { this.dust.value = dust; this.bouncing.draw(this.bounced); this.ready = true; }
    this.strength.value.set(...bright);
    this.scattering.draw(this.map);
    // The color of sunlight once it has come through the air.
    const color = sunlightThrough(world.sun.value.y, dust).map((left, i) => left * bright[i] / Math.PI * (1 - .97 * gray));
    world.sunColor.value.fromArray(color);
    const flat = Math.max(0, world.sun.value.y);
    this.gathering.uniforms.fromSnow.value.fromArray(color).multiplyScalar(flat * .20).add(new T.Vector3(...bright).multiply(new T.Vector3(.0015, .0021, .0033)).multiplyScalar(dim * (1 + 12 * gray)));
    this.gathering.draw(this.light);
    renderer.setRenderTarget(null);
  }
}

export const sky = `
uniform vec3 sun, sunColor;
uniform sampler2D skyMap, skyLight;
uniform float haze;
${layerReads}
float squared(float x) { return x * x; }
${places}
vec3 skyAt(vec3 way) { return textureLod(skyMap, skyPlace(way, sun), 0.).rgb; }
// Light from the whole sky, and from the snow below it, on a surface that faces a direction.
vec3 skylightOn(vec3 facing) {
  vec3 light = textureLod(skyLight, skyPlace(facing, sun), 0.).rgb;
  return mix(vec3(dot(light, vec3(.34))), light, skylight);
}
// Cold air scatters light. More of it hangs low down, and it is brightest toward the sun.
vec3 throughAir(vec3 color, vec3 from, vec3 to) {
  vec3 path = to - from;
  float far = length(path);
  vec3 way = path / far;
  float low = exp(-max(0., min(from.y, to.y) + .4) * .16), amount = 1. - exp(-far * haze * low);
  return mix(color, skyAt(normalize(vec3(way.x, max(.05, way.y * .5), way.z))), amount);
}`;

// The last step for everything solid: the air in front of it, and the bright edge of the ring
// while a layer spreads. The edge is a few pixels wide at any distance, and fades out before it
// would race across the mountains.
export const shown = `
uniform float edge, sweepEdge; // how many pixels wide, and whether it shows
vec3 ringOn(vec3 color, vec3 p) {
  float away = ringAway(p.xz), line = 1. - smoothstep(.5, 1., abs(away) / max(1e-4, min(fwidth(away) * edge, sweep.z * .05)));
  return color + vec3(1.6) * line * sweepEdge * (1. - smoothstep(30., 120., sweep.z));
}
vec3 shown(vec3 color, vec3 p) { return ringOn(throughAir(color, cameraPosition, p), p); }`;

// What only the sky itself shows: the sun, the ice ring around it and thin high cloud.
const above = `
${sky}
${noise}
uniform float night, gray, clock;
// Six-sided ice crystals in the air bend light by at least 22 degrees. That
// draws a ring with a red inner edge and a bright spot on each side of the sun.
vec3 haloAt(vec3 way) {
  float apart = degrees(acos(clamp(dot(way, sun), -1., 1.)));
  vec3 past = vec3(apart) - vec3(21.6, 21.85, 22.15), ring = smoothstep(-.35, .30, past) * exp(-max(past, 0.) * .85);
  // The colors overlap, so only the inner edge looks rusty. The rest washes out to white.
  ring = mix(vec3(dot(ring, vec3(.34))), ring, .62);
  float height = degrees(asin(way.y) - asin(sun.y));
  vec2 here = normalize(way.xz), there = normalize(sun.xz);
  float around = degrees(acos(clamp(dot(here, there), -1., 1.)));
  // The crystals drift in patches, so no part of the ring is quite as bright as the next.
  float side = atan(height, around * sign(here.x * there.y - here.y * there.x)), patchy = .74 + .22 * sin(side * 2.3 + 1.) + .16 * sin(side * 5.1);
  vec3 beyond = vec3(around) - vec3(21.5, 22.1, 22.9) * (1. / max(.4, sqrt(1. - sun.y * sun.y)));
  vec3 dogs = smoothstep(-.45, .35, beyond) * exp(-max(beyond, 0.) * vec3(.80, .62, .55)) * exp(-squared(height / .95));
  float pillar = exp(-squared(around / .6)) * exp(-abs(height) * .30) * smoothstep(-1.5, 1., height);
  // The same crystals make the air a little milky.
  // Moonlight is too weak to show its colors.
  vec3 sum = ring * .50 * patchy + dogs * .5 + pillar * .10 + .018 * exp(-apart * .035);
  return mix(sum, vec3(dot(sum, vec3(.33))) * .18, night) * sunColor;
}
// A star here and there, most of them faint.
vec3 starsAt(vec3 way) {
  vec3 p = way * 150., sum = vec3(0.);
  ivec3 cell = ivec3(floor(p));
  for (int i = 0; i < 8; i++) {
    ivec3 c = cell + ivec3(i & 1, i >> 1 & 1, i >> 2 & 1) - ivec3(lessThan(fract(p), vec3(.5)));
    uint seed = scramble(cellSeed(c.xy) + uint(c.z + 4096));
    if (random(seed) > .035) continue;
    vec3 middle = normalize(vec3(c) + vec3(random(seed), random(seed), random(seed)));
    float bright = pow(random(seed), 7.), away = length(way - middle) * 1150.;
    sum += mix(vec3(1., .82, .66), vec3(.75, .86, 1.), random(seed)) * bright * exp(-away * away) * 1.6;
  }
  return sum * smoothstep(.02, .25, way.y);
}
// Thin cloud, combed into streaks by the wind far up.
float streaks(vec3 way) {
  vec2 p = way.xz / (way.y + .10);
  p = mat2(.86, .51, -.51, .86) * p + vec2(clock * .002, 0.);
  float bend = layered(p * .55 + 3., 3);
  float bands = layered(vec2(p.x * .42 + bend * .8, p.y * 1.9 + bend * 1.3), 5), fine = layered(vec2(p.x * 1.6 + bend * 2., p.y * 9.), 4);
  return smoothstep(.02, .62, bands + .34 * fine) * smoothstep(.02, .16, way.y);
}`;

export function genSky(uniforms) {
  const mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false, glslVersion: T.GLSL3,
    vertexShader: `out vec3 way;
      void main() { way = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: `in vec3 way; out vec4 result;
      ${above}
      void main() {
        vec3 to = normalize(way), color = skyAt(to);
        float toward = max(0., dot(to, sun));
        // Cloud this thin glows with the light that passes through it.
        float cloud = streaks(to) * (1. - gray);
        if (night > 0.) color += starsAt(to) * night * (1. - .7 * cloud);
        color = mix(color, color * .82 + sunColor * (.030 + .085 * pow(toward, 3.) + .5 * pow(toward, 60.) + .09 * smoothstep(.09, .03, sun.y)), cloud * .75);
        // The sky has no place on the ground, so the halo fades in or out while the ring is on its way.
        float halo = haloLayer.x == haloLayer.y ? haloLayer.y : mix(haloLayer.x, haloLayer.y, underway(.4, 160.));
        color += haloAt(to) * halo * (1. - gray);
        // The disc of the sun is half a degree wide.
        color += sunColor * mix(900., 14., night) * smoothstep(.9999865, .9999925, dot(to, sun)) * (1. - .6 * cloud) * (1. - gray);
        result = vec4(color, 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 10; // last, so it's only worked out where nothing stands in front
  return mesh;
}
