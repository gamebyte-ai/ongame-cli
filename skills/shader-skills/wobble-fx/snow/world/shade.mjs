import * as T from 'three';
import {Pass, genTarget} from '../pass.mjs';
import {dither} from '../noise.mjs';
import {layerReads} from '../switches.mjs';

// Depth pictures taken from the sun. Whatever the sun can't see is in the shade. A sharp one
// covers the clearing and a coarse one the forest around it.
const views = [{wide: 26, tall: 15, share: 1}, {wide: 78, tall: 34, share: .5}], DEEP = 90;

export class Shade {
  // The first of the `fields` gets the sharp picture and the second one the coarse one.
  constructor(renderer, world, cells, fields) {
    Object.assign(this, {renderer, world, parts: []}); // parts: things that cast shade. Their `casters` are pairs of a mesh and its plain material
    this.views = views.map(({wide, tall, share}, i) => {
      const across = cells * share, down = Math.round(across * tall / wide), deep = DEEP * wide / 26;
      const target = genTarget(across, down, {
        type: T.UnsignedByteType, format: T.RedFormat, depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(across, down, T.FloatType),
      });
      const camera = new T.OrthographicCamera(-wide, wide, tall, -tall, 0, deep);
      return {field: fields[i], wide, tall, deep, target, camera, matrix: new T.Matrix4(), cell: 2 * wide / across};
    });
    const [near, far] = this.views;
    Object.assign(world.uniforms, {sunDepth: {value: near.target.depthTexture}, sunView: {value: near.matrix}, wideSunDepth: {value: far.target.depthTexture}, wideSunView: {value: far.matrix}});

    // Shade on the snow itself. It sharpens where the thing that casts it is close. Measuring
    // that distance first is Randima Fernando's idea, percentage-closer soft shadows.
    this.onSnow = new Pass(renderer, `
      in vec2 at; out vec4 result;
      ${dither}
      uniform sampler2D sunDepth, untouched; uniform mat4 sunView; uniform vec4 area; uniform float deep, cell; uniform vec2 size;
      ${layerReads}
      const int TAPS = 72;
      void main() {
        vec4 ground = texture(untouched, at);
        vec2 p = (at - .5) * area.z + area.xy;
        vec3 q = (sunView * vec4(p.x, mix(ground.w, ground.x, driftsAt(p)) + .01 + cell * .4, p.y, 1.)).xyz * .5 + .5;
        vec2 metre = .5 / size;
        float turn = 6.283 * dither(gl_FragCoord.xy), slack = .036 / deep + cell * .4 / deep;
        // First find how far away the things in front of the sun are.
        float near = 0., found = 0.;
        for (int i = 0; i < 24; i++) {
          float a = turn + float(i) * 2.39996, r = sqrt((float(i) + .5) / 24.) * .30;
          float depth = texture(sunDepth, q.xy + vec2(cos(a), sin(a)) * r * metre).r;
          if (depth < q.z - slack) { near += depth; found++; }
        }
        if (found < 1.) { result = vec4(1.); return; }
        // The sun is half a degree wide, so far shade blurs. A bit wider still for haze.
        float blur = clamp((q.z - near / found) * deep * .0085, 1.4 * cell, .30 + cell * 2.), open = 0.;
        for (int i = 0; i < TAPS; i++) {
          float a = turn + float(i) * 2.39996, r = sqrt((float(i) + .5) / float(TAPS)) * blur;
          open += step(q.z - slack, texture(sunDepth, q.xy + vec2(cos(a), sin(a)) * r * metre).r);
        }
        result = vec4(open / float(TAPS));
      }`, {
      sunDepth: {value: null}, sunView: {value: null}, deep: {value: 1}, cell: {value: 1}, size: {value: new T.Vector2()}, untouched: {value: null}, area: {value: null}, ...world.switches.uniforms,
    });
  }

  add(part) { this.parts.push(part); }
  // Do something with every part's group while its things wear their plain materials. Whatever the
  // camera can't see shows too, because its shade may still fall into the picture.
  inPlain(act) {
    for (const part of this.parts) {
      const {group, casters} = part, real = casters.map(([mesh]) => mesh.material);
      part.showAll?.();
      casters.forEach(([mesh, plain]) => { mesh.material = plain; });
      act(group);
      casters.forEach(([mesh], k) => { mesh.material = real[k]; });
    }
  }

  // Take the pictures again, or only the first few.
  take(count = this.views.length) {
    const {renderer, world} = this;
    for (const {camera, target, matrix, deep} of this.views.slice(0, count)) {
      camera.position.copy(world.sun.value).multiplyScalar(deep * .62).add(new T.Vector3(0, 3.2, 0));
      camera.lookAt(0, 3.2, 0);
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.autoClear = false;
      this.inPlain(group => renderer.render(group, camera));
      renderer.autoClear = true;
    }
  }
  // Lay the shade in the pictures on the maps of the snow.
  lay(count = this.views.length) {
    const {uniforms} = this.onSnow;
    for (const {field, target, matrix, deep, wide, tall, cell} of this.views.slice(0, count)) {
      uniforms.sunDepth.value = target.depthTexture; uniforms.sunView.value = matrix;
      uniforms.deep.value = deep; uniforms.cell.value = cell; uniforms.size.value.set(wide, tall);
      uniforms.untouched.value = field.untouched.texture;
      uniforms.area.value = field.area.value;
      this.onSnow.draw(field.shade);
    }
  }
}
