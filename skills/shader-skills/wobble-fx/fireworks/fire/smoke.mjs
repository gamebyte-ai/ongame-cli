import * as T from 'three';
import {air} from '../world/air.mjs';
import {Pass, genTarget} from '../pass.mjs';
import {lampLight} from './lamps.mjs';

// Every burst leaves a ball of smoke behind that drifts off with the wind. On its own you
// wouldn't see it at night. It shows when a burst lights it: its own from the inside, and the
// next ones from wherever they are.
//
// For every pixel, walk away from the camera in small steps and ask how much smoke is there
// and how much light reaches it.
//
// The smoke shades itself, and that changes slowly from place to place. So once per frame its shade is worked out on a grid around
// all of it, and every step just looks it up. The grid also knows where the air is clear, so no step has to find that out. The view in
// the water uses the same one.
const mostPuffs = 10, bound = 1.304; // no smoke is farther from its puff's middle than `bound` times its radius

export class Smoke {
  // The slices of the grid lie side by side on a sheet, which is `sheet` pixels wide and half as high.
  constructor(renderer, uniforms, steps, sheet) {
    this.renderer = renderer;
    this.steps = steps;
    this.sheet = genTarget(sheet, sheet / 2, {format: T.RGFormat, type: T.UnsignedByteType});
    this.target = genTarget(4);
    this.small = genTarget(4); // for the view in the water
    this.uniforms = {
      ...uniforms,
      fromClip: {value: new T.Matrix4()}, eye: {value: new T.Vector3()}, ahead: {value: new T.Vector3()}, grain: {value: 0}, near: {value: 0}, far: {value: 1}, count: {value: 0}, steps: {value: steps},
      puffs: {value: Array.from({length: mostPuffs}, () => new T.Vector4())}, // place and radius
      looks: {value: Array.from({length: mostPuffs}, () => new T.Vector4())}, // how thick, seed, how far it has dissolved
      depth: {value: null}, clip: {value: new T.Vector2()},
      grid: {value: this.sheet.texture}, sheet: {value: new T.Vector2(sheet, sheet / 2)}, low: {value: new T.Vector3()}, cells: {value: new T.Vector3()}, cell: {value: 1},
    };
    this.shade = new Pass(renderer, shade, this.uniforms);
    this.march = new Pass(renderer, march, this.uniforms);
    this.blend = new Pass(renderer, blend, {source: {value: null}, texel: {value: new T.Vector2()}},
      {transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor});
  }
  resize(width, height) {
    this.target.setSize(Math.max(1, width), Math.max(1, height));
    this.small.setSize(Math.max(1, width >> 1), Math.max(1, height >> 2)); // the ripples smear it up and down
  }
  set(puffs) {
    const {uniforms} = this;
    // Like the lamps, so that no puff ever appears or vanishes at once.
    const best = [...puffs].sort((a, b) => b.thick - a.thick), left = best[mostPuffs]?.thick ?? 0;
    this.puffs = best.slice(0, mostPuffs).map(puff => ({...puff, thick: puff.thick - left}));
    uniforms.count.value = this.puffs.length;
    this.puffs.forEach(({at, radius, thick, seed, old}, i) => {
      uniforms.puffs.value[i].set(...at, radius);
      uniforms.looks.value[i].set(thick, seed, old, 0);
    });
    this.shaded = false;
  }
  // Lay the grid around all the smoke, as fine as there's room for on the sheet. It drifts along with the smoke in whole cells, so the
  // shade doesn't shimmer.
  fitGrid() {
    const {puffs, sheet, uniforms: {low, cells, cell, wind, time}} = this, box = new T.Box3(), drift = wind.value.clone().multiplyScalar(time.value * .8);
    for (const {at, radius} of puffs) box.union(new T.Box3().setFromCenterAndSize(new T.Vector3(...at), new T.Vector3().setScalar(radius * bound * 2)));
    const size = box.getSize(new T.Vector3());
    cell.value = 1;
    do {
      cell.value *= 1.06;
      cells.value.copy(size).divideScalar(cell.value).ceil().addScalar(2);
    } while (Math.floor(sheet.width / cells.value.x) * Math.floor(sheet.height / cells.value.y) < cells.value.z);
    low.value.copy(box.min).sub(drift).divideScalar(cell.value).floor().multiplyScalar(cell.value).add(drift);
  }

  // Lay the smoke over a picture that already has everything solid in it. The water ripples too
  // much to show fine smoke, so its view gets by with a smaller size and half the steps.
  draw(camera, target, mirrored) {
    const {uniforms, renderer, puffs} = this;
    if (!puffs?.length || uniforms.smoke.value <= 0) return;
    const eye = uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld), at = new T.Vector3();
    camera.getWorldDirection(uniforms.ahead.value);
    uniforms.fromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    uniforms.steps.value = mirrored ? this.steps >> 1 : this.steps;
    uniforms.depth.value = target.depthTexture;
    uniforms.clip.value.set(camera.near, camera.far);
    const far = puffs.map(puff => at.set(...puff.at).distanceTo(eye));
    uniforms.near.value = Math.max(1, Math.min(...far.map((d, i) => d - puffs[i].radius)));
    uniforms.far.value = Math.max(...far.map((d, i) => d + puffs[i].radius));
    if (!this.shaded) {
      this.fitGrid();
      this.shade.draw(this.sheet);
      this.shaded = true;
    }
    const into = mirrored ? this.small : this.target;
    // The ripples blur the curls anyway. Averaged as well, they'd make the smoke in the water too thick, so read those as they are.
    uniforms.grain.value = mirrored ? 1e-4 : 2 / (camera.projectionMatrix.elements[5] * into.height);
    this.march.draw(into);
    this.blend.uniforms.source.value = into.texture;
    this.blend.uniforms.texel.value.set(1 / into.width, 1 / into.height);
    renderer.autoClear = false;
    this.blend.draw(target);
    renderer.autoClear = true;
  }
}

// The walk starts at a different distance in every pixel, which leaves a fine weave. The average of a
// few neighbors has none. They're a little closer together than its pixels, which keeps it sharper.
const blend = `
in vec2 at; out vec4 result;
uniform sampler2D source;
uniform vec2 texel;
void main() {
  result = vec4(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) result += texture(source, at + vec2(x, y) * texel * .85) * float((2 - abs(x)) * (2 - abs(y))) / 16.;
}`;

const inSmoke = `
uniform mediump sampler3D lumps, curls, waves, bends;
uniform vec4 puffs[${mostPuffs}], looks[${mostPuffs}];
uniform int count;
uniform vec3 wind;
uniform float time;
const float bound = ${bound};
// The puffs that matter for this pixel.
int mine[${mostPuffs}], mineCount = 0;
// How much smoke is at a place near a puff. The fine kind adds the small curls. Every read of the noise waits until it's needed,
// because most places have no smoke at all.
float smokeAt(vec3 p, bool fine, float pixel) {
  vec3 drift = p - wind * time * .8;
  // Slow waves push the shape around before anything else happens.
  vec3 bend = textureLod(bends, drift / 330., 0.).rgb - .5;
  float lump = -1., sum = 0.;
  for (int k = 0; k < mineCount; k++) {
    vec4 puff = puffs[mine[k]], look = looks[mine[k]];
    vec3 q = (p + bend * puff.w * (.8 + look.z) - puff.xyz) / puff.w;
    float r = length(q);
    if (r > 1.) continue;
    if (lump < 0.) lump = textureLod(lumps, (drift + bend * 90.) / 260., 0.).r;
    // Even the thickest arm wouldn't reach this far out.
    float least = .10 + .20 * look.z, arm = smoothstep(.1, .6, r) * .9, rest = 1. - r + (lump - .5) * (1.5 + .8 * look.z);
    if (rest + arm * .5 <= least) continue;
    // Every spark left a thin trail of smoke, so the ball has arms.
    float arms = textureLod(waves, q / max(r, .05) * .30 + look.y, 0.).r - .5;
    sum += look.x * smoothstep(least, .62, rest + arms * arm);
  }
  // Small curls eat into the edges and leave the thick middle alone. Those smaller than a pixel would only be specks, so read
  // them from a smaller version, which has their average.
  if (fine && sum > .01) {
    float curl = textureLod(curls, (drift + bend * 60.) / 92., log2(pixel * 96. / 92.) - 1.).r * .6 + textureLod(curls, (drift - bend * 30.) / 37., log2(pixel * 96. / 37.) - 1.).r * .4;
    sum *= smoothstep(.20, .62, curl + min(sum, 1.) * .22);
  }
  return sum;
}
// The grid's lowest corner, how many cells it has each way, how large one is, and how large the sheet is.
uniform vec3 low, cells;
uniform float cell;
uniform vec2 sheet;
// Where on the sheet a slice of the grid starts, in pixels.
vec2 sliceAt(float slice) { float across = floor(sheet.x / cells.x); return vec2(mod(slice, across), floor(slice / across)) * cells.xy; }`;

// How much of the brightest burst's light gets to each cell, because smoke on the way there shades it. And whether there's any smoke.
const shade = `
in vec2 at; out vec4 result;
${lampLight}
${inSmoke}
void main() {
  vec2 tile = floor(gl_FragCoord.xy / cells.xy);
  float across = floor(sheet.x / cells.x), slice = tile.y * across + tile.x;
  result = vec4(1., 0., 0., 1.);
  if (tile.x >= across || slice >= cells.z) return;
  vec3 p = low + vec3(floor(gl_FragCoord.xy) - tile * cells.xy, slice) * cell;
  bool close = false;
  for (int i = 0; i < count; i++) {
    float far = distance(p, puffs[i].xyz), reach = puffs[i].w * bound;
    close = close || far < reach + cell * 1.8; // the cells around a place shade it together
    if (far < reach + 38.) mine[mineCount++] = i;
  }
  if (!close) return;
  vec3 toLamp = normalize(lampAt[0].xyz - p + .001);
  result.r = exp(-(smokeAt(p + toLamp * 14., true, cell) + smokeAt(p + toLamp * 38., false, 1.)) * 1.5);
  result.g = min(1., smokeAt(p, false, 1.) * 20.); // even a trace of it has to show in so few steps from 0 to 1
}`;

const march = `
in vec2 at; out vec4 result;
${air}
${inSmoke}
uniform sampler2D grid;
uniform highp sampler2D depth;
uniform mat4 fromClip;
uniform vec3 eye, ahead;
uniform vec2 clip; // the nearest and the farthest the camera sees
uniform int steps;
uniform float near, far, smoke;
uniform float grain; // how large a pixel of the smoke is, a metre away
float jitter(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); } // Jorge Jimenez's gradient noise
// Blends the eight cells around a place. The graphics chip does it within a slice.
vec2 gridAt(vec3 p) {
  vec3 at = (p - low) / cell;
  float slice = floor(at.z);
  return mix(textureLod(grid, (sliceAt(slice) + at.xy + .5) / sheet, 0.).rg, textureLod(grid, (sliceAt(slice + 1.) + at.xy + .5) / sheet, 0.).rg, at.z - slice);
}

void main() {
  vec4 end = fromClip * vec4(at * 2. - 1., 1., 1.);
  vec3 way = normalize(end.xyz / end.w - eye);
  // Whatever stands in front of the smoke hides it.
  float seen = texture(depth, at).r * 2. - 1., wall = 2. * clip.x * clip.y / (clip.y + clip.x - seen * (clip.y - clip.x)) / dot(way, ahead);
  if (way.y < 0.) wall = min(wall, -eye.y / way.y); // the water
  // Only the stretch that crosses a puff is worth a walk. Most of the sky has none.
  float from = 1e9, to = 0., densest = 0.;
  for (int i = 0; i < count; i++) {
    vec3 off = eye - puffs[i].xyz;
    float middle = -dot(off, way), reach = puffs[i].w * bound, half_ = middle * middle - dot(off, off) + reach * reach;
    if (half_ <= 0.) continue;
    mine[mineCount++] = i;
    densest = max(densest, looks[i].x); from = min(from, middle - sqrt(half_)); to = max(to, middle + sqrt(half_));
  }
  from = max(from, 1.);
  to = min(to, wall);
  result = vec4(0., 0., 0., 1.);
  if (to <= from) return;
  // Thin smoke has little to miss, so it gets by with a few steps less.
  int rounds = clamp(int(ceil((to - from) / (far - near) * float(steps) * min(1., .8 + densest))), 6, steps);
  float stride = (to - from) / float(rounds), t = from + stride * jitter(gl_FragCoord.xy), through = 1.;
  vec3 light = vec3(0.), sky = airAt(vec3(way.x, .12, way.z)) * .9;
  for (int i = 0; i < rounds; i++, t += stride) {
    vec3 p = eye + way * t;
    vec2 known = gridAt(p);
    if (known.y <= 0.) continue;
    float thick = smokeAt(p, true, t * grain) * smoke;
    if (thick < .004) continue;
    // The shade gives the billows a dark side.
    vec3 here = lampsOn(p, normalize(lampAt[0].xyz - p + .001), 9.) * mix(.14, 1.35, known.x) + sky;
    float lost = 1. - exp(-thick * stride * .011);
    light += here * .08 * lost * through;
    through *= 1. - lost;
    if (through < .02) break;
  }
  result = vec4(light, through);
}`;
