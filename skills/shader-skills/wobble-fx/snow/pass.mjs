import * as T from 'three';

// Runs a fragment shader over every pixel of a target. One triangle, larger
// than the screen, covers it all. Making a pass starts building its shader. The browser
// builds many side by side and only waits for one when it's first drawn, so make every pass
// before drawing any.
const triangle = new T.BufferGeometry();
triangle.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const camera = new T.Camera();

export class Pass {
  constructor(renderer, fragmentShader, uniforms = {}, options = {}) {
    Object.assign(this, {renderer, uniforms});
    this.material = new T.ShaderMaterial({
      uniforms, fragmentShader, glslVersion: T.GLSL3, depthTest: false, depthWrite: false, blending: T.NoBlending, ...options,
      vertexShader: 'out vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    });
    this.mesh = new T.Mesh(triangle, this.material);
    this.mesh.frustumCulled = false;
    renderer.compile(this.mesh, camera);
  }
  draw(target = null, layer = 0) {
    this.renderer.setRenderTarget(target, layer);
    this.renderer.render(this.mesh, camera);
  }
}

// A picture that shaders can draw into and read back.
export function genTarget(width, height = width, options = {}) {
  return new T.WebGLRenderTarget(width, height, {
    type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false,
    minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...options,
  });
}
