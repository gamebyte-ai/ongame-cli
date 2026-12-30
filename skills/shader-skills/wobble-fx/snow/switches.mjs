import * as T from 'three';
import {layers} from './layers.mjs';

// Switches the layers. A change starts at one spot, usually the ball, and spreads over the
// land as a ring, so for a moment both versions stand side by side.
const START = .28, FASTER = 8.2, END = 16000; // metres, times e per second, metres

export class Switches {
  constructor() {
    // For each layer: how much of it there was before the last change, and how much after.
    this.layers = Object.fromEntries(layers.map(({key}) => [key, {value: new T.Vector2(1, 1)}]));
    this.sweep = {value: new T.Vector3(0, 0, END)}; // its middle, and how far it has come
    this.edge = {value: 1}; // whether its bright edge shows. The halo is only in the sky, so it needs none
    this.turning = []; // the layers that are changing
    this.settled = []; // the layers whose change has just reached everywhere
    this.uniforms = {sweep: this.sweep, sweepEdge: this.edge, ...Object.fromEntries(layers.map(({key}) => [`${key}Layer`, this.layers[key]]))};
  }
  is(key) { return this.layers[key].value.y > .5; }

  // Turn some layers on or off, starting at a spot. Without one it happens at once.
  set(changes, from = null) {
    const turned = Object.entries(changes).filter(([key, on]) => on !== this.is(key));
    if (from && !turned.length) return;
    this.settle();
    for (const [key, on] of turned) this.layers[key].value.y = on ? 1 : 0;
    this.turning = turned.map(([key]) => key);
    this.edge.value = this.turning.some(key => key !== 'halo') ? 1 : 0;
    if (from) this.sweep.value.set(from.x, from.z, START); else this.settle();
  }
  settle() {
    for (const {value} of Object.values(this.layers)) value.x = value.y;
    this.sweep.value.z = END;
    this.settled.push(...this.turning);
    this.turning = [];
  }
  // The layers that look different close by since the last time someone asked: while their ring
  // crosses the snow, and once when it's over. Trees take longer, because their snow piles up.
  takeChanged() {
    const changed = this.sweep.value.z < (this.turning.includes('cover') ? END : 160) ? [...this.settled, ...this.turning] : this.settled;
    this.settled = [];
    return changed;
  }
  // The ring speeds up as it goes, because far away it has much more ground to cover.
  step(dt) {
    const {value} = this.sweep;
    if (value.z >= END) return;
    value.z *= Math.exp(FASTER * dt);
    if (value.z >= END) this.settle();
  }
  // How far the drifts have risen at a place, for the parts that run in JavaScript. This is
  // `driftsAt` below.
  drifts(x, z) {
    const {x: was, y: is} = this.layers.drifts.value, {x: sx, y: sz, z: far} = this.sweep.value;
    if (was === is) return is;
    const t = Math.min(1, Math.max(0, (Math.hypot(x - sx, z - sz) - far) / (far * -.55 - .02)));
    return was + (is - was) * t * t * (3 - 2 * t);
  }
}

export const layerReads = `
uniform vec3 sweep;
uniform vec2 ${layers.map(({key}) => `${key}Layer`).join(', ')};
// How far the ring still has to go to reach a place. Below zero it has passed. Its edge wavers.
float ringAway(vec2 p) {
  vec2 d = p - sweep.xy;
  float turn = atan(d.y, d.x), far = length(d);
  return far * (1. + .045 * sin(turn * 3. + sweep.z * .4) + .030 * sin(turn * 7. - sweep.z * .3)) - sweep.z;
}
// How far along the ring is on its way from one distance to another, evenly in time.
float underway(float from, float to) { return smoothstep(0., 1., log(sweep.z / from) / log(to / from)); }
// Far away the ring is so fast that it would switch a whole mountain in one picture. There a layer
// fades in instead.
float on(vec2 layer, vec2 p) {
  if (layer.x == layer.y) return layer.y;
  float passed = smoothstep(0., -.05 * sweep.z - .01, ringAway(p));
  return mix(layer.x, layer.y, mix(passed, underway(60., 9000.), smoothstep(60., 200., length(p - sweep.xy))));
}
// The ground itself rises more gently behind the ring.
float driftsAt(vec2 p) { return driftsLayer.x == driftsLayer.y ? driftsLayer.y : mix(driftsLayer.x, driftsLayer.y, smoothstep(0., -.55 * sweep.z - .02, length(p - sweep.xy) - sweep.z)); }
// The layers that change how things look, at the place that's being drawn.
float skylight = 1., grain = 1., cover = 1., scatter = 1.;
void layersAt(vec2 p) {
  skylight = on(skylightLayer, p); grain = on(grainLayer, p);
  cover = on(coverLayer, p); scatter = on(scatterLayer, p);
}`;
