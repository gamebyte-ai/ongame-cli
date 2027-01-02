// Comic Ink Arcs: warm-black pointed arcs, 8 styles; no fire, debris or external assets.
// duration = 0.03 + inkArcDuration (default 0.78s). XZ arcs, +Y up.
// setOptions preserves elapsed time. Finite values are clamped; style/count rounded.
// Add group, update(deltaSeconds), reset to replay, dispose at teardown.
import * as THREE from 'three';
import { createComicInkArcs, id, styleNames } from './runtime/comicInk.js';
const preset = {"id":"comic-ink-arcs","color":"#241D1A","kind":3,"variant":0,"seed":20261108,"duration":1.53,"burst":true,"maxParticles":32,"lifecycle":{"start":0.03,"end":1.53}};
export const defaultOptions={"size":1,"speed":1,"inkStyle":0,"inkArcCount":9,"inkArcWidth":0.25,"inkArcLength":0.9,"inkRadius":0.7,"inkSpeed":1,"inkIrregularity":0,"inkDryness":0.46,"inkOpacity":0.9,"inkArcDuration":0.75,"inkFadeStart":0.45};
export default function createVFX(options={}){return createComicInkArcs(THREE,{...defaultOptions,...options});}
