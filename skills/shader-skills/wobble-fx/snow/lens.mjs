// What everything drawn after the ground needs to know about the lens and about the picture so
// far: how far away each pixel is, and how large a point out of focus gets.
export const depthReads = `
uniform sampler2D sceneDepth; uniform vec2 clip; // clip is the nearest and the farthest the camera sees
float farOf(float depth) { float d = depth * 2. - 1.; return 2. * clip.x * clip.y / (clip.y + clip.x - d * (clip.y - clip.x)); }
float farAt(vec2 at) { return farOf(textureLod(sceneDepth, at, 0.).r); }`;

export const lens = `
${depthReads}
uniform float pixels, focus, blur;
uniform vec2 screen;
// Whether a point lies outside the picture, and whether something stands in front of it.
bool outside(vec4 seen) { return seen.w <= 0. || any(greaterThan(abs(seen.xy), vec2(1.12 * seen.w))); }
bool hidden(vec4 seen, float slack) { return outside(seen) || seen.w > farAt(clamp(seen.xy / seen.w * .5 + .5, 0., 1.)) + slack; }
// How wide a point gets, in pixels.
float discOf(float far) { return min(90., abs(1. / focus - 1. / far) * blur * pixels); }`;

// Lets a particle give up early. Whether something lies outside the picture when its place is
// known only to within some metres.
export const early = `
bool outside(vec3 p, float room) {
  vec4 seen = projectionMatrix * viewMatrix * vec4(p, 1.);
  float slack = room * (max(projectionMatrix[0][0], projectionMatrix[1][1]) + 1.6);
  return seen.w < -room || any(greaterThan(abs(seen.xy), vec2(1.12 * seen.w + slack)));
}`;
