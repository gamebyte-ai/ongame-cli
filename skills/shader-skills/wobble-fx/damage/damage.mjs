// An enemy that shows a hole where it is hit, flinches, and loses a limb after enough hits.
// Works on any rigged character (and, for holes only, on any plain mesh). No change to the model.
//
//   const damage = createDamage(model, {scene, limbs: {armL: 'LeftArm', head: 'Head'}, flinch: 'Spine'});
//   const hit = damage.hit(raycaster.ray);   // null, or {part, bone, point, normal, distance, lost}
//   each frame, after mixer.update(dt): damage.step(dt);
//   damage.sever('armL', push);              // take a limb off without a shot
//   damage.heal();                           // whole again: a restart, or an enemy from the pool
//   damage.dispose();                        // gives the model its own geometry and materials back
//
// Adapted from the "Zombie orange" lab of wobble-fx by dxu (MIT).
import * as T from 'three';
import {dress, shadows, MOST} from './skin.mjs';
import {partsOf, restMatrix, strike} from './parts.mjs';
import {Loose} from './loose.mjs';
import {Spring3} from './springs.mjs';

export const defaults = {
  limbs: {}, // your name for it: the bone it starts at. At most 8. A limb may sit inside another (hand in arm)
  health: 3, // hits a limb takes before it comes off; a number, or {armL: 2, head: 5}. Infinity: never
  radius: 0.07, // of one hole, in world units. Keep it under half the thickness of what you hit
  fill: '#ff9a3c', // what it is made of inside
  rim: '#fff0d2', // the thin layer right under the skin
  glow: 0.55, // how much of a cut end shows its own colour instead of the light, 0 to 1
  flinch: null, // the bone that gives way to a hit, usually the lower spine
  force: 1, // how far it gives way
  scene: null, // where loose limbs go; the top of the model's own tree when left out
  floor: () => 0, // (x, z) => height of the ground
  linger: 6, // seconds a loose limb lies there before it sinks away
  thin: [], // names of meshes that are single sheets, such as hair or a cape: their backs keep their own look
};

const V = () => new T.Vector3(),
  Q = () => new T.Quaternion(),
  point = V(),
  arm = V(),
  none = V(),
  lean = Q(),
  above = Q(),
  turn = V(),
  mask = () => ({value: new T.Vector4(0, 0, 0, 0)}); // a bare Vector4 ends in 1

export function createDamage(model, options = {}) {
  const set = {...defaults, ...options},
    names = Object.keys(set.limbs),
    meshes = [],
    loose = [],
    gone = new Set();
  if (names.length > 8) throw new Error('createDamage: at most 8 limbs');
  const bones = names.map(name => {
    const bone = model.getObjectByName(set.limbs[name]);
    if (!bone) throw new Error(`createDamage: no bone "${set.limbs[name]}" for ${name}`);
    return bone;
  });
  const flinch = set.flinch && model.getObjectByName(set.flinch);
  if (set.flinch && !flinch) throw new Error(`createDamage: no bone "${set.flinch}" to flinch`);
  const sway = new Spring3(2.2, 0.32),
    own = Q(), // the flinching bone as the animation left it
    wrote = Q();
  let swaying = false,
    health;

  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const uniforms = {
      holes: {value: Array.from({length: MOST}, () => new T.Vector4())},
      holeCount: {value: 0},
      goneA: mask(),
      goneB: mask(),
      onlyA: mask(),
      onlyB: mask(),
      loose: {value: 0},
      cut: {value: 0},
      fill: {value: new T.Color(set.fill)},
      rim: {value: new T.Color(set.rim)},
      glow: {value: set.glow},
    };
    const before = {geometry: mesh.geometry, material: mesh.material, customDepthMaterial: mesh.customDepthMaterial, customDistanceMaterial: mesh.customDistanceMaterial},
      thin = set.thin.includes(mesh.name),
      {shape, parts} = partsOf(mesh, bones);
    meshes.push({mesh, uniforms, before, thin, parts, next: 0, hidden: false});
    mesh.geometry = shape;
    mesh.material = dress(before.material, uniforms, thin);
    if (mesh.isSkinnedMesh && names.length) Object.assign(mesh, shadows(uniforms));
  });

  // The limb a bone belongs to: the nearest one on the way up to the body.
  function partOf(bone) {
    for (let b = bone; b && b !== model; b = b.parent) {
      const i = bones.indexOf(b);
      if (i >= 0) return names[i];
    }
    return null;
  }
  const isGone = bone => {
    for (let b = bone; b && b !== model; b = b.parent) if (gone.has(bones.indexOf(b))) return true;
    return false;
  };

  // The model may have moved since the last frame. Only updateMatrixWorld also refreshes what skinned meshes need.
  function place() {
    model.updateWorldMatrix(true, false);
    model.updateMatrixWorld(true);
  }

  // A hole is kept in the pose the mesh was made in, so it moves along with the skin.
  function hole(at, bone, radius) {
    for (const entry of meshes) {
      const {mesh, uniforms} = entry,
        {value: holes} = uniforms.holes,
        k = bone ? (mesh.skeleton?.bones.indexOf(bone) ?? -1) : -1;
      if (bone ? k < 0 : mesh !== at.mesh) continue;
      const rest = restMatrix(mesh, k, new T.Matrix4()),
        r = radius / rest.getMaxScaleOnAxis(),
        p = mesh === at.mesh ? at.rest : at.point.clone().applyMatrix4(rest.invert()),
        count = uniforms.holeCount.value;
      if (!entry.parts.some(({box}) => box.distanceToPoint(p) < 1.6 * r)) continue; // clothes elsewhere on the same bones
      const near = holes.find((h, i) => i < count && point.set(h.x, h.y, h.z).distanceTo(p) < 0.8 * Math.max(r, h.w));
      if (near) {
        near.w = Math.min(Math.cbrt(near.w ** 3 + r ** 3), Math.max(near.w, 1.6 * r));
        continue;
      }
      holes[entry.next].set(p.x, p.y, p.z, r);
      entry.next = (entry.next + 1) % MOST; // the oldest hole closes when all are used
      uniforms.holeCount.value = Math.min(MOST, count + 1);
    }
  }

  const damage = {
    get gone() {
      return [...gone].map(i => names[i]);
    },
    // `ray` in world space. `power` counts as that many hits.
    hit(ray, {radius = set.radius, power = 1} = {}) {
      place();
      const found = strike(ray, meshes, isGone);
      if (!found) return null;
      const {mesh, bone, normal, distance} = found,
        part = partOf(bone ?? mesh); // a helmet or a sword counts for the limb that carries it
      hole(found, bone, radius);
      if (flinch) {
        // A push off the middle both tips and turns it.
        arm.copy(found.point).sub(point.setFromMatrixPosition(flinch.matrixWorld));
        sway.velocity.addScaledVector(arm.cross(ray.direction).normalize(), 3.2 * set.force * power);
        sway.velocity.clampLength(0, 9 * set.force);
      }
      let lost = null;
      if (part) {
        health[part] -= power;
        if (health[part] <= 0) {
          this.sever(part, ray.direction.clone().multiplyScalar(1.6));
          lost = part;
        }
      }
      return {part, bone, point: found.point, normal, distance, lost};
    },
    sever(name, push = none) {
      const i = names.indexOf(name);
      if (i < 0) throw new Error(`createDamage: no limb "${name}"`);
      if (isGone(bones[i])) return false;
      place();
      let scene = set.scene ?? model;
      while (!set.scene && scene.parent) scene = scene.parent;
      loose.push(new Loose(bones[i], i, meshes, {scene, push, floor: set.floor, linger: set.linger}));
      gone.add(i);
      for (const entry of meshes) {
        const {mesh, uniforms} = entry;
        if (!mesh.isSkinnedMesh) {
          if (mesh.visible && isGone(mesh)) [mesh.visible, entry.hidden] = [false, true];
          continue;
        }
        uniforms[i < 4 ? 'goneA' : 'goneB'].value.setComponent(i % 4, 1);
        uniforms.cut.value = 1;
      }
      return true;
    },
    step(dt) {
      if (!dt) return;
      if (flinch) {
        // Without an animation nobody resets the bone, so take the last lean off first.
        if (swaying && flinch.quaternion.equals(wrote)) flinch.quaternion.copy(own);
        own.copy(flinch.quaternion);
        turn.copy(sway.step(none, dt));
        const angle = turn.length();
        swaying = angle > 1e-4;
        if (swaying) {
          flinch.parent.getWorldQuaternion(above);
          lean.setFromAxisAngle(turn.divideScalar(angle).applyQuaternion(above.invert()), Math.min(angle, 0.7));
          flinch.quaternion.premultiply(lean);
        }
        wrote.copy(flinch.quaternion);
      }
      for (let i = loose.length - 1; i >= 0; i--) if (!loose[i].step(dt)) loose.splice(i, 1)[0].dispose();
    },
    heal() {
      for (const limb of loose.splice(0)) limb.dispose();
      for (const entry of meshes) {
        entry.next = entry.uniforms.holeCount.value = entry.uniforms.cut.value = 0;
        entry.uniforms.goneA.value.set(0, 0, 0, 0);
        entry.uniforms.goneB.value.set(0, 0, 0, 0);
        if (entry.hidden) [entry.mesh.visible, entry.hidden] = [true, false];
      }
      gone.clear();
      health = Object.fromEntries(names.map(name => [name, typeof set.health === 'number' ? set.health : (set.health[name] ?? defaults.health)]));
      if (swaying && flinch.quaternion.equals(wrote)) flinch.quaternion.copy(own);
      swaying = false;
      sway.value.set(0, 0, 0);
      sway.velocity.set(0, 0, 0);
    },
    dispose() {
      this.heal();
      for (const {mesh, before} of meshes) {
        for (const m of [mesh.material].flat()) m.dispose();
        for (const name of ['customDepthMaterial', 'customDistanceMaterial']) if (mesh[name] !== before[name]) mesh[name].dispose();
        Object.assign(mesh, before);
      }
    },
  };
  damage.heal();
  return damage;
}
