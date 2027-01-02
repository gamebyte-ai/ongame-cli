// Runs battle effects in one Three.js scene. Each effect is made once, kept, and played again, so a hit in the middle
// of a fight compiles no shader and allocates no mesh.
//
//   const fx = createBattleFx(scene);
//   fx.load('boom', () => createStarfire({ size: 0.6 }), 3);      // three may burn at the same time
//   await fx.warm(renderer, camera);                             // on the loading screen
//   fx.play('boom', enemy.position);                             // returns the effect: hit(), stop(), setEndpoints() ...
//   each frame: fx.update(dt, camera); renderer.render(scene, camera);
//   fx.clear() on a restart; fx.dispose() when you leave the scene.
import { Vector3 } from 'three';

export function createBattleFx(scene) {
  const pools = new Map();
  const live = new Set(); // in the order they started
  const eye = new Vector3();

  const rest = fx => {
    live.delete(fx);
    scene.remove(fx.group);
  };

  return {
    load(name, make, copies = 1) {
      if (pools.has(name)) throw new Error(`${name} is already loaded`);
      pools.set(name, Array.from({ length: copies }, make));
    },

    // Compiles the shaders and uploads the textures of everything loaded.
    async warm(renderer, camera) {
      for (const fx of [...pools.values()].flat()) {
        fx.prepare?.(renderer);
        if (!fx.prewarm) {
          await renderer.compileAsync(fx.group, camera, scene); // the effect alone, in the scene's light and fog
          continue;
        }
        scene.add(fx.group);
        await fx.prewarm(renderer, camera, scene);
        if (!live.has(fx)) scene.remove(fx.group);
      }
    },

    // `at` is a Vector3 in the scene; `turn` is the angle around +Y in radians. When every copy is busy, the one that
    // started first plays again.
    play(name, at, turn = 0) {
      const pool = pools.get(name);
      if (!pool) throw new Error(`${name} is not loaded`);
      const fx = pool.find(one => !live.has(one)) ?? [...live].find(one => pool.includes(one));
      live.delete(fx);
      live.add(fx);
      fx.group.position.copy(at);
      fx.group.position.y += fx.lift ?? 0;
      fx.group.rotation.set(0, turn, 0); // an earlier setDirection() may have tilted it
      fx.reset();
      scene.add(fx.group);
      return fx;
    },

    update(dt, camera) {
      for (const fx of live) {
        if (camera) fx.setCameraPosition?.(camera.getWorldPosition(eye));
        fx.update(dt, camera);
        if (fx.finished) rest(fx);
      }
    },

    get busy() { return live.size > 0; },

    clear() { for (const fx of live) rest(fx); },

    dispose() {
      this.clear();
      for (const pool of pools.values()) for (const fx of pool) fx.dispose();
      pools.clear();
    },
  };
}
