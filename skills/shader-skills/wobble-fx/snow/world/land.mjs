// The lie of the land under the snow: a level clearing high on a mountain, open to
// the valley on the sun's side and rising gently into the forest on the others.
export const open = [-.766, -.643];

export const land = `
const vec2 openWay = vec2(${open});
float land(vec2 p) {
  float ahead = dot(p, openWay), across = dot(p, vec2(-openWay.y, openWay.x)), fromMiddle = length(p);
  float height = -7.5 * pow(smoothstep(11., 46., ahead), 1.4);
  height += 2.6 * smoothstep(8., 40., abs(across)) + 2.2 * smoothstep(9., 40., -ahead);
  height += 1.1 * layered(p / 19. + 60., 2) * smoothstep(9., 24., fromMiddle);
  return height;
}`;
