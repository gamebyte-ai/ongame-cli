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

// A picture of the whole scene, with its depth. Solid things are drawn into `solid`, which can look at several spots of each pixel, for
// smooth edges. Then everything that has soft edges of its own goes into `soft`, which is the same picture with one spot per pixel.
// Working out the picture from all the spots takes long, and this way it only happens once.
export class View {
  constructor(renderer, samples = 0) {
    this.renderer = renderer;
    this.solid = genTarget(4, 4, {samples, depthBuffer: true, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType)});
    this.soft = this.solid;
    if (!samples) return;
    this.soft = genTarget(4, 4, {depthBuffer: true, depthTexture: this.solid.depthTexture});
    this.soft.texture = this.solid.texture;
  }
  // Draws the solid things. All that's needed later is the finished picture. Saying so keeps the graphics chip from writing every
  // single spot to memory, which is a lot of data on phones.
  draw(scene, camera) {
    const {renderer, solid} = this, gl = renderer.getContext();
    renderer.setRenderTarget(solid);
    renderer.render(scene, camera);
    if (!solid.samples) return;
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, renderer.properties.get(solid).__webglMultisampledFramebuffer);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  get texture() { return this.solid.texture; }
  get depthTexture() { return this.solid.depthTexture; }
  get width() { return this.solid.width; }
  get height() { return this.solid.height; }
  setSize(width, height) {
    const both = new Set([this.solid, this.soft]);
    for (const target of both) target.setSize(width, height);
    // Setting them up empties the picture that they share, so do that before anything is drawn.
    for (const target of both) this.renderer.initRenderTarget(target);
  }
}

// A picture that shaders can draw into and read back.
export function genTarget(width, height = width, options = {}) {
  return new T.WebGLRenderTarget(width, height, {
    type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false,
    minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...options,
  });
}
