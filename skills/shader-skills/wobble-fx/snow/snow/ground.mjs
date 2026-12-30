import * as T from 'three';
import {reading} from './reading.mjs';
import {shown, sky} from '../world/sky.mjs';
import {tileSize} from './crystals.mjs';
import {noise} from '../noise.mjs';
import {ribbons} from './stream.mjs';
import {wind} from './drifts.mjs';
import {genPiece, mayShow, strips} from '../sight.mjs';

// The ground is a set of square grids around the camera. Each one reaches twice as
// far as the last with cells twice as wide, so detail goes where the eye is. These are the
// geometry clipmaps of Frank Losasso and Hugues Hoppe (2004).
const PIECES = 8; // each grid is cut into this many pieces each way

function genGrids(across, levels) {
  const half = across / 2, wide = across / PIECES, positions = [], triangles = [], pieces = [];
  for (let level = 0; level < levels; level++) {
    const first = positions.length / 3, hole = level ? half / 2 - 2 : -1;
    for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) positions.push(x, y, level);
    for (let j = 0; j < PIECES; j++) for (let i = 0; i < PIECES; i++) {
      const left = i * wide - half, top = j * wide - half, start = triangles.length;
      strips(wide, wide, (column, row) => {
        const x = left + column, y = top + row;
        if (x >= -hole && x < hole && y >= -hole && y < hole) return;
        const a = first + (y + half) * (across + 1) + x + half, b = a + 1, c = a + across + 1, d = c + 1;
        if ((x + y) & 1) triangles.push(a, c, b, b, c, d); else triangles.push(a, c, d, a, d, b);
      });
      if (triangles.length > start) pieces.push({level, left, top, wide, start, count: triangles.length - start});
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(triangles);
  return {geometry, pieces};
}

export class Ground {
  constructor(world, {across, cell, levels}) {
    this.focus = {value: new T.Vector2()};
    this.reach = world.uniforms.farArea.value.z / 2; // the maps of the snow end here, and so does the ground
    this.cell = cell;
    this.group = new T.Group();
    const {geometry, pieces} = genGrids(across, levels), material = new T.ShaderMaterial({
      uniforms: {...world.uniforms, focus: this.focus, cell: {value: cell}}, defines: {HALF: (across / 2).toFixed(1), SMALL: tileSize.toFixed(3), LARGE: (tileSize * 2.7).toFixed(3)},
      glslVersion: T.GLSL3, vertexShader, fragmentShader,
    });
    this.pieces = pieces.map(piece => {
      const mesh = genPiece(geometry, material, piece.start, piece.count);
      mesh.renderOrder = 2; // after the trees close by, which hide some of it
      this.group.add(mesh);
      return {...piece, mesh, corners: Array.from({length: 8}, () => new T.Vector3())};
    });
  }
  follow(camera, target) { this.focus.value.set(camera.position.x, camera.position.z).lerp(new T.Vector2(target.x, target.z), .62); }
  look(view) {
    const {focus: {value: focus}, reach, cell} = this;
    for (const {level, left, top, wide, mesh, corners} of this.pieces) {
      // Where the vertex shader below puts this piece. Its corners may slide by a cell or so.
      const gap = cell * 2 ** level, middle = at => Math.floor(at / (gap * 2) + .5) * 2;
      const west = (left + middle(focus.x) - 2) * gap, north = (top + middle(focus.y) - 2) * gap, east = west + (wide + 4) * gap, south = north + (wide + 4) * gap;
      // The clearing is nearly level, and the land around it is not.
      const level1 = Math.max(-west, -north, east, south) < 8, low = level1 ? -1.5 : -12, high = level1 ? 2.5 : 10;
      corners.forEach((corner, i) => corner.set(i & 1 ? east : west, i & 2 ? high : low, i & 4 ? south : north));
      mesh.visible = west < reach && north < reach && east > -reach && south > -reach && mayShow(view, corners);
    }
  }
}

const vertexShader = `
uniform vec2 focus;
uniform float cell;
// Where grids meet, triangles get very thin. Reading a place at the middle of a pixel can then
// land outside the triangle, so ask for a spot inside it.
centroid out vec3 place;
centroid out vec2 fromFiner; // how far this is from the middle of the next finer grid, in halves of its width
${reading}
void main() {
  float gap = cell * exp2(position.z);
  vec2 middle = floor(focus / (gap * 2.) + .5) * 2.;
  vec2 grid = position.xy + middle;
  // Near its edge, each grid slides onto the wider one around it, so they meet.
  float edge = max(abs(position.x), abs(position.y)) / HALF;
  vec2 even = floor(grid * .5 + .25) * 2.;
  float slide = smoothstep(.80, .97, edge);
  vec2 p = mix(grid, even, slide) * gap;
  float finer = gap * .5;
  fromFiner = position.z < .5 ? vec2(9.) : (p - floor(focus / (finer * 2.) + .5) * 2. * finer) / (HALF * finer);
  place = vec3(p.x, snowHeight(p, gap * mix(.5, 1., slide)), p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.);
}`;

const fragmentShader = `
centroid in vec3 place; centroid in vec2 fromFiner; out vec4 result;
uniform sampler2D crystals, clodSlopes;
uniform float gust;
uniform vec3 carried;
const vec3 windWay = vec3(${wind[0]}, 0., ${wind[1]});
${noise}
${sky}
${shown}
${reading}
${ribbons}
// Clumps and crystals from one side. Gives how they tip the surface and how deep the gaps are.
vec3 crust(vec2 p, vec2 dx, vec2 dy, float rough) {
  const mat2 turn = mat2(.8, .6, -.6, .8);
  vec2 lumps = textureGrad(clodSlopes, p / 1.1, dx / 1.1, dy / 1.1).xy * (.085 + .42 * rough) + textureGrad(clodSlopes, turn * p / .41, turn * dx / .41, turn * dy / .41).xy * (.05 + .28 * rough);
  vec4 ice = textureGrad(crystals, p / SMALL, dx / SMALL, dy / SMALL);
  vec4 more = textureGrad(crystals, turn * p / LARGE, turn * dx / LARGE, turn * dy / LARGE);
  // Seen from further off, crystals blur into an even surface. Real snow stays grainy, so
  // the smaller they get, the more each one counts.
  float shrunk = max(length(dx), length(dy)) / SMALL * 1024.;
  float keep = clamp(sqrt(shrunk), 1., 2.6);
  return vec3(lumps - ice.xy * .46 * keep - more.xy * (.10 + .30 * rough) * keep, mix(ice.z, more.z, .15 + .3 * rough));
}
void main() {
  // Leave out what a finer grid already covers.
  if (max(abs(fromFiner.x), abs(fromFiner.y)) < 1. - .6 / HALF) discard;
  vec2 p = place.xz;
  if (max(abs(p.x - farArea.x), abs(p.y - farArea.y)) > farArea.z * .497) discard;
  layersAt(p);
  float far = distance(cameraPosition, place), stream = on(streamLayer, p);
  vec3 view = (cameraPosition - place) / far;
  vec4 detail = blendMaps(nearDetail, farDetail, p);
  vec4 light = blendMaps(nearLight, farLight, p);
  vec4 glow = blendMaps(nearGlow, farGlow, p);
  vec3 up = normalize(vec3(-detail.x, 1., -detail.y));

  // Look at the crust from above, and from the side where the snow is steep, so it never stretches.
  vec3 sides = pow(abs(up), vec3(5.)) * vec3(1., 1.6, 1.), tip = vec3(0.), dx = dFdx(place), dy = dFdy(place);
  sides /= sides.x + sides.y + sides.z;
  float pits = 0.;
  if (sides.y > .03) { vec3 c = crust(place.xz, dx.xz, dy.xz, detail.w); tip += sides.y * vec3(c.x, 0., c.y); pits += sides.y * c.z; }
  if (sides.x > .03) { vec3 c = crust(place.zy, dx.zy, dy.zy, detail.w); tip += sides.x * vec3(0., c.y, c.x); pits += sides.x * c.z; }
  if (sides.z > .03) { vec3 c = crust(place.xy, dx.xy, dy.xy, detail.w); tip += sides.z * vec3(c.x, c.y, 0.); pits += sides.z * c.z; }
  // Grain is strong in some patches and almost gone in others.
  float patchy = .62 + .55 * smoothstep(-.5, .6, layered(p * .9 + 11., 2));
  // Right in front of the lens you look into the gaps between the crystals.
  float close = smoothstep(.95, .35, far);
  vec3 fine = normalize(up - tip * grain * patchy * (1. + .35 * close));
  pits = mix(1., mix(.50 + .84 * pits, .40 + 1.02 * pits, close), grain * .85 * patchy);

  float ball = pastBall(place);
  // The low sun never reaches the bottom of a deep hollow.
  light.r *= ball * smoothstep(.10, .30, light.a);
  float lands = max(0., dot(fine, sun)) * light.r;
  // What soaks through to the shaded side has lost its red on the way.
  vec3 soaked = glow.rgb * mix(vec3(.60, .78, 1.38), vec3(1.), min(1., light.r * 2.));
  vec3 arrives = mix(vec3(lands), soaked * ball, vec3(.50, .56, .64) * scatter);
  // Snow throws light onward, so it brightens as you look toward the sun.
  arrives *= .90 + 1.25 * pow(max(0., dot(-view, sun)), 4.);
  // The ball hides part of the sky from the snow around it.
  vec3 toBall = ballAt.xyz - place; float apart = max(length(toBall), ballAt.w);
  light.a *= 1. - .92 * squared(ballAt.w / apart) * clamp(dot(up, toBall / apart) * .7 + .5, 0., 1.);
  // Light bounces between snow walls many times. Each bounce loses a little red first.
  vec3 keeps = vec3(.68, .80, .91), open = vec3(light.a) / (1. - keeps * (1. - light.a));
  // Down in a hollow the warm horizon is hidden, and only the blue overhead is left.
  vec3 fromSky = skylightOn(normalize(mix(vec3(0., 1., 0.), fine, smoothstep(.15, .85, light.a)))) * open;
  // A plain white floor in plain white light: without the sky's color the sun has none either.
  vec3 sunshine = mix(vec3(dot(sunColor, vec3(.34, .52, .14))), sunColor, .15 + .85 * skylight);
  vec3 color = (arrives * sunshine + fromSky) * pits * SNOW;
  // A thin veil of blowing snow lies over the ground and glows toward the sun.
  if (stream * gust > .5) {
    float veil = ribbon(p, carried) * smoothstep(.5, 3., gust) * stream * min(1., .11 / (max(0., view.y) + .06)) * .36;
    float toward = max(0., dot(-view, sun));
    vec3 blown = sunColor * (.09 + .30 * pow(toward, 5.)) * light.r + skylightOn(vec3(0., 1., 0.)) * .95;
    color = mix(color, blown, min(.8, veil));
  }
  result = vec4(shown(color, place), 1.);
}`;
