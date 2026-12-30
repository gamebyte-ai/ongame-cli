import * as T from 'three';
import {Pass, genTarget} from '../pass.mjs';
import {noise} from '../noise.mjs';
import {drifts} from './drifts.mjs';
import {layerReads} from '../switches.mjs';
import {lightShader, glowShader} from './light.mjs';

// The snow is a map seen from above. Every spot stores a height, and the light on
// it is worked out on the same map, so a shadow costs the same from any camera.
// Two maps cover the ground: a sharp one where things happen and a wide one around it.
export class Field {
  constructor(renderer, world, {size, cells, lightCells, fine}) {
    Object.assign(this, {renderer, size, cells});
    const smooth = renderer.extensions.has('OES_texture_float_linear') ? T.FloatType : T.HalfFloatType;
    const mips = {generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter};
    this.untouched = genTarget(cells, cells, {type: smooth});
    this.shape = genTarget(cells, cells, {count: 2, ...mips});
    this.shape.textures[1].type = smooth;
    this.shape.textures[1].format = T.RedFormat;
    this.light = genTarget(lightCells);
    this.glow = [genTarget(lightCells, lightCells, mips), genTarget(lightCells)];
    this.shade = genTarget(lightCells, lightCells, {format: T.RedFormat});

    // How shaders find their way around this map: its middle, its size, and the size of one cell.
    this.area = {value: new T.Vector4(0, 0, size, size / cells)};
    const area = this.area;
    this.bake = new Pass(renderer, `
      in vec2 at; out vec4 result;
      uniform vec4 area; uniform float fine;
      ${drifts}
      ${world.land}
      float snow(vec2 p) { float hill = banks(p); return land(p) + hill + driftHeight(p, fine, hill); }
      void main() {
        vec2 p = (at - .5) * area.z + area.xy;
        float gap = area.w;
        float height = snow(p);
        // Slopes come from close neighbours, because a stored height is too coarse for them.
        float right = snow(p + vec2(gap, 0.));
        float up = snow(p + vec2(0., gap));
        result = vec4(height, (right - height) / gap, (up - height) / gap, land(p));
      }`, {area, fine: {value: fine}, ...world.trunks}, {defines: {TRUNKS: world.trunks.trunks.value.length}});

    // The untouched snow plus whatever has pressed into it.
    this.compose = new Pass(renderer, `
      in vec2 at;
      layout(location = 0) out vec4 detail;
      layout(location = 1) out vec4 height;
      uniform sampler2D untouched, tracks, clods;
      uniform vec4 area; uniform float hasTracks;
      ${noise}
      ${layerReads}
      float tracksOn, crumbs;
      // Here and there the crust is rough all by itself.
      float rough;
      float added(ivec2 cell, vec2 p) {
        ivec2 last = textureSize(tracks, 0) - 1;
        vec4 track = texelFetch(tracks, clamp(cell, ivec2(0), last), 0);
        return tracksOn * track.r + crumbs * max(track.b * tracksOn, rough * (1. - track.g)) * ((texture(clods, p / 1.1).r - .14) * .032 + (texture(clods, p / .43 + .3).r - .14) * .013);
      }
      void main() {
        vec2 p = (at - .5) * area.z + area.xy;
        vec4 ground = texture(untouched, at);
        tracksOn = on(tracksLayer, p); crumbs = on(grainLayer, p);
        float drifts = driftsAt(p);
        // Where the drifts are still rising, the wave itself has a slope too.
        vec2 rising = vec2(driftsAt(p + vec2(.02, 0.)), driftsAt(p + vec2(0., .02))) - drifts;
        vec2 slope = ground.yz * drifts + rising / .02 * (ground.x - ground.w);
        float total = mix(ground.w, ground.x, drifts), packed = 0., loose = 0.;
        if (hasTracks > 0.) {
          ivec2 cell = ivec2(gl_FragCoord.xy);
          rough = .30 * smoothstep(.12, .55, layered(p * .75 + 5., 2));
          float l = added(cell - ivec2(1, 0), p - vec2(area.w, 0.)), r = added(cell + ivec2(1, 0), p + vec2(area.w, 0.));
          float d = added(cell - ivec2(0, 1), p - vec2(0., area.w)), u = added(cell + ivec2(0, 1), p + vec2(0., area.w));
          slope += vec2(r - l, u - d) / (2. * area.w);
          total += added(cell, p);
          vec4 track = texelFetch(tracks, cell, 0) * tracksOn;
          packed = track.g; loose = track.b;
        }
        detail = vec4(slope, packed, loose);
        height = vec4(total);
      }`, {
      area, untouched: {value: this.untouched.texture}, tracks: {value: null}, hasTracks: {value: 0}, clods: world.clods,
      ...world.switches.uniforms,
    });

    // A small copy of the untouched heights for the parts that run in JavaScript.
    this.small = genTarget(512, 512, {type: T.FloatType});
    this.copying = new Pass(renderer, 'in vec2 at; out vec4 result; uniform sampler2D untouched; void main() { result = texture(untouched, at); }', {untouched: {value: this.untouched.texture}});

    const heights = {value: this.shape.textures[1]}, detail = {value: this.shape.textures[0]};
    this.lighting = new Pass(renderer, lightShader, {area, heights, shade: {value: this.shade.texture}, sun: world.sun, spread: {value: .012}});
    this.glowing = new Pass(renderer, glowShader.arrive, {detail, lightMap: {value: this.light.texture}, area, sun: world.sun, ...world.switches.uniforms});
    this.spreading = new Pass(renderer, glowShader.spread, {arrived: {value: this.glow[0].texture}, area});
  }

  // The parts other shaders need to read this map.
  uniforms(name) {
    return {
      [name + 'Area']: this.area, [name + 'Detail']: {value: this.shape.textures[0]}, [name + 'Height']: {value: this.shape.textures[1]},
      [name + 'Light']: {value: this.light.texture}, [name + 'Glow']: {value: this.glow[1].texture},
    };
  }

  // Work out the untouched snow. Returns its small copy.
  build() {
    this.bake.draw(this.untouched);
    this.copying.draw(this.small);
    const {width, height} = this.small, values = new Float32Array(width * height * 4);
    this.renderer.readRenderTargetPixels(this.small, 0, 0, width, height, values);
    this.small.dispose();
    return values;
  }

  // Work out the shape or the light again after something changed, but only where it matters.
  reshape(tracks = null, part = everything()) {
    this.compose.uniforms.tracks.value = tracks;
    this.compose.uniforms.hasTracks.value = tracks ? 1 : 0;
    this.run(this.compose, this.shape, part, .05);
  }
  relight(part = everything()) {
    this.run(this.lighting, this.light, part, 1.6);
    this.run(this.glowing, this.glow[0], part, 1.6);
    this.run(this.spreading, this.glow[1], part, 1.8);
  }
  run(pass, target, part, room) {
    cut(target, part, this, room);
    pass.draw(target);
  }
}

// Parts of the map are boxes on the ground: west, north, east, south, in metres.
export const everything = () => [-1e3, -1e3, 1e3, 1e3];
// The box around two parts. Either may be missing.
export const join = (a, b) => !a || !b ? a ?? b ?? null : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

// Only draw inside a part of the map.
export function cut(target, [west, north, east, south], field, room = 0) {
  const {x, y, z: size} = field.area.value, cells = target.width;
  const cell = value => Math.max(0, Math.min(cells, value));
  const left = cell(Math.floor(((west - room - x) / size + .5) * cells)), low = cell(Math.floor(((north - room - y) / size + .5) * cells));
  const right = cell(Math.ceil(((east + room - x) / size + .5) * cells)), high = cell(Math.ceil(((south + room - y) / size + .5) * cells));
  target.scissorTest = true;
  target.scissor.set(left, low, Math.max(0, right - left), Math.max(0, high - low));
}
