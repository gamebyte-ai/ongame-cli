// Three.js 0.187.0 / WebGL2 / SRGBColorSpace / NoToneMapping
// A fixed ground warning; this module never triggers damage, collisions or abilities.
// Origin: rectangle center; XZ plane, +Y up. length along X and width along Z are full dimensions (0.25–20).
// fillMode: forward fills -X to +X; center-out spans the full length and fills from Z=0 toward both Z edges.
// Live length/width/fillMode edits retain progress and center; size/angleDeg/speed/density are inert.
// Use an unscaled parent and position/orient group for a flat or tilted plane. No terrain fitting.
// A 0.01-unit local-normal offset avoids coplanar overlap; parent scale changes the world footprint.
// Auto mode: warningDuration is elapsed update time in seconds; speed is fixed at 1.
// Manual mode: setProgress(0–1) owns fill progress; update(dt) still animates flow and the ending.
// Completion flashes the edge for 0.06s then fades for 0.09s. stop() cancels with a 0.12s fade.
// Progress updates cannot restart an ending/finished cast. reset() preserves transform and settings.
// Changing warningDuration or progressMode restarts; size, angle, color and detail update live.
// finished means fully invisible, not the attack trigger. Keep gameplay timing in the host game.
// Call update(deltaSeconds) from the existing loop until finished, then dispose(); disposal is idempotent.
// detail controls flow only; density is an unused compatibility value. No particles, textures, postprocessing or demo loop.

import * as THREE from 'three';
import { createSpellIndicatorEffect, normalizeSpellIndicatorOptions } from './runtime/indicator.js';

const preset = {"id":"spell-indicator-rectangle","kind":2,"variant":19,"indicatorShape":"rectangle","color":"#ff303e","seed":829660,"duration":2.15,"burst":true,"maxParticles":0,"lifecycle":{"start":0,"end":0.15}};
export const defaultOptions = {
  "color": "#ff303e",
  "length": 6,
  "width": 3,
  "fillMode": "forward",
  "detail": 1,
  "warningDuration": 2,
  "progressMode": "auto"
};
export default function createVFX(options = {}) {
  return createSpellIndicatorEffect(THREE,preset,{...defaultOptions,...options});
}
