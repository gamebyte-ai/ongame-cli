// Starfire Explosion — Three.js 0.187.0 / WebGL2.
// Single-shot, 2.15 visual seconds; local ground origin, XZ plane, +Y up.
// Add group to your scene, call update(deltaSeconds), reset to replay, dispose at teardown.
// size/speed are the only appearance controls. Fixed palette and seeded replay.
// stop/hit are compatibility no-ops. No terrain modification, collision or external textures.
import * as THREE from 'three';
import { createStarbladeExplosion } from './runtime/starfire.js';
const preset = {"id":"starblade-explosion","color":"#ffd35a","kind":3,"variant":0,"seed":829661,"duration":2.15,"burst":true,"maxParticles":2738,"lifecycle":{"start":0,"end":1.93}};
export const defaultOptions={"size":1,"speed":1};
export default function createVFX(options={}){return createStarbladeExplosion(THREE,preset,{...defaultOptions,...options});}
