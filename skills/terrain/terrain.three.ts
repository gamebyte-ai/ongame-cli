/**
 * A living 3D landscape from two forge pictures: the aerial photo colours the ground, the height map lifts it.
 * Water with moving waves, a sun glint and a shore fade, a sky dome with the same sun, and distance haze.
 * Read skills/terrain/SKILL.md first: it says how to make the two pictures and the phone budget.
 *
 * The shaders are written for this file. Their technique (value-noise normals, Schlick fresnel, height haze) is
 * the one the MIT glsl-studies and shader-skills libraries by gokayfem teach.
 */
import * as THREE from 'three';

/**
 * Heights on a `grid` x `grid` square from a height map's pixels (RGBA, row 0 at the top = far side), 0..1.
 * forge returns the map as a palette PNG with about 35 grey levels, so the raw map climbs in steps. `smooth`
 * box-blur passes of `radius` cells round the steps off; 3 passes of radius 2 at grid 256 hid them in the sample.
 */
export function heightGrid(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number,
  grid = 256, radius = 2, smooth = 3): Float32Array {
  let h = new Float32Array(grid * grid);
  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      const x = (i / (grid - 1)) * (width - 1), y = (j / (grid - 1)) * (height - 1);
      const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, width - 1), y1 = Math.min(y0 + 1, height - 1);
      const fx = x - x0, fy = y - y0;
      const lum = (px: number, py: number) => {
        const k = (py * width + px) * 4;
        return 0.2126 * rgba[k] + 0.7152 * rgba[k + 1] + 0.0722 * rgba[k + 2];
      };
      const top = lum(x0, y0) * (1 - fx) + lum(x1, y0) * fx, bottom = lum(x0, y1) * (1 - fx) + lum(x1, y1) * fx;
      h[j * grid + i] = top * (1 - fy) + bottom * fy;
    }
  }
  const tmp = new Float32Array(h.length);
  for (let pass = 0; pass < smooth; pass++) {
    blurAxis(h, tmp, grid, radius, 1, grid);
    blurAxis(tmp, h, grid, radius, grid, 1);
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const span = hi - lo || 1;
  for (let k = 0; k < h.length; k++) h[k] = (h[k] - lo) / span;
  return h;
}

// One box-blur pass along one axis; `step` walks the axis, `line` walks to the next row or column. Edges clamp.
function blurAxis(src: Float32Array, dst: Float32Array, grid: number, r: number, step: number, line: number) {
  for (let a = 0; a < grid; a++) {
    for (let b = 0; b < grid; b++) {
      let sum = 0;
      for (let d = -r; d <= r; d++) sum += src[a * line + Math.min(grid - 1, Math.max(0, b + d)) * step];
      dst[a * line + b * step] = sum / (2 * r + 1);
    }
  }
}

export interface TerrainOptions {
  aerial: THREE.Texture;       // the aerial photo, sRGB
  heights: Float32Array;       // heightGrid() output
  grid: number;                // the grid heightGrid() used
  size?: number;               // world width in metres (default 400)
  heightScale?: number;        // height of a white pixel in metres (default 60)
  waterLevel?: number;         // 0..1 on the height map; 0 = no water (default 0.06)
  sun?: THREE.Vector3;         // direction toward the sun
  skyTop?: THREE.Color; skyHorizon?: THREE.Color; deepWater?: THREE.Color; // three keeps Color in linear
}

const NOISE = /* glsl */`
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
vec3 haze(vec3 col, vec3 world, vec3 horizon, float far) {
  float d = length(world - cameraPosition) / far;
  return mix(col, horizon, clamp(1.0 - exp(-d * d * 1.2), 0.0, 1.0));
}`;

/** The terrain, its water and its sky in one group. Call `update(seconds)` every frame; `dispose()` on leave. */
export function createTerrain(o: TerrainOptions) {
  const size = o.size ?? 400, scale = o.heightScale ?? 60, level = o.waterLevel ?? 0.06, n = o.grid;
  const sun = (o.sun ?? new THREE.Vector3(-0.45, 0.6, -0.65)).clone().normalize();
  const skyTop = o.skyTop ?? new THREE.Color(0x5f8fc9), horizon = o.skyHorizon ?? new THREE.Color(0xd9e2e6);
  const deep = o.deepWater ?? new THREE.Color(0x0d3a4a);
  const far = size * 2.5; // haze is nearly full here; the water's far edge sits past it
  const group = new THREE.Group();

  const ground = new THREE.PlaneGeometry(size, size, n - 1, n - 1);
  ground.rotateX(-Math.PI / 2); // after this the plane's first row lies at -z, the far side, as row 0 of the map
  const pos = ground.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < pos.count; k++) pos.setY(k, o.heights[k] * scale);
  ground.computeVertexNormals();

  const shared = {
    uSun: { value: sun }, uHorizon: { value: horizon }, uFar: { value: far }, uTime: { value: 0 },
    uWaterY: { value: level * scale },
  };
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uAerial: { value: o.aerial }, uDeep: { value: deep }, uSize: { value: size } },
    vertexShader: /* glsl */`
      varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUv;
      void main() {
        vUv = uv; vNormal = normal;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uAerial; uniform vec3 uSun, uHorizon, uDeep; uniform float uFar, uWaterY, uSize;
      varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUv;
      ${NOISE}
      void main() {
        vec3 nrm = normalize(vNormal);
        vec3 albedo = texture2D(uAerial, vUv).rgb;
        albedo = pow(albedo, vec3(2.2));                            // the photo is sRGB; light it in linear
        float grain = fbm(vWorld.xz * 0.35) * 0.5 + fbm(vWorld.xz * 2.1) * 0.5;
        albedo *= 0.82 + 0.36 * grain;                              // detail the photo has no pixels for up close
        float slope = 1.0 - nrm.y;
        albedo = mix(albedo, albedo * vec3(0.78, 0.74, 0.7), smoothstep(0.35, 0.7, slope)); // steep = bare rock
        float diffuse = max(dot(nrm, uSun), 0.0);
        float sky = 0.5 + 0.5 * nrm.y;
        vec3 col = albedo * (diffuse * vec3(1.0, 0.95, 0.86) * 1.5 + sky * vec3(0.45, 0.52, 0.62) * 0.9);
        float under = clamp((uWaterY - vWorld.y) / 4.0, 0.0, 1.0);  // ground under the water darkens with depth
        col = mix(col, uDeep * 0.6, under * 0.85);
        col = haze(col, vWorld, uHorizon, uFar);
        gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
      }`,
  });
  group.add(new THREE.Mesh(ground, terrainMat));

  const disposables: { dispose(): void }[] = [ground, terrainMat];
  if (level > 0) {
    // The heights again as a texture, so the water knows how deep it is and fades at the shore.
    // Half floats: WebGL2 filters them on every phone, full floats only with an extension (a blocky shore without).
    const half = Uint16Array.from(o.heights, (v) => THREE.DataUtils.toHalfFloat(v));
    const heightTex = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
    heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter;
    heightTex.needsUpdate = true;
    const waterGeo = new THREE.PlaneGeometry(far * 2, far * 2, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...shared, uHeights: { value: heightTex }, uScale: { value: scale }, uSize: { value: size },
        uSkyTop: { value: skyTop }, uDeep: { value: deep }, uEdge: { value: far } },
      vertexShader: /* glsl */`
        uniform float uWaterY; varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz; vWorld.y = uWaterY;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uHeights; uniform vec3 uSun, uHorizon, uSkyTop, uDeep;
        uniform float uTime, uFar, uWaterY, uScale, uSize, uEdge;
        varying vec3 vWorld;
        ${NOISE}
        float waves(vec2 p) {
          return fbm(p * 0.09 + vec2(uTime * 0.04, uTime * 0.025)) + 0.5 * fbm(p * 0.31 - vec2(uTime * 0.07, -uTime * 0.05));
        }
        void main() {
          float e = 0.6;
          vec2 p = vWorld.xz;
          float dist = length(cameraPosition - vWorld);
          vec2 slope = vec2(waves(p - vec2(e, 0)) - waves(p + vec2(e, 0)), waves(p - vec2(0, e)) - waves(p + vec2(0, e)));
          slope /= 1.0 + dist / 150.0;                              // calmer far away: no glint sparkle at the horizon
          vec3 nrm = normalize(vec3(slope.x, 2.2 * e, slope.y));
          vec3 view = (cameraPosition - vWorld) / dist;
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(nrm, view), 0.0), 5.0);
          vec3 r = reflect(-view, nrm);
          vec3 sky = mix(uHorizon, uSkyTop, clamp(r.y * 2.0, 0.0, 1.0));
          vec3 col = mix(uDeep, sky, fres);
          col += vec3(1.0, 0.92, 0.8) * pow(max(dot(r, uSun), 0.0), 220.0) * 3.0;   // sun glint
          vec2 uv = p / uSize + 0.5;
          float ground = (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) ? 0.0 : texture2D(uHeights, uv).r * uScale;
          float depth = uWaterY - ground;
          float shore = 1.0 - smoothstep(0.0, 0.9, depth);
          float foam = shore * smoothstep(0.55, 0.85, noise(p * 0.8 + uTime * 0.3));
          col = mix(col, vec3(0.9), foam * 0.5);
          float alpha = smoothstep(0.0, 1.5, depth); // see-through only in the shallows: the sea beyond the map looks the same
          alpha *= 1.0 - smoothstep(0.6, 1.0, length(p) / uEdge); // the plane's edge melts into the sky
          col = haze(col, vWorld, uHorizon, uFar);
          gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), max(alpha, foam * 0.6));
        }`,
    });
    group.add(new THREE.Mesh(waterGeo, waterMat));
    disposables.push(heightTex, waterGeo, waterMat);
  }

  const skyGeo = new THREE.SphereGeometry(far * 1.2, 32, 16); // keep the camera's far plane beyond this
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: shared.uSun, uHorizon: shared.uHorizon, uSkyTop: { value: skyTop } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uHorizon, uSkyTop; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uHorizon, uSkyTop, pow(clamp(d.y, 0.0, 1.0), 0.6));
        float s = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.9, 0.75) * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
      }`,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -1;
  group.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  return {
    group,
    /** Height in metres at world (x, z), for placing things on the ground. */
    heightAt(x: number, z: number) {
      const i = Math.round((x / size + 0.5) * (n - 1)), j = Math.round((z / size + 0.5) * (n - 1));
      return i < 0 || j < 0 || i >= n || j >= n ? 0 : o.heights[j * n + i] * scale;
    },
    update(seconds: number) { shared.uTime.value = seconds; },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
