import * as T from 'three';
import {look} from '../world/look.mjs';
import {noise} from '../noise.mjs';
import {shown} from '../world/sky.mjs';
import {cellSeed, following, seeded, share} from '../random.mjs';
import {lens} from '../lens.mjs';
import {mayShow} from '../sight.mjs';

// Snow crystals lying on top of the snow: six-armed stars, most of them broken, plates and
// needles, a few millimetres wide. They fill the ground around the spot the lens looks at, and are only
// worth drawing up close. Where each one lies follows from the number of its square.
const KINDS = 6; // different shapes
const TILES = 12; // tiles across the ground they cover

export class Stars {
  // `room` is how many metres lie between one crystal and the next.
  constructor(world, heights, {count, room}) {
    const random = seeded(31), across = Math.floor(Math.sqrt(count / KINDS));
    Object.assign(this, {heights, seen: null, across, room: room * Math.sqrt(KINDS), group: new T.Group()});
    this.uniforms = {...world.uniforms, middle: {value: new T.Vector2()}, reach: {value: 1}};
    for (let kind = 0; kind < KINDS; kind++) {
      const shape = [() => genStar(random, 6), () => genStar(random, 2), () => genStar(random, 3), () => genStar(random, 1), () => genPlate(random), genNeedle][kind]();
      const geometry = new T.InstancedBufferGeometry();
      geometry.setAttribute('position', shape.attributes.position);
      geometry.setIndex(shape.index);
      geometry.setAttribute('square', new T.InstancedBufferAttribute(new Int32Array(across * across * 2), 2).setUsage(T.DynamicDrawUsage));
      const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: T.DoubleSide, alphaToCoverage: true, uniforms: {...this.uniforms, kind: {value: kind}}, defines: {ACROSS: across, ROOM: this.room.toFixed(5)}, vertexShader, fragmentShader,
      }));
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }
  // Lay them around the point the camera looks at, but never far away.
  look(camera, target, view) {
    const away = camera.position.distanceTo(target);
    this.group.visible = away < 1.6;
    this.uniforms.middle.value.set(target.x, target.z);
    this.uniforms.reach.value = T.MathUtils.smoothstep(1.6 - away, 0, .5);
    if (!this.group.visible) return;
    // Up close the lens sees only a small part of the ground. Cut it into tiles, and list the
    // squares of the tiles in sight. The list changes only when the lens has moved on a little.
    const {across, room} = this, corner = [target.x, target.z].map(at => Math.floor(at / room) - across / 2), tiles = [], wide = Math.ceil(across / TILES);
    for (let j = 0; j < across; j += wide) for (let i = 0; i < across; i += wide) if (mayShow(view, this.cornersOf(corner[0] + i, corner[1] + j, wide))) tiles.push([i, j]);
    const seen = [corner, ...tiles].join();
    if (seen === this.seen) return;
    this.seen = seen;
    this.group.children.forEach(({geometry}, kind) => {
      const {square} = geometry.attributes, half = across / 2;
      let count = 0;
      for (const [left, top] of tiles) for (let j = top; j < Math.min(across, top + wide); j++) for (let i = left; i < Math.min(across, left + wide); i++) {
        // Leave out the ones that the shader below would.
        const x = corner[0] + i, y = corner[1] + j, luck = share(following(following(following(cellSeed(x + kind * 5167, y + kind * 5167)))));
        if (luck < T.MathUtils.smoothstep(Math.hypot(i - half, j - half) / half - 2.5 / half, .45, 1) || ((kind === 0 || kind === 4) && luck > .42)) continue;
        square.array[count * 2] = x;
        square.array[count * 2 + 1] = y;
        count++;
      }
      square.clearUpdateRanges();
      square.addUpdateRange(0, count * 2);
      square.needsUpdate = true;
      geometry.instanceCount = count;
    });
  }
  // The box around some squares, with room for the crystals on them.
  cornersOf(x, y, wide) {
    const {room, heights} = this, west = (x - 1) * room, east = (x + wide + 1) * room, north = (y - 1) * room, south = (y + wide + 1) * room;
    const tall = [[west, north], [east, north], [west, south], [east, south], [(west + east) / 2, (north + south) / 2]].map(at => heights(...at)), low = Math.min(...tall) - .06, high = Math.max(...tall) + .06;
    return Array.from({length: 8}, (_, i) => new T.Vector3(i & 1 ? east : west, i & 2 ? high : low, i & 4 ? south : north));
  }
}

// Up to six arms, each a thin blade with pairs of side branches that get shorter toward the
// tip. Stars rarely land whole.
function genStar(random, arms) {
  const points = [], pairs = 2 + Math.floor(random() * 4), longest = .30 + .30 * random(), first = .22 + .2 * random(), thick = .035 + .03 * random(), core = .10 + .18 * random();
  const blade = (x0, z0, x1, z1, wide) => {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), nx = -dz / l * wide, nz = dx / l * wide, mx = x0 + dx * .7, mz = z0 + dz * .7;
    // A ridge runs along the middle, so each side catches the light by itself.
    for (const s of [1, -1]) points.push(x0, .012, z0, x0 + nx * s, 0, z0 + nz * s, mx + nx * s * .9, 0, mz + nz * s * .9, x0, .012, z0, mx + nx * s * .9, 0, mz + nz * s * .9, x1, .004, z1);
  };
  for (let i = 0; i < arms; i++) {
    const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), b = a + Math.PI / 3;
    blade(0, 0, c, s, thick);
    points.push(0, .014, 0, c * core, .004, s * core, Math.cos(b) * core, .004, Math.sin(b) * core);
    for (let k = 0; k < pairs; k++) {
      const along = first + (1 - first) * (k + .3) / pairs, long = longest * (1 - along * .75) * (.8 + .4 * Math.sin(k * 2.1 + pairs));
      for (const side of [-1, 1]) { const d = a + side * Math.PI / 3; blade(c * along, s * along, c * along + Math.cos(d) * long, s * along + Math.sin(d) * long, thick * .72); }
    }
  }
  return shape(points);
}
// A six-sided plate with a raised rim and ribs.
function genPlate(random) {
  const points = [], inner = .55 + .2 * random();
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, b = a + Math.PI / 3, at = (angle, r, y) => [Math.cos(angle) * r, y, Math.sin(angle) * r];
    points.push(...at(0, 0, .02), ...at(a, inner * .72, .0), ...at(b, inner * .72, .0));
    points.push(...at(a, inner * .72, .0), ...at(a, .8, .09), ...at(b, .8, .09), ...at(a, inner * .72, .0), ...at(b, .8, .09), ...at(b, inner * .72, .0));
    points.push(...at(a, .8, .09), ...at(a, .92, .0), ...at(b, .92, .0), ...at(a, .8, .09), ...at(b, .92, .0), ...at(b, .8, .09));
  }
  return shape(points);
}
function genNeedle() { return new T.CylinderGeometry(.055, .045, 1.9, 6, 1).rotateZ(Math.PI / 2); }
// Corners that several triangles share are kept once.
function shape(points) {
  const places = [], seen = new Map(), index = [];
  for (let i = 0; i < points.length; i += 3) {
    const place = points.slice(i, i + 3), key = place.join();
    if (!seen.has(key)) { seen.set(key, places.length / 3); places.push(...place); }
    index.push(seen.get(key));
  }
  const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(places, 3));
  geometry.setIndex(index);
  return geometry;
}

const vertexShader = `
${noise}
${look}
${lens}
in ivec2 square; // which square of the ground it lies in
uniform vec2 middle; uniform float reach; uniform int kind;
out vec3 place; flat out float luck, bright, sharp;
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  uint seed = cellSeed(square + kind * 5167);
  vec2 p = (vec2(square) + vec2(random(seed), random(seed))) * ROOM;
  float whole = on(grainLayer, p) * reach, room = length(p - middle) / (float(ACROSS) * ROOM * .5);
  luck = random(seed);
  // They thin out toward the edge, so no border shows.
  if (whole < .01 || luck < smoothstep(.45, 1., room) || ((kind == 0 || kind == 4) && luck > .42)) return;
  float size = (.0007 + .0029 * pow(random(seed), 4.)) * whole;
  if (kind == 4) size *= .62;
  vec2 slope = textureLod(nearDetail, nearPlace(p), 1.).xy;
  vec3 up = normalize(vec3(-slope.x, 1., -slope.y) + (vec3(random(seed), .5, random(seed)) - .5) * 2.3), side = normalize(cross(up, vec3(0., .1, 1.))), ahead = cross(side, up);
  float turn = random(seed) * 6.283;
  vec3 q = vec3(position.x * cos(turn) - position.z * sin(turn), position.y, position.x * sin(turn) + position.z * cos(turn)) * size;
  place = vec3(p.x, snowHeight(p, .004) + size * (.25 + .5 * random(seed)), p.y) + side * q.x + up * q.y + ahead * q.z;
  bright = random(seed);
  // Far out of focus they may not stay so bright, or the blur breaks up into dots.
  sharp = 1. - .75 * smoothstep(6., 22., discOf(distance(cameraPosition, place)));
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.);
}`;

const fragmentShader = `
${look}
${shown}
in vec3 place; flat in float luck, bright, sharp; out vec4 result;
void main() {
  layersAt(place.xz);
  vec3 up = normalize(cross(dFdx(place), dFdy(place))), view = normalize(cameraPosition - place);
  if (dot(up, view) < 0.) up = -up;
  // Where the snow slopes away from the sun, only the ones that stand up catch it.
  float sunny = max(pastSnowAt(place), smoothstep(.62, .80, bright) * pastSnow(place)) * pastTrees(place, .0009);
  // Clear ice shows what lies under it, mirrors the sky at a slant and flashes when a face
  // lines up with the sun.
  float slant = pow(max(0., 1. - abs(dot(up, view))), 2.5), lines = pow(max(0., dot(reflect(-view, up), sun)), 180.), onward = pow(max(0., dot(-view, sun)), 3.);
  // Down in the shade it can't see the bright sky low around the sun, only the blue above.
  vec3 mirrored = reflect(-view, vec3(up.x, abs(up.y), up.z));
  mirrored.y = max(mirrored.y, .75 * (1. - sunny));
  sunny *= sharp;
  vec3 color = sunColor * sunny * (.06 + .72 * abs(dot(up, sun)) + .50 * onward) + skylightOn(up) * 1.7 + skyAt(normalize(mirrored)) * (.15 + .9 * slant);
  // The colors of a flash come from one of Inigo Quilez's cosine palettes.
  color += sunColor * sunny * lines * (.8 + 14. * on(sparkleLayer, place.xz)) * mix(vec3(1.), .5 + .5 * cos(6.283 * (bright * 3. + vec3(0., .33, .67))), .35);
  result = vec4(shown(color * (.66 + .66 * bright), place), clamp(.34 + .5 * slant + lines + .3 * bright, 0., 1.));
}`;
