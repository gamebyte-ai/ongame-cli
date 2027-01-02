// Position fx.group at the ground target (+Y up). Call fx.update(deltaSeconds) before rendering.
// During loading, optionally await fx.prewarm(renderer,camera,scene) once. Reuse the same cast with fx.reset().
// Pass onImpact({time, radius, position}) to resolve game damage on contact.
// At constant speed, fx.impactTime = impactTime / speed in game seconds. fx.hitRadius = radius * size.
// spikeSize scales each spike. blastRadius sets the visual spread of the rings and both blasts. Neither changes fx.hitRadius.
// holdTime controls the delay until the final blast, which causes no extra hit.
// fx.seek(seconds) and fx.setTime(seconds) use animation seconds without firing hits.
// Call fx.reset() to replay, fx.setOptions(patch) to adjust settings and fx.dispose() to free resources.
import { createIceSwordSummonEffect } from './runtime/iceSwordSummon.js';
export const defaultOptions={"size":1,"speed":1,"impactTime":1,"radius":3,"spikeSize":2,"blastRadius":4.8,"holdTime":5,"tilt":15,"glow":1,"density":1,"iceColor":"#52ceff","coreColor":"#e1fcff","deepColor":"#164382","seed":170127};
export default function createVFX(options={}){return createIceSwordSummonEffect({"id":"ice-sword-summon","seed":170127,"lifecycle":{"start":1,"end":2}},{...defaultOptions,...options});}
