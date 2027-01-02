// Place fx.group at the ground impact center (local y=0, +Y up).
// Call update(deltaSeconds); reset() replays and seek(seconds) samples the authored timeline.
// During loading, await fx.prewarm(renderer, camera, scene) using the playback WebGL renderer on its default target.
// Ground impact: 1.52 visual seconds. Total: 4.85 visual seconds. Render normally.
// No external assets, gameplay damage, collision, camera or extra render pass.
import { DARK_LIGHTNING, createDarkLightningEffect, normalizeDarkLightningOptions } from './runtime/darkLightning.js';
const preset = {"seed":0};
export const defaultOptions={"size":1,"speed":1};
export default function createVFX(options={}){return createDarkLightningEffect(preset,{...defaultOptions,...options});}
