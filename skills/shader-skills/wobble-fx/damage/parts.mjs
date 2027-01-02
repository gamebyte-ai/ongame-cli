// Which triangle follows which bone, and what a shot hits. A shot first tests a box for each bone, then bends
// only the triangles in the boxes it meets, the way the GPU draws them.
import * as T from 'three';

const known = new WeakMap(), // one list for all enemies that share a geometry and lose the same limbs
  M = new T.Matrix4(),
  tilt = new T.Matrix3(),
  local = new T.Ray(),
  reach = new T.Box3(),
  moved = new T.Box3(),
  at = new T.Vector3(),
  a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3();

// `shape` is the same geometry, plus how much of every vertex belongs to each limb.
export function partsOf(mesh, limbs) {
  const {geometry} = mesh,
    bones = mesh.isSkinnedMesh ? mesh.skeleton.bones : [],
    key = bones.length ? limbs.map(l => l.name).join() : '';
  if (!known.has(geometry)) known.set(geometry, new Map());
  const found = known.get(geometry).get(key);
  if (found) return found;
  let shape = geometry;
  const {position, skinIndex, skinWeight} = geometry.attributes,
    lead = new Uint16Array(position.count);
  if (bones.length) {
    const inside = bones.map(bone => limbs.map(limb => {
        for (let b = bone; b; b = b.parent) if (b === limb) return 1;
        return 0;
      })),
      share = new Float32Array(8);
    const A = new Uint8Array(position.count * 4),
      B = new Uint8Array(position.count * 4);
    for (let v = 0; v < position.count; v++) {
      let most = -1,
        sum = 0;
      share.fill(0);
      for (let j = 0; j < 4; j++) {
        const w = skinWeight.getComponent(v, j),
          bone = skinIndex.getComponent(v, j);
        if (w > most) [most, lead[v]] = [w, bone];
        sum += w;
        for (let l = 0; l < limbs.length; l++) share[l] += w * inside[bone][l];
      }
      for (let l = 0; l < 8; l++) (l < 4 ? A : B)[4 * v + (l % 4)] = Math.round((255 * share[l]) / (sum || 1));
    }
    shape = shared(geometry);
    shape.setAttribute('limbA', new T.BufferAttribute(A, 4, true));
    shape.setAttribute('limbB', new T.BufferAttribute(B, 4, true));
  }
  const lists = new Map(),
    {index} = geometry,
    count = index ? index.count : position.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const v = [0, 1, 2].map(k => (index ? index.getX(i + k) : i + k)),
      k = bones.length ? (lead[v[1]] === lead[v[2]] ? lead[v[1]] : lead[v[0]]) : -1;
    if (!lists.has(k)) lists.set(k, {k, corners: [], box: new T.Box3(), pull: new Set([k])}); // `pull`: every bone that moves this skin
    const list = lists.get(k);
    list.corners.push(...v);
    for (const n of v) {
      list.box.expandByPoint(at.fromBufferAttribute(position, n));
      if (k >= 0) for (let j = 0; j < 4; j++) if (skinWeight.getComponent(n, j) > 0) list.pull.add(skinIndex.getComponent(n, j));
    }
  }
  const made = {shape, parts: [...lists.values()]};
  known.get(geometry).set(key, made);
  return made;
}

// A second geometry on the same numbers, so the game's own one stays as it is.
function shared(geometry) {
  const {index, attributes, morphAttributes, morphTargetsRelative, groups, drawRange, boundingBox, boundingSphere} = geometry,
    shape = new T.BufferGeometry();
  Object.assign(shape, {index, attributes: {...attributes}, morphAttributes, morphTargetsRelative, groups, drawRange, boundingBox, boundingSphere});
  geometry.addEventListener('dispose', () => shape.dispose());
  return shape;
}

// Three.js draws nothing inside a hidden group either.
export function isShown(mesh) {
  for (let o = mesh; o; o = o.parent) if (!o.visible) return false;
  return true;
}

// The closest skin on a ray, without the limbs that are gone. `rest` is the same spot in the pose the mesh was made in.
export function strike(ray, meshes, isGone) {
  let best = null;
  for (const {mesh, parts} of meshes) {
    if (!isShown(mesh)) continue;
    const {position} = mesh.geometry.attributes;
    local.copy(ray).applyMatrix4(M.copy(mesh.matrixWorld).invert());
    for (const {k, corners, box, pull} of parts) {
      const bone = k < 0 ? null : mesh.skeleton.bones[k];
      if (isGone(bone ?? mesh)) continue;
      // Skin between two bones lies between where each of them alone would put it.
      reach.makeEmpty();
      for (const j of pull) reach.union(moved.copy(box).applyMatrix4(restMatrix(mesh, j, M)));
      if (!ray.intersectsBox(reach)) continue;
      for (let i = 0; i < corners.length; i += 3) {
        mesh.getVertexPosition(corners[i], a);
        mesh.getVertexPosition(corners[i + 1], b);
        mesh.getVertexPosition(corners[i + 2], c);
        if (!local.intersectTriangle(a, b, c, true, at)) continue;
        const world = at.clone().applyMatrix4(mesh.matrixWorld),
          distance = world.distanceTo(ray.origin);
        if (best && distance >= best.distance) continue;
        const normal = T.Triangle.getNormal(a, b, c, new T.Vector3()).applyNormalMatrix(tilt.getNormalMatrix(mesh.matrixWorld)),
          [u, v, w] = [0, 1, 2].map(n => new T.Vector3().fromBufferAttribute(position, corners[i + n])),
          rest = T.Triangle.getInterpolation(at, a, b, c, u, v, w, new T.Vector3());
        best = {mesh, bone, point: world, rest, normal, distance};
      }
    }
  }
  return best;
}

// From the pose the mesh was made in to the world, for skin that follows bone `k` (-1: no bones).
export function restMatrix(mesh, k, out) {
  if (k < 0) return out.copy(mesh.matrixWorld);
  return out
    .copy(mesh.matrixWorld)
    .multiply(mesh.bindMatrixInverse)
    .multiply(mesh.skeleton.bones[k].matrixWorld)
    .multiply(mesh.skeleton.boneInverses[k])
    .multiply(mesh.bindMatrix);
}
