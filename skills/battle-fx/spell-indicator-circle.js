// Three.js 0.187.0 / WebGL2 / SRGBColorSpace / NoToneMapping
// A fixed ground warning; this module never triggers damage, collisions or abilities.
// Origin: circle center / sector apex. Local XZ plane, +Y up, sector forward +X.
// size is the radius in local scene units, not a multiplier. angleDeg controls the sector only.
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

const preset = {"id":"spell-indicator-circle","kind":2,"variant":16,"indicatorShape":"circle","color":"#ff303e","seed":829650,"duration":2.15,"burst":true,"maxParticles":0,"lifecycle":{"start":0,"end":0.15},"sizeRange":{"min":0.25,"max":20,"default":3}};
export const defaultOptions = {
  "color": "#ff303e",
  "size": 3,
  "detail": 1,
  "angleDeg": 360,
  "warningDuration": 2,
  "progressMode": "auto",
  "speed": 1,
  "density": 0.5
};
export default function createVFX(options = {}) {
  return createSpellIndicatorEffect(THREE,preset,{...defaultOptions,...options});
}
