// Add fx.group at the landing point and call update(deltaSeconds). XZ ground, +Y up.
// During loading, call fx.prewarm(renderer, camera, scene) with the playback WebGL renderer at time zero, outside a render pass, on its default target.
// A 4.8-second one-shot at speed 1. Use reset() to replay or seek(seconds) to sample its authored timeline.
// Uses browser-generated textures. No camera, collision, damage or external assets.
import { METEOR_STRIKE, MeteorStrikeVFX, createMeteorStrikeEffect, normalizeMeteorStrikeOptions } from './runtime/meteorStrike.js';
export const defaultOptions={"size":0.35,"speed":1};
export default function createVFX(options={}){return createMeteorStrikeEffect({"id":"meteor-strike","lifecycle":{"start":0.2,"end":2}},{...defaultOptions,...options});}
