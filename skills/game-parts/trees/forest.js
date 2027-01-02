// Trees and bushes for a Three.js game, grown from a name and a seed. No model and no picture is needed.
//
//   const oak = growTree('Oak Small', { height: 4, seed: 12 });          // once, on the loading screen
//   scene.add(oak);
//   const wood = plant(oak, [{ x: 3, z: -5, turn: 1.2, scale: 0.9 }]);   // many copies of one tree in 2 draw calls
//   scene.add(wood);                                                     // plant(oak, spots, { far: true }) has a fifth of the triangles
//   each frame: oak.update(seconds);                                     // the wind, for the tree and its copies
//   wood.dispose(); oak.dispose();                                       // when you leave the scene
//
// `names` lists the trees. `leaf` is 'broad', 'needle' or 'blossom', or your own texture of a twig on a clear background
// that grows up from the bottom edge. `leafColor` and `barkColor` take any CSS colour; `fewer` (0 to 1) drops leaves.
// To change the shape itself, pass `shape: options => { options.branch.levels = 2; }` and see options.js.
// The growing and the meshes are ez-tree by Daniel Greenheck (MIT, see LICENSE); this file adds the leaves, the size and
// the copies.
import { CanvasTexture, Color, InstancedMesh, Object3D, SRGBColorSpace } from 'three';
import { Tree } from './tree.js';
import { TreePreset } from './presets.js';

export const names = Object.keys(TreePreset).filter(name => name !== 'Trellis');

const twigs = {
  broad(pen) {
    for (let i = 0; i < 9; i++) blade(pen, 128, 236 - i * 22, (i % 2 ? 1 : -1) * (1.15 - i * 0.08), 84 - i * 3, 21, i);
    blade(pen, 128, 64, 0, 62, 20, 9);
  },
  needle(pen) {
    for (let i = 0; i < 46; i++) blade(pen, 128, 250 - i * 4.6, (i % 2 ? 1 : -1) * 0.95, 92 - i * 1.1, 4, i);
  },
  blossom(pen) {
    for (const [i, [x, y, r]] of [[70, 84, 34], [150, 52, 32], [194, 112, 34], [118, 132, 38], [60, 168, 28], [172, 184, 30]].entries()) {
      for (let k = 0; k < 5; k++) blade(pen, x, y, (k * Math.PI * 2) / 5 + i, r * 1.35, r * 0.5, k + i);
      pen.fillStyle = '#c9a24a';
      pen.beginPath();
      pen.arc(x, y, r * 0.2, 0, 7);
      pen.fill();
    }
  },
};

// One leaf from (x, y), `turn` away from straight up. The greys are multiplied by the leaf colour.
function blade(pen, x, y, turn, length, half, i) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  const light = 78 + ((i * 37) % 20);
  const fill = pen.createLinearGradient(-half, 0, half, 0);
  fill.addColorStop(0.49, `hsl(0 0% ${light}%)`);
  fill.addColorStop(0.51, `hsl(0 0% ${light - 12}%)`);
  pen.fillStyle = fill;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.bezierCurveTo(-half * 1.3, -length * 0.35, -half * 0.8, -length * 0.75, 0, -length);
  pen.bezierCurveTo(half * 0.8, -length * 0.75, half * 1.3, -length * 0.35, 0, 0);
  pen.fill();
  pen.restore();
}

function drawTwig(kind) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const pen = canvas.getContext('2d');
  pen.strokeStyle = '#8d8d8d';
  pen.lineWidth = 5;
  pen.beginPath();
  pen.moveTo(128, 256);
  pen.lineTo(128, 50);
  pen.stroke();
  twigs[kind](pen);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function growTree(name, { height, seed, leaf, leafColor, barkColor, fewer = 0, shape } = {}) {
  if (!names.includes(name)) throw new Error(`no tree called ${name}; the names are ${names.join(', ')}`);
  const pine = name.startsWith('Pine'), aspen = name.startsWith('Aspen');
  const tree = new Tree(), { options } = tree;
  options.copy(structuredClone(TreePreset[name]));
  if (seed !== undefined) options.seed = seed;
  options.bark.textured = false;
  options.bark.tint = new Color(barkColor ?? (aspen ? '#d9d4c5' : pine ? '#6b4a35' : '#7a5c44')).getHex();
  options.leaves.tint = new Color(leafColor ?? (aspen ? '#d9b83c' : pine ? '#3f6b45' : '#6f9c3f')).getHex();
  const kind = leaf ?? (pine ? 'needle' : 'broad');
  options.leaves.map = typeof kind === 'string' ? drawTwig(kind) : kind;
  options.leaves.count = Math.max(1, Math.round(options.leaves.count * (1 - fewer)));
  shape?.(options);
  tree.generate();
  if (height) {
    tree.leavesMesh.geometry.computeBoundingBox();
    tree.branchesMesh.geometry.computeBoundingBox();
    tree.scale.setScalar(height / Math.max(tree.leavesMesh.geometry.boundingBox.max.y, tree.branchesMesh.geometry.boundingBox.max.y));
  }
  tree.dispose = () => {
    for (const mesh of [tree.branchesMesh, tree.leavesMesh]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    if (typeof kind === 'string') options.leaves.map.dispose();
  };
  return tree;
}

const FAR = { sectionStride: 6, segmentFactor: 0.4, leafStride: 2, leafScale: 1.3, billboard: 'single' };

// Copies of one tree. The tree itself may stay out of the scene, but call its update() for the wind.
export function plant(tree, spots, { far = false } = {}) {
  const wood = new Object3D(), spot = new Object3D(), light = far ? tree.createGeometry(FAR) : null;
  for (const [mesh, geometry] of [[tree.branchesMesh, light?.branches], [tree.leavesMesh, light?.leaves]]) {
    const copies = new InstancedMesh(geometry ?? mesh.geometry, mesh.material, spots.length);
    spots.forEach(({ x, y = 0, z, turn = 0, scale = 1 }, i) => {
      spot.position.set(x, y, z);
      spot.rotation.y = turn;
      spot.scale.copy(tree.scale).multiplyScalar(scale);
      spot.updateMatrix();
      copies.setMatrixAt(i, spot.matrix);
    });
    copies.castShadow = copies.receiveShadow = true;
    wood.add(copies);
  }
  wood.dispose = () => {
    for (const copies of wood.children) copies.dispose();
    light?.branches.dispose();
    light?.leaves.dispose();
  };
  return wood;
}
