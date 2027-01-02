// Interactive Ground Fog — Three.js r187, WebGL2.
// scene.add(fx.group); fx.setTerrain((x,z)=>0); fx.prepare(renderer);
// Each frame: fx.update(dt); fx.render(renderer,scene,camera) REPLACES renderer.render.
// One render call covers every fog field in this scene. No automatic input or animation loop.
// blast(position,direction), stir(position,velocity), setObstacle(position,velocity): WORLD coordinates.
// One moving influence, approximate flow; not physical obstacle collision.
// setTerrain(heightAt): local XZ, +Y up, sampled 256x256 over [-48,48]; resets simulation.
// Flat by default. Terrain and models remain host-owned. Upright uniform scale and yaw supported.
// reset preserves terrain, transform and settings; stop fades in one second; dispose at teardown.
// No support for caves, stacked floors, camera inside fog or arbitrary postprocessing composition.
import { createInteractiveGroundFog, groundFogDefaults } from './runtime/groundFog.js';
export const defaultOptions={"density":1,"strength":1,"swirl":1,"recovery":1};
export default function createVFX(options={}){return createInteractiveGroundFog({...defaultOptions,...options});}
