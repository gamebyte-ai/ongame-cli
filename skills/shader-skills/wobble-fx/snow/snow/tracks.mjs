import * as T from 'three';
import {Pass, genTarget} from '../pass.mjs';
import {noise} from '../noise.mjs';
import {wind} from './drifts.mjs';
import {cut, everything, join} from './field.mjs';
import {layerReads} from '../switches.mjs';

// What has happened to the snow since it fell. Each spot remembers how far it moved
// up or down, how hard it is packed, and how much loose snow lies on it.
const MOST = 24; // shapes pressed in at once
const STRIPS = 12;

export class Tracks {
  constructor(renderer, field, world) {
    Object.assign(this, {renderer, field});
    const {cells} = field;
    this.now = genTarget(cells);
    this.next = genTarget(cells);
    this.waiting = [];
    this.moving = 0; // seconds of slumping left
    this.before = null; // the part that changed last, still missing from the other copy
    this.changed = null;
    this.marked = null; // the part that anything has touched since the snow was fresh
    this.filling = 0;

    const shared = {tracks: {value: null}, area: field.area, untouched: {value: field.untouched.texture}, sweep: world.uniforms.sweep, driftsLayer: world.uniforms.driftsLayer};
    this.pressing = new Pass(renderer, `
      in vec2 at; out vec4 result;
      uniform sampler2D tracks, untouched;
      uniform vec4 area;
      ${layerReads}
      // Each shape's way from start to end, with its radius. A boot has radius -1 for the right
      // foot and -2 for the left, and which way it points at the end.
      uniform vec4 starts[${MOST}], ends[${MOST}];
      uniform int count;
      ${noise}
      float squareOf(float x) { return x * x; }
      // How far a boot sole reaches at a spot: below zero is inside it.
      float sole(vec2 q) {
        float toe = length(vec2(q.x - .006 * (1. - q.y * 6.), max(0., abs(q.y - .062) - .045))) - .048;
        float heel = length(vec2(q.x, max(0., abs(q.y + .098) - .018))) - .036;
        float arch = max(abs(q.x) - .027, abs(q.y + .03) - .06);
        return min(min(toe, heel), arch);
      }
      void main() {
        vec2 p = (at - .5) * area.z + area.xy;
        vec4 track = texelFetch(tracks, ivec2(gl_FragCoord.xy), 0);
        vec4 ground = texelFetch(untouched, ivec2(gl_FragCoord.xy), 0);
        float base = mix(ground.w, ground.x, driftsAt(p)), height = base + track.r;
        float rough = .30 + 1.15 * smoothstep(-.5, .6, layered(p * 3.6, 3)) + .30 * layered(p * 11., 3);
        for (int i = 0; i < count; i++) {
          vec3 a = starts[i].xyz, b = ends[i].xyz;
          float radius = starts[i].w;
          if (radius < 0.) {
            // A boot: flat, with a tread, pressed straight down.
            float c = cos(ends[i].w), s = sin(ends[i].w);
            vec2 q = mat2(c, s, -s, c) * (p - a.xz);
            if (radius < -1.5) q.x = -q.x;
            // Powder never breaks along a clean line. The toe drags some out in front as it leaves.
            float edge = sole(q) + .006 * wave(p * 13.) + .0012 * wave(p * 41.), ahead = smoothstep(.0, .16, q.y);
            float tread = .006 * smoothstep(.0, .5, sin(q.y * 260. + 2.2 * abs(q.x) * 60.)) * smoothstep(0., -.010, edge);
            float floor1 = a.y + tread + .05 * q.y;
            if (edge < 0. && height > floor1) {
              track.g = max(track.g, smoothstep(.0, .05, height - floor1));
              height = mix(height, floor1, smoothstep(0., -.016, edge));
            } else if (edge < .13 && edge > 0.) {
              float outward = edge / (.026 + .022 * ahead), ragged = .25 + .55 * min(1.7, rough * rough) + .7 * max(0., layered(p * 34., 2));
              // The pushed-up snow thins out, more in some places than in others.
              ragged *= smoothstep(.13, .035, edge + .03 * layered(p * 9., 2));
              height += (.007 + .009 * ahead) * outward * exp(1. - outward) * ragged;
              track.b = min(1., track.b + .60 * exp(-outward * .7) * ragged);
            }
            continue;
          }
          // The nearest point on the way from start to end, and the ball's underside there.
          vec2 way = b.xz - a.xz;
          float along = clamp(dot(p - a.xz, way) / max(dot(way, way), 1e-9), 0., 1.);
          vec3 middle = mix(a, b, along);
          // The edge of the trench wanders a little, however straight the ball rolls.
          float d = distance(p, middle.xz);
          d += .06 * layered(p * 3.1, 3) * smoothstep(.45, .95, d / radius);
          float moved = length(way), dropped = max(0., a.y - b.y);
          float deep = max(0., base - (b.y - radius));
          float mouth = sqrt(max(1e-6, radius * radius - squareOf(max(0., radius - deep))));
          if (d < radius) {
            float under = middle.y - sqrt(radius * radius - d * d);
            if (height > under) {
              track.g = max(track.g, .35 * smoothstep(0., .06, height - under));
              track.b *= .82;
              height = under;
            }
          }
          // Part of what it pushes away gets squeezed smaller. The rest piles up beside it.
          float outward = (d - mouth * .96) / (.012 + mouth * .54);
          if (outward > 0. && outward < 6. && deep > .002) {
            float pile = outward * exp(1. - outward) * max(0., rough);
            float share = deep * moved / (2. * mouth) * .17 + dropped * .26;
            height += pile * share;
            track.b = min(1., track.b + pile * share * 40.);
          }
        }
        track.r = height - base;
        result = track;
      }`, {
      ...shared, count: {value: 0},
      starts: {value: Array.from({length: MOST}, () => new T.Vector4())}, ends: {value: Array.from({length: MOST}, () => new T.Vector4())},
    });

    // Where snow is too steep to stand, some slides to the next spot. How steep it can
    // stand changes from place to place, so an edge breaks in pieces.
    this.slumping = new Pass(renderer, `
      in vec2 at; out vec4 result;
      uniform sampler2D tracks, untouched;
      uniform vec4 area;
      ${noise}
      ${layerReads}
      ivec2 last;
      vec3 look(ivec2 c) {
        c = clamp(c, ivec2(0), last);
        vec4 ground = texelFetch(untouched, c, 0);
        vec4 track = texelFetch(tracks, c, 0);
        return vec3(mix(ground.w, ground.x, driftsAt((vec2(c) + .5 - vec2(last + 1) * .5) * area.w + area.xy)) + track.r, track.g, track.b);
      }
      // Large patches hold or fail together, so a wall breaks up instead of hanging in folds.
      float holds(vec2 p) { return mix(.8, 1.35, smoothstep(-.4, .4, layered(p * 3.5 + 9., 4))); }
      void main() {
        last = textureSize(tracks, 0) - 1;
        ivec2 cell = ivec2(gl_FragCoord.xy);
        vec2 p = (at - .5) * area.z + area.xy;
        vec3 here = look(cell);
        vec4 track = texelFetch(tracks, cell, 0);
        float gained = 0.;
        for (int i = 0; i < 8; i++) {
          ivec2 step = ivec2[8](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1), ivec2(1, 1), ivec2(-1, -1), ivec2(1, -1), ivec2(-1, 1))[i];
          vec3 there = look(cell + step);
          float gap = area.w * length(vec2(step)), drop = there.x - here.x;
          // What a boot has packed stands almost upright. Loose snow slides like sand.
          float firm = max(here.y, there.y), loose = smoothstep(.15, .7, max(here.z, there.z)) * (1. - firm);
          float limit = mix(holds(p + vec2(step) * area.w * .5) + 2.2 * firm * firm, .72, loose) * gap;
          float slides = max(0., abs(drop) - limit) * .12;
          gained += sign(drop) * slides;
        }
        track.r += gained;
        track.b = min(1., track.b + abs(gained) * 90.);
        result = track;
      }`, shared);

    // Fresh snow and wind-blown snow settle in the hollows and wear down the rims.
    this.burying = new Pass(renderer, `
      in vec2 at; out vec4 result;
      uniform sampler2D tracks;
      uniform vec4 area; uniform float amount;
      ${noise}
      void main() {
        vec4 track = texture(tracks, at);
        vec2 p = (at - .5) * area.z + area.xy, wind = vec2(${wind});
        vec4 around = vec4(0.);
        for (int i = 0; i < 8; i++) { float a = float(i) * .7854; around += texture(tracks, at + vec2(cos(a), sin(a)) * area.w * 3. / area.z) / 8.; }
        // Snow drops out of the wind right behind anything that blocks it.
        float shelter = 0.;
        for (int i = 1; i <= 5; i++) shelter = max(shelter, texture(tracks, at - wind * float(i) * .035 / area.z).r - track.r);
        float fill = amount * (.35 + 5. * smoothstep(.0, .09, shelter)) * (1. + .6 * wave(p * 5.));
        track.r = mix(track.r, around.r, min(.6, amount * 2.4));
        track.r += track.r < 0. ? min(-track.r, fill * .085) : -min(track.r, amount * track.r * .55);
        track.g = max(0., track.g - amount * 1.4);
        track.b = max(0., track.b - amount * 1.5);
        result = track;
      }`, {tracks: {value: null}, area: field.area, amount: {value: 0}});
    this.clear();
  }

  clear() {
    for (const copy of [this.now, this.next]) { copy.scissorTest = false; this.renderer.setRenderTarget(copy); this.renderer.setClearColor(0, 0); this.renderer.clear(); }
    this.renderer.setRenderTarget(null);
    this.waiting.length = 0;
    this.moving = this.filling = 0;
    this.before = this.marked = null;
    this.changed = everything();
    this.fading = [];
  }

  // Push a ball of snow aside on its way from one point to another.
  press(from, to, radius) { this.waiting.push({from: from.clone(), to: to.clone(), radius, turn: 0}); }
  // Set down a boot. `floor` is the height of its sole, `turn` the way it points.
  stepOn({x, z}, floor, turn, left) {
    const at = new T.Vector3(x, floor, z);
    this.waiting.push({from: at, to: at, radius: left ? -2 : -1, turn});
  }

  run(pass, part, slow = false) {
    // Both copies have to end up the same, so redo what the other one missed.
    const whole = join(part, this.before);
    pass.uniforms.tracks.value = this.now.texture;
    cut(this.next, whole, this.field);
    pass.draw(this.next);
    [this.now, this.next] = [this.next, this.now];
    this.before = part;
    if (slow) this.fading = Array.from({length: STRIPS}, (_, i) => { const [west, north, east, south] = part, wide = (south - north) / STRIPS; return [west, north + wide * i, east, north + wide * (i + 1)]; });
    else this.changed = join(this.changed, part);
  }

  step(dt) {
    while (this.waiting.length) {
      const shapes = this.waiting.splice(0, MOST), {starts, ends, count} = this.pressing.uniforms;
      let part = null;
      shapes.forEach(({from, to, radius, turn}, i) => {
        starts.value[i].set(from.x, from.y, from.z, radius);
        ends.value[i].set(to.x, to.y, to.z, turn);
        const room = radius < 0 ? .36 : radius * 4.4 + .03;
        const box = [Math.min(from.x, to.x) - room, Math.min(from.z, to.z) - room, Math.max(from.x, to.x) + room, Math.max(from.z, to.z) + room];
        part = join(part, box);
      });
      count.value = shapes.length;
      this.run(this.pressing, part);
      this.marked = join(this.marked, part);
      this.sliding = this.moving > 0 ? join(this.sliding, part) : part;
      this.moving = 1.1;
    }
    if (this.moving > 0) {
      for (let i = 0; i < 3; i++) this.run(this.slumping, this.sliding);
      this.moving -= dt;
    }
  }

  // Let `amount` of fresh snow fall into the tracks. It adds up before it is drawn,
  // because very small changes would be lost to rounding. Where nothing has touched the snow
  // there is nothing to fill.
  bury(amount, often = false) {
    this.filling += amount;
    if (this.filling < (often ? .0015 : .004)) return;
    this.burying.uniforms.amount.value = this.filling;
    this.filling = 0;
    if (this.marked) this.run(this.burying, this.marked, !often);
  }

  // The part of the map that changed since the last time someone asked. Tracks that fill up by
  // themselves change too little to see, so they come in strips, one at a time. All at once they
  // would hold up a picture on a slow graphics chip.
  takeChanged() {
    const part = join(this.changed, this.fading.shift());
    this.changed = null;
    return part;
  }
}
