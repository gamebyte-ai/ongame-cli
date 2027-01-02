// Three.js 0.187.0 / WebGL2. Retains 14 layer types, original palette and three-scale glow.
// Add fx.group to your scene, call fx.update(deltaSeconds), then fx.render(renderer, scene, camera).
// IMPORTANT: render() replaces renderer.render(); it renders all support VFX in that scene together.
// update alone does NOT provide the accepted glow. No extra animation loop or camera is installed.
// Supports size/speed, stop (fade), reset (preserves placement), dispose, setLayer(-1 or 0..13).
// Lightning only: setEndpoints(Vector3,Vector3) in group-parent coordinates; coincident endpoints stop it.
// Valid endpoints after stopping require reset(). size after setEndpoints changes the whole root scale;
// reapply endpoints after size changes. Ground motifs follow the beam, not terrain.
// +Y up. Healing/shield origin: ground center. Default lightning endpoints: (+/-1.7,1.88,0).
// render uses SRGBColorSpace / NoToneMapping and restores the renderer settings afterward.
// Shared half-float glow: full-resolution scenes, half/quarter/eighth-size halos; display scene alone uses 4x MSAA. Dispose at teardown.
// Built-in lossless stamp data; no external textures, demonstration characters, UI or gameplay logic.
import { createSupportVfxEffect } from './runtime/support.js';
const preset = {"id":"verdant-restoration","supportVfxKind":"heal","kind":2,"variant":0,"color":"#83ffbe","seed":829653,"duration":5,"burst":false,"maxParticles":43,"lifecycle":{"start":0.7,"end":0.85}};
export const defaultOptions={"size":1,"speed":1};
export default function createVFX(options={}){return createSupportVfxEffect(preset,{...defaultOptions,...options});}
