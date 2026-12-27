// Measures and repairs how a skinned character deforms while a clip plays (three.js). Pass your game's THREE in.
// Run it in a dev page: probeClip() -> save `track` as JSON -> python3 skills/juice/motion.py track.json

const MAX_FRAMES = 3600; // one minute at 60 fps

function skins(root) {
  const out = [];
  root.traverse((o) => { if (o.isSkinnedMesh) out.push(o); });
  return out;
}

function boneNamed(root, name) {
  const bone = root.getObjectByName(name);
  if (!bone?.isBone) throw new Error(`no bone named "${name}"`);
  return bone;
}

function childBone(bone) {
  const child = bone.children.find((c) => c.isBone && !c.userData.halfOf);
  if (!child) throw new Error(`"${bone.name}" has no child bone, so its limb direction is unknown`);
  return child;
}

const slots = (mesh) => mesh.geometry.attributes.skinIndex.itemSize;

function weightOn(mesh, vertex, boneIds) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  let sum = 0;
  for (let s = 0; s < slots(mesh); s++) {
    if (boneIds.includes(skinIndex.getComponent(vertex, s))) sum += skinWeight.getComponent(vertex, s);
  }
  return sum;
}

/** The weight slot in which `vertex` follows bone `id`, or -1. */
function slotOf(mesh, vertex, id) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  for (let s = 0; s < slots(mesh); s++) {
    if (skinIndex.getComponent(vertex, s) === id && skinWeight.getComponent(vertex, s) > 0) return s;
  }
  return -1;
}

const bindPoint = (THREE, mesh, i) =>
  new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.bindMatrix);
const bindJoint = (THREE, mesh, id) =>
  new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[id].clone().invert());
const posedPoint = (THREE, mesh, i) => mesh.localToWorld(mesh.getVertexPosition(i, new THREE.Vector3()));

/** Opposite skin points around a joint, chosen in the bind pose. `joint` is the lower bone: the shin for a knee. */
function jointPairs(THREE, root, joint, slab) {
  const bone = boneNamed(root, joint);
  const child = childBone(bone);
  const pairs = [];
  for (const mesh of skins(root)) {
    const { bones } = mesh.skeleton;
    const [id, up, down] = [bones.indexOf(bone), bones.indexOf(bone.parent), bones.indexOf(child)];
    if (id < 0 || up < 0 || down < 0) continue;
    const helper = bones.findIndex((b) => b.userData.halfOf === joint);
    const centre = bindJoint(THREE, mesh, id);
    const axis = bindJoint(THREE, mesh, down).sub(centre);
    const reach = axis.length() * slab;
    axis.normalize();
    const ring = [];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const point = bindPoint(THREE, mesh, i);
      const dir = point.clone().sub(centre);
      const along = dir.dot(axis);
      if (Math.abs(along) > reach || weightOn(mesh, i, [id, up, helper]) < 0.5) continue;
      ring.push({ i, point, dir: dir.addScaledVector(axis, -along).normalize() });
    }
    const across = new Map(ring.map((a) => [a, ring.reduce((best, c) => (c.dir.dot(a.dir) < best.dir.dot(a.dir) ? c : best), a)]));
    for (const [a, b] of across) {
      if (b.dir.dot(a.dir) > -0.8) continue; // nothing on the far side
      if (across.get(b) === a && b.i < a.i) continue; // the same pair, seen from the other side
      pairs.push({ mesh, id, a: a.i, b: b.i, rest: a.point.distanceTo(b.point) });
    }
  }
  if (pairs.length < 4) throw new Error(`too few skin points around "${joint}": raise slab above ${slab}`);
  return pairs;
}

/** Narrowest width at the joint now, as a share of its bind width. */
function narrowest(THREE, pairs) {
  const scales = new Map();
  let least = Infinity;
  for (const { mesh, id, a, b, rest } of pairs) {
    if (!scales.has(mesh)) {
      const { bones, boneInverses } = mesh.skeleton;
      scales.set(mesh, new THREE.Matrix4().multiplyMatrices(bones[id].matrixWorld, boneInverses[id]).getMaxScaleOnAxis());
    }
    const now = posedPoint(THREE, mesh, a).distanceTo(posedPoint(THREE, mesh, b));
    least = Math.min(least, now / (scales.get(mesh) * rest));
  }
  return least;
}

/** The skin point of `foot` that gets lowest in the clip, so it is one the foot really stands on. */
function solePoint(THREE, root, foot, eachPose) {
  const bone = boneNamed(root, foot);
  const points = [];
  for (const mesh of skins(root)) {
    const id = mesh.skeleton.bones.indexOf(bone);
    if (id < 0) continue;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      if (weightOn(mesh, i, [id]) >= 0.5) points.push({ mesh, i });
    }
  }
  if (!points.length) throw new Error(`no skin follows "${foot}"`);
  let sole = null, lowest = Infinity;
  eachPose(() => {
    for (const p of points) {
      const { y } = posedPoint(THREE, p.mesh, p.i);
      if (y < lowest) [sole, lowest] = [p, y];
    }
  });
  return sole;
}

/**
 * Play one clip and measure the real skin.
 * joints: lower bones to check (shin = knee, forearm = elbow, hand = wrist). feet: the bone that carries the sole.
 * bones: any bones to follow, such as hips, spine, head, arms and legs. Each one writes its place, seen from `root`, and its turn.
 * place(t): move `root` as the game does. Leave it out for an in-place clip: `contactSpeed` is then the stride speed.
 * timeScale: the action.timeScale the game uses, above 0. place(t) and `track` stay in game seconds.
 * contactSpeed is null for a foot that is never down for two frames in a row: raise fps, or the clip has no step.
 * after(): whatever the game runs after the mixer (joint helpers, IK).
 */
export function probeClip({ THREE, root, clip, joints = [], feet = [], bones = [], height, place, after, timeScale = 1, fps = 60, slab = 0.12 }) {
  if (!(timeScale > 0 && fps > 0)) throw new RangeError(`timeScale ${timeScale} and fps ${fps} must be above 0: a stopped character has no stride to probe`);
  if (feet.length && !(height > 0)) throw new RangeError(`height ${height} must be above 0 to find planted feet`);
  const duration = clip.duration / timeScale;
  const lastFrame = Math.round(duration * fps);
  if (!(lastFrame >= 1 && lastFrame < MAX_FRAMES)) {
    throw new RangeError(`"${clip.name}" plays for ${duration} s at ${fps} fps: probe 2 to ${MAX_FRAMES} frames`);
  }
  fps = lastFrame / duration; // the last frame is the end of the clip, so motion.py --loop compares it with the start
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1).play();
  action.clampWhenFinished = true; // hold the end pose: a looping action shows the first pose there
  action.timeScale = timeScale;
  const pose = (t) => { action.paused = false; mixer.setTime(t); place?.(t); after?.(); root.parent?.updateWorldMatrix(true, false); root.updateMatrixWorld(true); };
  const home = [root.position, root.quaternion, root.scale].map((v) => [v, v.clone()]);
  try {
    pose(0);
    const pairs = Object.fromEntries(joints.map((j) => [j, jointPairs(THREE, root, j, slab)]));
    const eachPose = (look) => { for (let n = 0; n < 24; n++) { pose((n / 24) * duration); look(); } };
    const soles = Object.fromEntries(feet.map((f) => [f, solePoint(THREE, root, f, eachPose)]));
    const width = Object.fromEntries(joints.map((j) => [j, { narrowest: Infinity, at: 0 }]));
    // up: y, so motion.py ignores a foot that only lowers or lifts
    const track = { fps, up: 1, tracks: {}, contacts: {}, travels: place ? feet : [],
      degrees: [...joints.map((j) => `${j} bend`), ...bones.map((b) => `${b} turn`)] };
    for (const j of joints) track.tracks[`${j} bend`] = [];
    for (const f of feet) track.tracks[f] = [];
    const followed = bones.map((b) => ({ bone: boneNamed(root, b), places: track.tracks[`${b} place`] = [], turns: track.tracks[`${b} turn`] = [] }));

    const at = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    for (let n = 0; n <= lastFrame; n++) {
      const t = n / fps;
      pose(t);
      for (const j of joints) {
        const now = narrowest(THREE, pairs[j]);
        if (now < width[j].narrowest) width[j] = { narrowest: now, at: t };
        const bone = boneNamed(root, j);
        const joint = at(bone);
        const bend = joint.clone().sub(at(bone.parent)).angleTo(at(childBone(bone)).sub(joint));
        track.tracks[`${j} bend`].push([THREE.MathUtils.radToDeg(bend)]);
      }
      for (const f of feet) track.tracks[f].push(posedPoint(THREE, soles[f].mesh, soles[f].i).toArray());
      const facing = root.getWorldQuaternion(new THREE.Quaternion()).invert();
      const origin = at(root);
      for (const { bone, places, turns } of followed) {
        places.push(at(bone).sub(origin).applyQuaternion(facing).toArray());
        // A quaternion moves by half the angle, in radians. q and -q are one pose: keep the sign of the frame before.
        const turn = bone.quaternion.toArray().map((x) => 2 * THREE.MathUtils.radToDeg(x));
        const flipped = turns.at(-1)?.reduce((sum, x, k) => sum + x * turn[k], 0) < 0;
        turns.push(flipped ? turn.map((x) => -x) : turn);
      }
    }

    // A foot counts as planted while its sole point is within 2% of the body height of its lowest frame.
    const contactSpeed = {};
    for (const f of feet) {
      const path = track.tracks[f];
      const floor = Math.min(...path.map((p) => p[1])) + 0.02 * height;
      const spans = [];
      const steps = [];
      path.forEach((p, n) => {
        if (p[1] > floor) return;
        const last = spans.at(-1);
        if (last && last[1] === n - 1) {
          last[1] = n;
          steps.push(Math.hypot(p[0] - path[n - 1][0], p[2] - path[n - 1][2]));
        } else spans.push([n, n]);
      });
      track.contacts[f] = spans.filter(([a, b]) => b > a).map(([a, b]) => [a / fps, b / fps]);
      steps.sort((a, b) => a - b); // the middle step, so touchdown and lift-off do not count
      contactSpeed[f] = steps.length ? steps[steps.length >> 1] * fps : null;
    }
    return { width, contactSpeed, track };
  } finally {
    mixer.stopAllAction();
    for (const [v, was] of home) v.copy(was); // place() moved the model
  }
}

/**
 * Add a bone that turns half as far as `joint` and give it the skin the two limb bones share, so a bend or a twist
 * keeps its width. No new weight slot is used. Call it once after load and before cloning; call it again on each
 * clone to get that clone's updater. Run the returned function every frame, after mixer.update().
 */
export function addJointHelper(THREE, root, joint) {
  const bone = boneNamed(root, joint);
  let helper = bone.parent.children.find((c) => c.userData.halfOf === joint);
  if (!helper) {
    const limb = [bone.parent, bone];
    const meshes = skins(root).filter((mesh) => limb.every((b) => mesh.skeleton.bones.includes(b)));
    if (!meshes.length) throw new Error(`no skin uses "${joint}" and its parent bone`);
    const { bones, boneInverses } = meshes[0].skeleton;
    const [upInverse, inverse] = limb.map((b) => boneInverses[bones.indexOf(b)]);
    const turn = new THREE.Quaternion();
    new THREE.Matrix4().multiplyMatrices(upInverse, inverse.clone().invert())
      .decompose(new THREE.Vector3(), turn, new THREE.Vector3());
    helper = new THREE.Bone();
    helper.name = `${joint}_half`;
    helper.userData = { halfOf: joint, rest: turn.toArray() };
    bone.parent.add(helper);

    const extended = new Map(); // meshes that share a skeleton keep sharing one
    const edited = new Map(); // own copies, so a mesh outside this model keeps its weights
    for (const mesh of meshes) {
      const old = mesh.skeleton;
      const [up, id] = limb.map((b) => old.bones.indexOf(b));
      if (!extended.has(old)) {
        extended.set(old, new THREE.Skeleton([...old.bones, helper], [...old.boneInverses, old.boneInverses[id].clone()]));
      }
      mesh.bind(extended.get(old), mesh.bindMatrix);
      const shared = mesh.geometry;
      const done = edited.has(shared);
      if (!done) edited.set(shared, shared.clone());
      mesh.geometry = edited.get(shared);
      if (done) continue;
      const { skinIndex, skinWeight } = mesh.geometry.attributes;
      for (let i = 0; i < skinIndex.count; i++) {
        const [a, b] = [slotOf(mesh, i, up), slotOf(mesh, i, id)];
        if (a < 0 || b < 0) continue;
        const [wa, wb] = [skinWeight.getComponent(i, a), skinWeight.getComponent(i, b)];
        const [small, large] = wa < wb ? [a, b] : [b, a];
        skinIndex.setComponent(i, small, old.bones.length);
        skinWeight.setComponent(i, small, 2 * Math.min(wa, wb));
        skinWeight.setComponent(i, large, Math.abs(wa - wb));
      }
      skinIndex.needsUpdate = skinWeight.needsUpdate = true;
    }
  }
  const rest = new THREE.Quaternion().fromArray(helper.userData.rest);
  return () => {
    helper.position.copy(bone.position);
    helper.scale.copy(bone.scale);
    helper.quaternion.slerpQuaternions(rest, bone.quaternion, 0.5);
  };
}
