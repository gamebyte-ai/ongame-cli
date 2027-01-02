// A limb that came off: a second drawing of the same mesh that shows only the limb, on a chain of points that fall.
import * as T from 'three';
import {isShown, restMatrix} from './parts.mjs';
import {dress, shadows} from './skin.mjs';

const V = () => new T.Vector3(),
  one = new T.Vector3(1, 1, 1),
  d = V(),
  M = new T.Matrix4(),
  N = new T.Matrix4(),
  bend = new T.Quaternion(),
  STEP = 1 / 240,
  RUB = Math.exp(-14 * STEP);

export class Loose {
  constructor(bone, i, meshes, {scene, push, floor, linger}) {
    Object.assign(this, {floor, linger, age: 0, still: 0, left: 0, sunk: 0, copies: []});
    this.nodes = jointsOf(bone, meshes).map(({bone, at, r}) => ({bone, p: at, was: V(), v: push.clone(), r, low: 0}));
    const {nodes} = this;
    this.depth = 4 * Math.max(...nodes.map(n => n.r));
    // It starts where the animation left it, tips over and hops a little.
    nodes.forEach((n, k) => {
      n.v.y += 1.1;
      n.v.addScaledVector(push, (0.5 * k) / nodes.length);
    });
    this.links = nodes.slice(1).map((b, k) => {
      const a = nodes[k],
        way = b.p.clone().sub(a.p);
      return {a, b, long: way.length(), way: way.normalize(), turn: new T.Quaternion(), start: a.p.clone(), move: new T.Matrix4()};
    });
    // How close every second point can come, or an elbow folds like paper.
    this.bends = nodes.slice(2).map((b, k) => ({a: nodes[k], b, long: b.p.distanceTo(nodes[k].p)}));

    for (const {mesh, uniforms, before, thin} of meshes) {
      if (!isShown(mesh)) continue;
      const own = {...uniforms, loose: {value: 1}, cut: {value: 1}};
      for (const name of ['goneA', 'goneB', 'onlyA', 'onlyB']) own[name] = {value: uniforms[name].value.clone()};
      own.holes = {value: uniforms.holes.value.map(h => h.clone())};
      own.holeCount = {value: uniforms.holeCount.value};
      own[i < 4 ? 'onlyA' : 'onlyB'].value.setComponent(i % 4, 1);
      const ride = from => {
        for (let b = from; b; b = b.parent) {
          const k = this.links.findLastIndex(link => link.a.bone === b);
          if (k >= 0) return k;
        }
        return -1;
      };
      if (!mesh.isSkinnedMesh) {
        // A helmet or a sword goes along with the bone that carries it.
        const k = ride(mesh);
        if (k < 0) continue;
        own.loose.value = own.cut.value = 0; // nothing of it is cut
        const copy = new T.Mesh(mesh.geometry, dress(before.material, own, thin));
        copy.matrixWorld.copy(mesh.matrixWorld);
        copy.matrixWorldAutoUpdate = false;
        this.add(scene, mesh, copy, [copy], [k]);
        continue;
      }
      // Bones of its own, outside every tree, so that only the chain moves them.
      const bones = mesh.skeleton.bones.map(from => {
        const to = new T.Bone();
        to.matrixWorld.copy(from.matrixWorld);
        return to;
      });
      const rides = mesh.skeleton.bones.map(from => Math.max(0, ride(from))); // skin near the cut also leans on bones that stayed behind
      const copy = new T.SkinnedMesh(mesh.geometry, dress(before.material, own, thin));
      copy.bind(new T.Skeleton(bones, mesh.skeleton.boneInverses), mesh.bindMatrix);
      if (mesh.morphTargetInfluences) copy.morphTargetInfluences = mesh.morphTargetInfluences.slice();
      Object.assign(copy, shadows(own));
      this.add(scene, mesh, copy, bones, rides);
    }
  }
  // `moved` are the things whose place in the world the chain sets, `rides` the link each one follows.
  add(scene, mesh, copy, moved, rides) {
    const {castShadow, receiveShadow, renderOrder} = mesh;
    Object.assign(copy, {castShadow, receiveShadow, renderOrder, frustumCulled: false});
    copy.layers.mask = mesh.layers.mask;
    scene.add(copy);
    this.copies.push({copy, moved, rides, base: moved.map(b => b.matrixWorld.clone())});
  }

  // False once it has sunk into the ground.
  step(dt) {
    this.age += dt;
    if (this.age > this.linger) {
      this.sunk += dt * 0.25;
      if (this.sunk > this.depth) return false;
    }
    if (this.still < 0.4) {
      this.left = Math.min(this.left + dt, 0.1);
      for (; this.left >= STEP; this.left -= STEP) this.fall(STEP);
      for (const link of this.links) {
        d.copy(link.b.p).sub(link.a.p).normalize();
        link.turn.premultiply(bend.setFromUnitVectors(link.way, d));
        link.way.copy(d);
      }
    } else if (!this.sunk) return true;
    for (const {a, turn, start, move} of this.links) {
      d.copy(a.p).y -= this.sunk;
      move.compose(d, turn, one).multiply(N.makeTranslation(-start.x, -start.y, -start.z));
    }
    for (const {moved, rides, base} of this.copies) moved.forEach((b, k) => b.matrixWorld.multiplyMatrices(this.links[rides[k]].move, base[k]));
    return true;
  }
  fall(h) {
    const {nodes, floor} = this;
    for (const n of nodes) {
      n.was.copy(n.p);
      n.v.y -= 9.8 * h;
      n.p.addScaledVector(n.v, h);
      n.low = floor(n.p.x, n.p.z) + n.r; // once a step: a game may look this up in its terrain
    }
    for (let r = 0; r < 6; r++) {
      for (const {a, b, long} of this.links) hold(a, b, long, long, 1);
      for (const {a, b, long} of this.bends) hold(a, b, 0.7 * long, 1.03 * long, 0.6);
      for (const n of nodes) n.p.y = Math.max(n.p.y, n.low);
    }
    let fast = 0;
    for (const n of nodes) {
      const fell = n.v.y;
      n.v.copy(n.p).sub(n.was).divideScalar(h);
      if (n.p.y <= n.low + 0.0006) {
        if (fell < -0.9) n.v.y = Math.min(1.1, -fell * 0.24);
        n.v.x *= RUB;
        n.v.z *= RUB;
      }
      n.v.multiplyScalar(1 - 0.5 * h);
      fast = Math.max(fast, n.v.length());
    }
    this.still = fast < 0.06 ? this.still + h : 0;
  }
  dispose() {
    for (const {copy} of this.copies) {
      copy.removeFromParent();
      copy.skeleton?.dispose();
      copy.customDepthMaterial?.dispose();
      copy.customDistanceMaterial?.dispose();
      for (const m of [copy.material].flat()) m.dispose();
    }
  }
}

function hold(a, b, low, high, stiff) {
  d.copy(b.p).sub(a.p);
  const now = d.length() || 1e-6,
    goal = T.MathUtils.clamp(now, low, high);
  if (goal === now) return;
  d.multiplyScalar(((now - goal) / now / 2) * stiff);
  a.p.add(d);
  b.p.sub(d);
}

// The joints from the cut to the tip, at most four, each with the thickness of the limb there.
function jointsOf(first, meshes) {
  const spots = new Map(); // where the skin of each bone is
  for (const {mesh, parts} of meshes) {
    for (const {k, corners} of parts) {
      if (k < 0) continue;
      const bone = mesh.skeleton.bones[k],
        list = spots.get(bone) ?? [];
      restMatrix(mesh, k, M);
      for (let i = 0; i < corners.length; i += Math.max(1, corners.length >> 6)) {
        list.push(V().fromBufferAttribute(mesh.geometry.attributes.position, corners[i]).applyMatrix4(M));
      }
      spots.set(bone, list);
    }
  }
  const at = bone => V().setFromMatrixPosition(bone.matrixWorld),
    reach = bone => Math.max(0, ...bone.children.filter(c => c.isBone).map(c => at(c).distanceTo(at(bone)) + reach(c)));
  const joints = [];
  for (let bone = first; bone; bone = bone.children.filter(c => c.isBone).sort((a, b) => reach(b) - reach(a))[0]) {
    if (spots.has(bone) || bone === first) joints.push({bone, at: at(bone)});
    if (joints.length === 4) break;
  }
  // The last bone has no end of its own: go through the middle of its skin.
  const last = joints.at(-1),
    skin = spots.get(last.bone) ?? [],
    middle = skin.reduce((sum, p) => sum.add(p), V()).divideScalar(skin.length || 1);
  const tip = skin.length ? middle.multiplyScalar(2).sub(last.at) : last.at.clone().add(V().set(0, 0.1, 0));
  joints.push({bone: null, at: tip});
  joints.forEach((joint, i) => {
    const from = joints[Math.min(i, joints.length - 2)],
      to = joints[Math.min(i, joints.length - 2) + 1],
      way = to.at.clone().sub(from.at).normalize(),
      list = spots.get(from.bone) ?? [];
    let sum = 0;
    for (const p of list) sum += d.copy(p).sub(from.at).cross(way).length();
    joint.r = Math.max(0.01, list.length ? (sum / list.length) * 0.85 : 0.03);
  });
  return joints;
}
