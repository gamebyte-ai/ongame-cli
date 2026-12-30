import * as T from 'three';
import {Pass, genTarget} from '../pass.mjs';
import {noise} from '../noise.mjs';
import {seeded} from '../random.mjs';

// Up close, snow is a heap of ice plates, needles and broken star arms. This drops
// thousands of them onto a small tile and photographs it from above. The tile keeps
// which way every face points and how high it lies, to tip the surface and darken the gaps.
export const tileSize = .30; // metres across

export function genCrystals(renderer, cells = 1024) {
  const tile = genTarget(cells, cells, {
    depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 8,
  });
  const random = seeded(7), scene = new T.Scene(), camera = new T.OrthographicCamera(-.5, .5, .5, -.5, .01, 4);
  camera.position.set(0, 2, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  const material = new T.ShaderMaterial({
    glslVersion: T.GLSL3, side: T.DoubleSide,
    vertexShader: `flat out vec3 face; out float height;
      void main() {
        vec4 p = instanceMatrix * vec4(position, 1.);
        face = normalize(mat3(instanceMatrix) * normal);
        height = p.y; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `flat in vec3 face; in float height; out vec4 result;
      void main() { vec3 n = normalize(face); if (n.y < 0.) n = -n; result = vec4(n.xz, clamp(height * 16. + .5, 0., 1.), 1.); }`,
  });
  const kinds = [[plate(), 2600, [.0036, .0100]], [star(), 1900, [.0055, .0130]], [needle(), 2400, [.0040, .0100]], [new T.IcosahedronGeometry(1, 0), 5200, [.0016, .0042]]];
  const place = new T.Matrix4(), turn = new T.Quaternion(), size = new T.Vector3(), at = new T.Vector3();
  for (const [shape, count, [small, large]] of kinds) {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    flat.computeVertexNormals();
    const mesh = new T.InstancedMesh(flat, material, count * 4);
    let next = 0;
    for (let i = 0; i < count; i++) {
      const x = random() - .5, z = random() - .5, y = (random() - .5) * .022, scale = small + (large - small) * random() ** 2.2;
      // Flakes settle roughly flat, but every one at its own tilt.
      turn.setFromEuler(new T.Euler((random() - .5) * 2.1, random() * 6.283, (random() - .5) * 2.1, 'YXZ'));
      size.setScalar(scale);
      // Copy whatever hangs over an edge to the other side, so the tile repeats cleanly.
      for (const dx of [0, x > 0 ? -1 : 1]) for (const dz of [0, z > 0 ? -1 : 1]) mesh.setMatrixAt(next++, place.compose(at.set(x + dx, y, z + dz), turn, size));
      random(); // skipping one keeps the pile that was picked by eye
    }
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  renderer.compile(scene, camera);
  return {
    texture: tile.texture,
    build() {
      // Under them all lies older snow, slightly uneven.
      renderer.setRenderTarget(tile);
      const before = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha();
      renderer.setClearColor(new T.Color(0, 0, .3), .5);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setClearColor(before, alpha);
    },
  };
}

// Clumps of a few millimetres to a few centimetres, piled on each other: how high they are, and
// how they tip the surface. Those are two textures, because everything reads one or the other,
// and a graphics chip reads narrow textures much faster.
export function genClods(renderer, cells = 1024) {
  const tile = genTarget(cells, cells, {count: 2, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 8});
  const [heights, slopes] = tile.textures;
  heights.format = T.RedFormat; slopes.format = T.RGFormat;
  const pass = new Pass(renderer, `in vec2 at;
    layout(location = 0) out vec4 height;
    layout(location = 1) out vec4 slope;
    ${noise}
    float pile(vec2 p, int across, int salt) {
      p *= float(across);
      ivec2 cell = ivec2(floor(p));
      float top = 0.;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        ivec2 c = cell + ivec2(x, y);
        ivec2 wrapped = ivec2(mod(vec2(c), float(across)));
        uint seed = cellSeed(wrapped + salt);
        vec2 middle = vec2(c) + .1 + .8 * vec2(random(seed), random(seed));
        float radius = .24 + .62 * pow(random(seed), 2.), stretch = .7 + .6 * random(seed), angle = 6.283 * random(seed);
        vec2 away = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * (p - middle);
        away.x *= stretch;
        // Most are broken blocks with corners and a slanted top. A few are round.
        float tall = .35 + .65 * random(seed), slant = .5 * (random(seed) - .5), corner = 1. - max(abs(away.x), abs(away.y)) / (radius * .86);
        float block = smoothstep(0., .16, corner) * (.82 + slant * away.x / radius + slant * away.y / radius);
        float ball = pow(max(0., 1. - dot(away, away) / (radius * radius)), .42);
        top = max(top, tall * radius * (random(seed) < .7 ? block : ball));
      }
      return top;
    }
    float heap(vec2 p) {
      return .62 * pile(p, 22, 0) + .34 * pile(p + .37, 47, 91) + .19 * pile(p + .11, 103, 517) + .10 * pile(p, 219, 41);
    }
    void main() {
      float gap = 1. / ${cells}., here = heap(at);
      height = vec4(here);
      slope = vec4(vec2(heap(at + vec2(gap, 0.)), heap(at + vec2(0., gap))) - here, 0., 1.) * ${cells}. / 1.1 * .03;
    }`);
  return {heights, slopes, build: () => pass.draw(tile)};
}

function plate() { return new T.CylinderGeometry(1, 1, .16, 6); }
function needle() { return new T.CylinderGeometry(.13, .10, 2, 6).rotateZ(Math.PI / 2); }
function star() {
  // Six arms, each with two pairs of side branches.
  const points = [], bar = (x0, z0, x1, z1, wide) => {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), nx = -dz / l * wide, nz = dx / l * wide;
    points.push(x0 + nx, 0, z0 + nz, x0 - nx, 0, z0 - nz, x1, 0, z1);
  };
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, ex = Math.cos(a), ez = Math.sin(a);
    bar(0, 0, ex, ez, .13);
    for (const [along, long] of [[.45, .38], [.7, .24]]) for (const side of [-1, 1]) {
      const b = a + side * Math.PI / 3;
      bar(ex * along, ez * along, ex * along + Math.cos(b) * long, ez * along + Math.sin(b) * long, .07);
    }
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3));
}
