// How any shader looks up the snow under a place. The sharp map wins where it reaches.
export const reading = `
const vec3 SNOW = vec3(.91, .94, .97); // how much of each color fresh snow sends back
uniform vec4 nearArea, farArea; // middle, size, size of one cell
uniform sampler2D nearDetail, nearHeight, nearLight, nearGlow, farDetail, farHeight, farLight, farGlow;
vec2 nearPlace(vec2 p) { return (p - nearArea.xy) / nearArea.z + .5; }
vec2 farPlace(vec2 p) { return (p - farArea.xy) / farArea.z + .5; }
float sharpness(vec2 p) {
  vec2 edge = abs(p - nearArea.xy) / nearArea.z * 2.;
  return 1. - smoothstep(.88, .97, max(edge.x, edge.y));
}
float snowHeight(vec2 p, float gap) {
  float share = sharpness(p);
  float height = 0.;
  if (share < 1.) height = textureLod(farHeight, farPlace(p), max(0., log2(gap / farArea.w))).r;
  if (share > 0.) height = mix(height, textureLod(nearHeight, nearPlace(p), max(0., log2(gap / nearArea.w))).r, share);
  return height;
}
vec4 blendMaps(sampler2D near, sampler2D far, vec2 p) {
  float share = sharpness(p);
  vec4 n = texture(near, nearPlace(p)), f = texture(far, farPlace(p));
  return mix(f, n, share);
}
// The ball's own shade. It needs no map: find how close the way to the sun passes by its middle.
uniform vec4 ballAt; // middle and radius
uniform vec3 sunWay;
float pastBall(vec3 p, float soft) {
  vec3 to = ballAt.xyz - p;
  float along = dot(to, sunWay);
  if (along < 0.) return 1.;
  float blur = .005 + along * .0085 + soft;
  return smoothstep(ballAt.w - blur, ballAt.w + blur, length(to - sunWay * along));
}
float pastBall(vec3 p) { return pastBall(p, 0.); }
// How much sun reaches a point in the air: none below the height the snow shades.
float pastSnow(vec3 p) {
  float share = sharpness(p.xz), shaded = textureLod(farLight, farPlace(p.xz), 0.).b;
  if (share > 0.) shaded = mix(shaded, textureLod(nearLight, nearPlace(p.xz), 0.).b, share);
  return smoothstep(-.018, .018, p.y - snowHeight(p.xz, .02) + .010 - shaded);
}
// The same for something a few millimetres tall: does its top reach out of the shade?
float pastSnowAt(vec3 p) { return smoothstep(-.001, .004, p.y - snowHeight(p.xz, .004) - textureLod(nearLight, nearPlace(p.xz), 0.).b); }`;
