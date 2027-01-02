// Add fx.group at ground level (+Y up) and call fx.update(deltaSeconds).
// One 2.65-second cast at speed 1. Impact at 0.31s. seek(seconds) samples visual time; reset() replays.
// Uses procedural textures. No camera motion, external assets or gameplay collision.
import { COLORFUL_BIG_EXPLOSION, ColorfulBigExplosionVFX, createColorfulBigExplosionEffect, normalizeColorfulBigExplosionOptions } from './runtime/colorfulBigExplosion.js';
export const defaultOptions={"size":1,"speed":1};
export default function createVFX(options={}){return createColorfulBigExplosionEffect({"id":"colorful-big-explosion","lifecycle":{"start":0.3127,"end":0.954}},{...defaultOptions,...options});}
