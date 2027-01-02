// Which triangle follows which bone, and what a shot hits. The ray is moved into the resting pose of each bone,
// so nothing has to bend the mesh on the CPU: a shot tests a box for each bone, then only the triangles in the boxes it meets.
import * as T from 'three';

const known = new WeakMap(), // one list for all enemies that share a geometry and lose the same limbs
  M = new T.Matrix4(),
  back = new T.Matrix4(),
  tilt = new T.Matrix3(),
  local = new T.Ray(),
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
    if (!lists.has(k)) lists.set(k, {k, corners: [], box: new T.Box3()});
    const list = lists.get(k);
    list.corners.push(...v);
    for (const n of v) list.box.expandByPoint(at.fromBufferAttribute(position, n));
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

// The closest skin on a ray, without the limbs that are gone.
export function strike(ray, meshes, isGone) {
  let best = null;
  for (const {mesh, parts} of meshes) {
    if (!mesh.visible) continue;
    const {position} = mesh.geometry.attributes;
    for (const {k, corners, box} of parts) {
      const bone = k < 0 ? null : mesh.skeleton.bones[k];
      if (isGone(bone ?? mesh)) continue;
      restMatrix(mesh, k, M);
      local.copy(ray).applyMatrix4(back.copy(M).invert());
      if (!local.intersectsBox(box)) continue;
      for (let i = 0; i < corners.length; i += 3) {
        a.fromBufferAttribute(position, corners[i]);
        b.fromBufferAttribute(position, corners[i + 1]);
        c.fromBufferAttribute(position, corners[i + 2]);
        if (!local.intersectTriangle(a, b, c, true, at)) continue;
        const world = at.clone().applyMatrix4(M),
          distance = world.distanceTo(ray.origin);
        if (best && distance >= best.distance) continue;
        const normal = T.Triangle.getNormal(a, b, c, new T.Vector3()).applyNormalMatrix(tilt.getNormalMatrix(M));
        best = {mesh, bone, point: world, normal, distance};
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
