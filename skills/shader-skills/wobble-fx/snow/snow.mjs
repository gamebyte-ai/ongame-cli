import * as T from 'three';
import {Picture} from './picture.mjs';
import {qualities} from './quality.mjs';
import {sightOf} from './sight.mjs';
import {Switches} from './switches.mjs';
import {genClods, genCrystals} from './snow/crystals.mjs';
import {wind} from './snow/drifts.mjs';
import {Field} from './snow/field.mjs';
import {Flakes} from './snow/flakes.mjs';
import {Ground} from './snow/ground.mjs';
import {Sparkle} from './snow/sparkle.mjs';
import {Stars} from './snow/stars.mjs';
import {Stream} from './snow/stream.mjs';
import {Tracks} from './snow/tracks.mjs';
import {land as clearing} from './world/land.mjs';
import {daylight, lights} from './world/lights.mjs';
import {Shade} from './world/shade.mjs';
import {Sky, genSky} from './world/sky.mjs';

export {daylight, lights};

// A snowy place for a Three.js game: ground that keeps tracks, falling and blowing snow, and a sky.
// Make it once and keep it. Places are in metres, and tracks last within 7 metres of the middle.
//
//   quality   'full' or 'phone'
//   light     a name from `lights`, one of them with changes, or `daylight(turn, lift)`
//   layers    parts to switch off, such as {halo: false}. The list is in layers.mjs
//   trunks    [x, z, radius] of things that stand in the snow, so the drifts bend around them
//   land      GLSL with `float land(vec2 p)`, the ground under the snow. See world/land.mjs
export function createSnow(renderer, {quality = 'full', light = 'Golden hour', layers = {}, trunks = [], land = clearing} = {}) {
  const q = qualities[quality], scene = new T.Scene(), air = new T.Scene(), switches = new Switches();
  switches.set(layers);
  const clods = genClods(renderer), crystals = genCrystals(renderer);
  // What every part shares.
  const world = {
    switches, land, clock: {value: 0}, gust: {value: 0}, carried: {value: new T.Vector3()}, snowfall: {value: 0}, hurry: {value: 1}, fallen: {value: 0},
    sun: {value: new T.Vector3()}, sunColor: {value: new T.Color()},
    // A shader can't have an empty list, so without any there's one far out of sight.
    trunks: {trunks: {value: (trunks.length ? trunks : [[1e4, 1e4, .1]]).map(trunk => new T.Vector3(...trunk))}},
    clods: {value: clods.heights}, uniforms: {},
  };
  Object.assign(world.uniforms, switches.uniforms, {
    clods: world.clods, clodSlopes: {value: clods.slopes}, crystals: {value: crystals.texture}, sun: world.sun, sunWay: world.sun, sunColor: world.sunColor, ballAt: {value: new T.Vector4(0, -99, 0, .1)},
    haze: {value: .004}, clock: world.clock, gust: world.gust, carried: world.carried, pixels: {value: 1000}, focus: {value: 4}, blur: {value: 0}, shutter: {value: 0}, edge: {value: 7},
  });
  const picture = new Picture(renderer, world.sunColor, q), sky = new Sky(renderer, world);
  Object.assign(world.uniforms, picture.seen);
  const near = new Field(renderer, world, {size: 14, cells: q.cells, lightCells: q.light, fine: 1});
  const far = new Field(renderer, world, {size: 110, cells: q.wide, lightCells: q.wide, fine: 0});
  Object.assign(world.uniforms, near.uniforms('near'), far.uniforms('far'));
  const tracks = new Tracks(renderer, near, world), shade = new Shade(renderer, world, q.shade, [near, far]);
  clods.build();
  crystals.build();
  const heights = readHeights(near, far, switches);
  const ground = new Ground(world, {across: q.across, cell: 3.07 / q.across, levels: 8}), sparkle = new Sparkle(world, heights, {across: q.sparkle, levels: 8});
  const stars = new Stars(world, heights, q.stars), flakes = new Flakes(world, q.flakes), stream = new Stream(world, {grains: q.blown, veils: q.veils});
  const sunlight = new T.DirectionalLight(), skylight = new T.HemisphereLight(), plain = new T.MeshBasicMaterial();
  scene.add(genSky(world.uniforms), ground.group, stars.group, sunlight, skylight);
  // Glints and flakes are drawn last, straight onto the finished picture of the ground.
  air.add(stream.group, sparkle.points, flakes.mesh);
  for (const things of [scene, air]) renderer.compile(things, new T.Camera());
  let tall = 4, flurry = 0, steps = 0;

  // Work out the shape of the snow again, or the light on it.
  const shapeSnow = () => { near.reshape(tracks.now.texture); far.reshape(); };
  const lightSnow = () => { shade.lay(); near.relight(); far.relight(); };

  const fx = {
    scene, // for lights and whatever else needs no shade on the snow
    heights, // heights(x, z): how high the untouched snow is
    sun: world.sun.value,
    // How far the lens is focused, how much it blurs, and how much light and time it takes in.
    lens: {focus: 4, blur: .012, exposure: 1, shutter: 1 / 90},
    wind: 0, // metres per second
    hurry: 1, // how much faster than life fresh snow covers the tracks

    // Add things that stand still and throw shade on the snow. `sunlight` follows the sun, so ordinary
    // Three.js materials fit in.
    add(...objects) {
      for (const group of objects) {
        const casters = [];
        group.traverse(one => { if (one.isMesh) casters.push([one, plain]); });
        scene.add(group);
        shade.add({group, casters});
      }
      shade.take();
      lightSnow();
    },
    // One round thing may move and still shade the snow, such as the player: its middle and radius.
    body({x, y, z}, radius) { world.uniforms.ballAt.value.set(x, y, z, radius); },
    // Press a ball's path into the snow, from one middle to the next.
    press(from, to, radius) { tracks.press(from, to, radius); },
    // A finger drawn through the snow, from one place to another, `wide` metres to each side.
    stroke(from, to, wide = .06) {
      const down = p => new T.Vector3(p.x, heights(p.x, p.z) - wide * .25, p.z), count = Math.ceil(from.distanceTo(to) / (wide * .7));
      let last = down(from);
      for (let i = 1; i <= count; i++) { const next = down(from.clone().lerp(to, i / count)); tracks.press(last, next, wide); last = next; }
    },
    // Set a boot down, the other foot each time. It points where the walker is heading.
    footprint(spot, heading) {
      const left = steps++ % 2 === 1, turn = Math.atan2(heading.x, heading.z) + (left ? .12 : -.12);
      tracks.stepOn(spot, heights(spot.x, spot.z) - .125, turn, left);
    },
    // A flurry that covers everything up again.
    freshen() { flurry = 3.6; },
    // Untouched snow at once.
    clear() { flurry = 0; tracks.clear(); world.fallen.value = 0; shapeSnow(); lightSnow(); },
    // Switch layers. With a spot, the change spreads from there as a ring.
    setLayers(changes, from = null) { switches.set(changes, from); },
    // `wind` and `snowfall` come with the light. Set them afterward to change them.
    setLight(light) {
      const {turn, lift, exposure, haze, wind, snowfall, bright, dim, gray} = typeof light === 'string' ? light = lights[light] : light, a = turn * Math.PI / 180, b = lift * Math.PI / 180;
      world.sun.value.set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b));
      world.uniforms.haze.value = haze;
      world.snowfall.value = snowfall;
      world.gust.value = fx.wind = wind;
      fx.lens.exposure = exposure;
      sky.update(light);
      sunlight.position.copy(world.sun.value).multiplyScalar(50);
      sunlight.color.copy(world.sunColor.value);
      sunlight.intensity = Math.PI;
      skylight.color.setRGB(...bright.map((value, i) => value * [.030, .042, .066][i] * dim)).lerp(new T.Color(...bright).multiplyScalar(.09), gray);
      skylight.groundColor.copy(skylight.color).lerp(world.sunColor.value, .1);
      skylight.intensity = Math.PI;
      shade.take();
      lightSnow();
    },
    get snowfall() { return world.snowfall.value; },
    set snowfall(value) { world.snowfall.value = value; },

    step(dt = 1 / 60) {
      world.clock.value += dt;
      switches.step(dt);
      // Only a few layers change the snow itself. The others change how it's drawn.
      const changed = switches.takeChanged(), any = (...keys) => keys.some(key => changed.includes(key));
      if (any('drifts', 'tracks', 'grain')) shapeSnow();
      if (any('drifts', 'tracks', 'grain', 'scatter')) lightSnow();
      flurry = Math.max(0, flurry - dt);
      const rush = flurry > 0 ? T.MathUtils.smoothstep(flurry, 0, .8) : 0, goal = Math.max(fx.wind, rush * 4.2), {gust, carried, snowfall} = world;
      gust.value += (goal - gust.value) * (1 - Math.exp(-dt * 2.2));
      carried.value.x += wind[0] * gust.value * dt;
      carried.value.z += wind[1] * gust.value * dt;
      const hurry = switches.is('refill') * fx.hurry + rush * 95;
      if (hurry > 0) {
        const amount = dt * hurry * .004 * (.35 + snowfall.value + .12 * gust.value);
        tracks.bury(amount, hurry > 8);
        world.fallen.value += amount * .055; // in metres
      }
      world.hurry.value = Math.min(12, Math.max(1, hurry));
      tracks.step(dt);
    },
    // The size for the canvas, in real pixels. The browser scales the picture up from there.
    fit(width, height, ratio = 1) {
      const share = Math.min(ratio, Math.sqrt(q.pixels / (width * height)));
      return [Math.round(width * share), Math.round(height * share)];
    },
    // In real pixels, not in CSS pixels.
    resize(width, height) { tall = height; picture.resize(width, height); },
    // `target` is what the camera looks at. The detail goes there. This turns light into screen colors
    // by itself, so the renderer's tone mapping plays no part.
    draw(camera, target, into = null) {
      const {x, y, z} = camera.position, {uniforms} = world, {lens} = fx, {autoClear} = renderer;
      renderer.autoClear = true;
      // Only a camera right above the snow needs to see things right in front of it.
      camera.near = T.MathUtils.clamp((y - heights(x, z)) * .2, .02, .3);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      ground.follow(camera, target);
      // Once per picture, however many steps came before it.
      const part = tracks.takeChanged();
      if (part) { near.reshape(tracks.now.texture, part); near.relight(part); }
      const view = sightOf(camera);
      ground.look(view);
      sparkle.look(camera);
      stream.look(camera, target);
      stars.look(camera, target, view);
      flakes.look();
      // How many pixels one metre covers from one metre away.
      uniforms.pixels.value = tall / 2 / Math.tan(camera.fov * Math.PI / 360);
      uniforms.focus.value = lens.focus;
      uniforms.blur.value = lens.blur;
      uniforms.shutter.value = lens.shutter;
      uniforms.edge.value = tall * .0042;
      picture.draw(scene, air, camera, world.sun.value, lens, into);
      renderer.setRenderTarget(null);
      renderer.autoClear = autoClear;
    },
  };
  shapeSnow();
  fx.setLight(light);
  return fx;
}

// Work out both maps of the untouched snow. Returns how high it is anywhere.
function readHeights(near, far, switches) {
  const read = field => {
    const values = field.build(), cells = Math.sqrt(values.length / 4), {x, y, z: size} = field.area.value;
    return (px, pz) => {
      const u = Math.max(0, Math.min(cells - 1.001, ((px - x) / size + .5) * cells - .5)), v = Math.max(0, Math.min(cells - 1.001, ((pz - y) / size + .5) * cells - .5));
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, drifts = switches.drifts(px, pz), at = (c, r) => { const k = (r * cells + c) * 4; return values[k + 3] + (values[k] - values[k + 3]) * drifts; };
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const sharp = read(near), wide = read(far), half = near.size / 2 - .1;
  return (x, z) => Math.max(Math.abs(x), Math.abs(z)) < half ? sharp(x, z) : wide(x, z);
}
