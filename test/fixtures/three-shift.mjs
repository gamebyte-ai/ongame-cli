// Enough of Three.js to shoot an enemy that only moves, never turns: a matrix here is just a shift.
// It keeps the one rule the test needs: only SkinnedMesh.updateMatrixWorld refreshes bindMatrixInverse,
// updateWorldMatrix does not. `THREE_MODULE=<three.module.js> node --test test/wobble-fx.test.mjs` runs the same test on the real one.
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { return Object.assign(this, { x, y, z }); }
  copy({ x, y, z }) { return this.set(x, y, z); }
  clone() { return new Vector3().copy(this); }
  add(v) { return this.addScaledVector(v, 1); }
  sub(v) { return this.addScaledVector(v, -1); }
  addScaledVector(v, s) { return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s); }
  multiplyScalar(s) { return this.set(this.x * s, this.y * s, this.z * s); }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  cross({ x, y, z }) { return this.set(this.y * z - this.z * y, this.z * x - this.x * z, this.x * y - this.y * x); }
  length() { return Math.hypot(this.x, this.y, this.z); }
  normalize() { return this.divideScalar(this.length() || 1); }
  distanceTo(v) { return this.clone().sub(v).length(); }
  applyMatrix4(m) { return this.add(m.at); }
  applyNormalMatrix() { return this; }
  setFromMatrixPosition(m) { return this.copy(m.at); }
  fromBufferAttribute({ array }, i) { return this.set(array[3 * i], array[3 * i + 1], array[3 * i + 2]); }
}
export class Matrix4 {
  at = new Vector3();
  copy(m) { this.at.copy(m.at); return this; }
  clone() { return new Matrix4().copy(this); }
  multiply(m) { this.at.add(m.at); return this; }
  multiplyMatrices(a, b) { return this.copy(a).multiply(b); }
  invert() { this.at.multiplyScalar(-1); return this; }
  compose(at) { this.at.copy(at); return this; }
  makeTranslation(x, y, z) { this.at.set(x, y, z); return this; }
  getMaxScaleOnAxis() { return 1; }
}
export class Matrix3 { getNormalMatrix() { return this; } }
export class Quaternion { setFromUnitVectors() { return this; } premultiply() { return this; } }
export class Vector4 {
  constructor(...v) { this.set(...v); }
  set(x = 0, y = 0, z = 0, w = 1) { return Object.assign(this, { x, y, z, w }); }
  setComponent(i, v) { this['xyzw'[i]] = v; }
  clone() { return new Vector4(this.x, this.y, this.z, this.w); }
}
export class Color {}
export class Box3 {
  low = new Vector3(Infinity, Infinity, Infinity);
  high = new Vector3(-Infinity, -Infinity, -Infinity);
  makeEmpty() { return this.copy(new Box3()); }
  copy(b) { this.low.copy(b.low); this.high.copy(b.high); return this; }
  applyMatrix4(m) { this.low.applyMatrix4(m); this.high.applyMatrix4(m); return this; }
  union(b) { this.expandByPoint(b.low); this.expandByPoint(b.high); return this; }
  expandByPoint(p) { for (const a of 'xyz') { this.low[a] = Math.min(this.low[a], p[a]); this.high[a] = Math.max(this.high[a], p[a]); } }
  distanceToPoint(p) { return Math.hypot(...[...'xyz'].map(a => Math.max(this.low[a] - p[a], 0, p[a] - this.high[a]))); }
}
// Rays go along negative Z, and a triangle counts as the box around its corners.
export class Ray {
  constructor(origin = new Vector3(), direction = new Vector3()) { Object.assign(this, { origin, direction }); }
  copy(r) { this.origin.copy(r.origin); this.direction.copy(r.direction); return this; }
  applyMatrix4(m) { this.origin.applyMatrix4(m); return this; }
  intersectsBox({ low, high }) { return ['x', 'y'].every(a => this.origin[a] >= low[a] && this.origin[a] <= high[a]); }
  intersectTriangle(a, b, c, cull, out) {
    const box = new Box3();
    for (const p of [a, b, c]) box.expandByPoint(p);
    return this.intersectsBox(box) ? out.set(this.origin.x, this.origin.y, a.z) : null;
  }
}
export const Triangle = {
  getNormal: (a, b, c, out) => out.set(0, 0, 1),
  getInterpolation: (at, a, b, c, u, v, w, out) => out.copy(at).sub(a).add(u),
};
export const MathUtils = { clamp: (v, low, high) => Math.max(low, Math.min(high, v)) };
export class BufferAttribute {
  constructor(array, size) { Object.assign(this, { array, size, count: array.length / size }); }
  getComponent(i, k) { return this.array[i * this.size + k]; }
}
export class BufferGeometry {
  index = null;
  attributes = {};
  setAttribute(name, value) { this.attributes[name] = value; return this; }
  addEventListener() {}
}
class Material {
  clone() { return new this.constructor(); }
  customProgramCacheKey() { return ''; }
  onBeforeCompile() {}
}
export class MeshBasicMaterial extends Material {}
export class MeshDepthMaterial extends Material {}
export class MeshDistanceMaterial extends Material {}

export class Group {
  name = '';
  visible = true;
  parent = null;
  children = [];
  layers = {};
  position = new Vector3();
  matrixWorld = new Matrix4();
  add(...list) { for (const child of list) { child.parent = this; this.children.push(child); } }
  traverse(see) { see(this); for (const child of this.children) child.traverse(see); }
  getObjectByName(name) {
    let found;
    this.traverse(o => { if (!found && o.name === name) found = o; });
    return found;
  }
  place() {
    this.matrixWorld.at.copy(this.position);
    if (this.parent) this.matrixWorld.multiply(this.parent.matrixWorld);
  }
  updateWorldMatrix(up, down) {
    if (up) this.parent?.updateWorldMatrix(true, false);
    this.place();
    if (down) for (const child of this.children) child.updateWorldMatrix(false, true);
  }
  updateMatrixWorld() {
    this.place();
    for (const child of this.children) child.updateMatrixWorld();
  }
}
export class Bone extends Group { isBone = true; }
export class Skeleton {
  constructor(bones, inverses) { Object.assign(this, { bones, boneInverses: inverses ?? bones.map(b => b.matrixWorld.clone().invert()) }); }
}
export class SkinnedMesh extends Group {
  isMesh = true;
  isSkinnedMesh = true;
  bindMatrix = new Matrix4();
  bindMatrixInverse = new Matrix4();
  constructor(geometry, material) { super(); Object.assign(this, { geometry, material }); }
  bind(skeleton, matrix = this.matrixWorld) {
    this.skeleton = skeleton;
    this.bindMatrix.copy(matrix);
    this.bindMatrixInverse.copy(matrix).invert();
  }
  getVertexPosition(i, out) {
    const { position, skinIndex, skinWeight } = this.geometry.attributes, from = new Vector3().fromBufferAttribute(position, i).applyMatrix4(this.bindMatrix);
    out.set(0, 0, 0);
    for (let j = 0; j < 4; j++) {
      const k = skinIndex.getComponent(i, j);
      out.addScaledVector(from.clone().applyMatrix4(this.skeleton.boneInverses[k]).applyMatrix4(this.skeleton.bones[k].matrixWorld), skinWeight.getComponent(i, j));
    }
    return out.applyMatrix4(this.bindMatrixInverse);
  }
  updateMatrixWorld() {
    super.updateMatrixWorld();
    this.bindMatrixInverse.copy(this.matrixWorld).invert();
  }
}
