import * as T from 'three';
import {Lamps} from './fire/lamps.mjs';
import {Launches} from './fire/launches.mjs';
import {colorsFor} from './fire/program.mjs';
import {shells} from './fire/shells.mjs';
import {Show} from './fire/show.mjs';
import {Smoke} from './fire/smoke.mjs';
import {Picture} from './picture.mjs';
import {qualities} from './quality.mjs';
import {Random} from './random.mjs';
import {genAir} from './world/air.mjs';
import {genBillows} from './world/billows.mjs';

export const shellNames = Object.keys(shells);

// How much of each part there is, from 0 to 1.
export const defaults = {drag: 1, trails: 1, gravity: 1, heat: 1, bloom: 1, randomness: 1, glitter: 1, crackle: 1, tail: 1, light: 1, smoke: 1};

const pads = [-300, -150, 0, 150, 300].map(x => [x, 2, -700]);

// Fireworks for a Three.js game. Make them once and keep them. Places are in metres.
//
//   quality      'full' or 'phone'
//   settings     any of the `defaults` above
//   transparent  draw nothing but the light, for a canvas that lies over a game or a page. The
//                renderer needs `alpha: true`. Smoke is off, because it would darken the page
//   auto         run a show by itself, without anyone calling `launch`
//   pads         where on the ground shells climb from
export function createFireworks(renderer, {quality = 'full', settings = {}, transparent = false, auto = false, pads: from = pads} = {}) {
  const q = qualities[quality], values = {...defaults, ...transparent && {smoke: 0}, ...settings};
  const lamps = new Lamps(), {build, ...noise} = genBillows(renderer), launches = new Launches(), empty = new T.Scene();
  const shared = {
    ...genAir(lamps), ...Object.fromEntries(Object.entries(noise).map(([key, value]) => [key, {value}])), ...Object.fromEntries(Object.keys(defaults).map(key => [key, {value: values[key]}])),
    time: {value: 0}, wind: {value: new T.Vector3(4, 0, -.8)}, tall: {value: 4}, shutter: {value: 1 / 60},
  };
  const smoke = new Smoke(renderer, shared, q.march, q.sheet), show = new Show(shared, q, from), picture = new Picture(renderer, transparent ? 0 : q.samples, transparent);
  let clock = 0, launched = 0;
  build();
  if (!auto) launches.clear(0, Infinity);

  const fx = {
    // The light of the bursts, for shaders of your own. Read it with `lampLight` in fire/lamps.mjs.
    uniforms: lamps.uniforms,
    wind: shared.wind.value,
    set(changes) { for (const key in changes) shared[key].value = values[key] = changes[key]; },
    // Send up one shell. It bursts `climb` seconds from now, or a little later: bursts start at no
    // more than three moments in any second.
    // Returns the seconds until it bursts, so a sound can be timed to it.
    launch({shell = 'chrysanthemum', at = [0, 240, -700], colors, size = 1, climb = 2.4, seed = ++launched * 31, smoky = 1} = {}) {
      const burst = launches.soonest(clock, clock + climb);
      launches.add(clock, [{shell: shells[shell], at, burst, climb, size, seed, smoky, colors: colors ?? colorsFor(shell, new Random(seed))}]);
      return burst - clock;
    },
    // About nine seconds of shells for a big win. `narrow` below 1 keeps them near the middle.
    // It lets shells on their way burst first. Returns the seconds until its first burst.
    finale(narrow = 1) { return launches.finale(clock, narrow) - clock; },
    // Start or stop the show that runs by itself. Shells on their way still burst.
    set auto(on) { if (on) launches.resume(clock); else launches.hush(clock, Infinity); },
    clear() { launches.clear(clock, Infinity); },
    get busy() { return launches.at(clock).some(({burst}) => clock - burst < 8); },
    step(dt) { clock += dt; },
    // The size for the canvas, in real pixels. The browser scales the picture up from there.
    fit(width, height, ratio = 1) {
      const share = Math.min(ratio, Math.sqrt(q.pixels / (width * height)));
      return [Math.round(width * share), Math.round(height * share)];
    },
    // In real pixels, not in CSS pixels.
    resize(width, height) {
      picture.resize(width, height);
      smoke.resize(Math.round(width * q.smoke), Math.round(height * q.smoke));
    },
    // Draw `scene`, the fireworks in front of it and behind what's solid in it, and the glow. This
    // turns light into screen colors by itself, so the renderer's tone mapping plays no part.
    draw(camera, scene = empty, target = null) {
      const {light} = picture, {soft} = light, {autoClear} = renderer;
      camera.updateMatrixWorld();
      shared.time.value = clock;
      shared.tall.value = light.height;
      const {lights, puffs} = show.pose(launches.at(clock), clock);
      lamps.set(lights, values.light);
      smoke.set(puffs);
      renderer.autoClear = true;
      light.draw(scene, camera);
      smoke.draw(camera, soft, false);
      show.simplify(false);
      renderer.autoClear = false;
      renderer.setRenderTarget(soft);
      renderer.render(show, camera);
      renderer.autoClear = true;
      // Like a camera, let in less light when the whole sky is burning.
      const total = lights.reduce((sum, {power}) => sum + power, 0);
      picture.draw({bloom: values.bloom, exposure: 1 / (1 + Math.max(0, total - 200000) / 1300000), target});
      renderer.setRenderTarget(null);
      renderer.autoClear = autoClear;
    },
  };
  return fx;
}

// A camera that stands on the ground and sees the shells above `pads`. On a tall screen it sees
// further up instead of cutting the bursts off at the sides.
export function crowdCamera(aspect) {
  const camera = new T.PerspectiveCamera(54, aspect, 1, 6000);
  camera.position.set(0, 5, -140);
  camera.resize = wide => {
    const wider = Math.min(1.9, 1 / Math.min(1, wide / 1.05));
    camera.aspect = wide;
    camera.fov = 2 * Math.atan(Math.tan(27 * Math.PI / 180) * wider) * 180 / Math.PI;
    // Keep the horizon low without tilting, so towers stay upright.
    camera.setViewOffset(wide, 1, 0, -.31, wide, 1);
  };
  camera.resize(aspect);
  return camera;
}
