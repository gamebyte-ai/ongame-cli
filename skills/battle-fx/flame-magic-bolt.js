// Add fx.group, call update(deltaSeconds), and reset() for another cast.
// Local path: (0,1.45,4.3) to (0,1.45,-4.3); XZ ground, +Y up. Impact at 1.836 visual seconds.
// Optional: call setCameraPosition(worldPosition) before rendering for camera-facing ribbons and smoke.
// No external assets or built-in collision. Named classes use group-local endpoints.
// For gameplay, call launch() and step(), or pool.fireForward() and pool.update(); spawn() plays the authored timeline.
// The pool returns null when full; dispose the pool, not its individual casts.
import { FLAME_MAGIC_BOLT, HyperdimensionalSoulFireballPool, HyperdimensionalSoulFireballVFX, createFlameMagicBoltEffect, normalizeFlameMagicBoltOptions } from './runtime/flameMagicBolt.js';
export {HyperdimensionalSoulFireballVFX,HyperdimensionalSoulFireballPool};
export const defaultOptions={"size":1,"speed":1};
export default function createVFX(options={}){return createFlameMagicBoltEffect({"id":"flame-magic-bolt","seed":20261121,"lifecycle":{"start":0.476,"end":0.68}},{...defaultOptions,...options});}
