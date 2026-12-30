import {noise} from '../noise.mjs';

// Which way the wind blows across the clearing, seen from above.
export const wind = [.93, .37];

// The untouched snow, before anything has walked on it.
export const drifts = `${noise}
const vec2 wind = vec2(${wind});
uniform vec3 trunks[TRUNKS]; // x, z and how wide the snow bends around each tree

// Turn a place so its first number runs with the wind and its second across it.
vec2 windward(vec2 p) { return vec2(dot(p, wind), dot(p, vec2(-wind.y, wind.x))); }

// Slide each hill's top downwind by its own height. The side facing the wind
// becomes a long ramp and the sheltered side gets steep.
float leaning(vec2 p, float size, float lean, float seed) {
  vec2 q = windward(p) / size * vec2(.72, 1.) + seed;
  float height = layered(q, 2);
  return layered(q - vec2(lean * height, 0.), 2);
}

// Wind wears hard snow down in sheets. Each sheet is a long shallow scoop that ends in a
// rounded step, and curves around the high spots. Only some places are worn this way.
float ledges(vec2 p, float height) {
  vec2 q = windward(p);
  vec2 bend = vec2(layered(q * .6 + 9., 2), layered(q * .6 + 31., 2));
  float level = height * 5. + 2.0 * layered(q * vec2(.26, .95) + .9 * bend, 2) + .30 * wave(q * vec2(.9, 2.6) + 5.);
  float f = fract(level), sheet = floor(level), here = smoothstep(-.1, .5, wave(q * vec2(.4, .7) + sheet * 3.3));
  // Down slowly, then up again within the last third.
  float down = smoothstep(0., .68, f), up = smoothstep(.62, 1., f);
  return (up - down) * here;
}

float squared(float x) { return x * x; }

// Lumps that dropped off the branches leave pits under a tree, each with a small rim.
float pits(vec2 p) {
  p *= 3.2;
  ivec2 cell = ivec2(floor(p));
  float sum = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    uint seed = cellSeed(cell + ivec2(x, y) + 311);
    vec2 middle = vec2(cell + ivec2(x, y)) + vec2(random(seed), random(seed));
    float wide = .08 + .34 * pow(random(seed), 2.5), away = length(p - middle) / wide;
    if (random(seed) < .5) sum += wide / 3.2 * (.30 * exp(-squared((away - 1.3) / .35)) - .85 * exp(-away * away));
  }
  return sum;
}

float bank(vec2 p, vec2 middle, vec2 size, float turn, float tall) {
  p -= middle;
  p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
  float along = p.x / size.x, crest = .30 * sin(p.x * .9 + middle.x) + .16 * wave(p.xx * vec2(.9, .0) + middle);
  float over = p.y - crest;
  float side = over < 0. ? exp(-over * over / (size.y * size.y)) : 1. - smoothstep(0., 1., over / (tall * 1.75));
  return tall * side * exp(-along * along * 1.4) * (.86 + .24 * wave(p.xx * vec2(.7, .1) + 3.));
}
// A few big drifts, placed by hand. Each rises slowly on the sun's side and ends in a
// steep face, so its shaded side fills the view and its crest catches the light.
float banks(vec2 p) {
  float height = bank(p, vec2(.5, -2.7), vec2(3.4, 1.5), .10, .74) + bank(p, vec2(-5.2, 1.6), vec2(1.9, 1.1), -.42, .20);
  height += bank(p, vec2(2.7, 1.1), vec2(1.7, .9), .5, .26) + bank(p, vec2(-1.2, -6.2), vec2(5.2, 2.2), -.12, .62) + bank(p, vec2(1.2, 4.6), vec2(3.5, 1.2), -.2, .35);
  return height;
}

// Height of the snow at a place, in metres.
float driftHeight(vec2 p, float fine, float hill) {
  // Fresh powder lies smooth in the middle of the clearing. Around it the wind has been at work.
  float carved = smoothstep(.0, .6, layered(p * .19 + 40., 2) + .9 * smoothstep(1.9, 3.9, length(p - vec2(-.2, .9))) - .30);
  float height = .62 * leaning(p, 6.4, .55, 0.) + .17 * leaning(p, 2.3, .6, 20.) * (.4 + .6 * carved);
  height += .060 * ledges(p, height + hill) * smoothstep(.20, .85, carved);
  height += (.0020 * layered(p * 13., 3) + .010 * leaning(p, .75, .5, 60.) + .010 * layered(p * 1.3 + 7., 2)) * fine;
  // Wind digs a moat around a tree and leaves a tail behind it.
  for (int i = 0; i < TRUNKS; i++) {
    vec2 away = windward(p - trunks[i].xy);
    float radius = trunks[i].z, d = length(away) / radius;
    if (d > 9.) continue;
    float front = smoothstep(.6, -.9, away.x / (length(away) + .01));
    if (d < 4.) height += pits(p) * smoothstep(4., 2.6, d) * fine;
    // A scooped hollow on the side the wind comes from, with a lip around it.
    height -= .14 * exp(-squared(max(0., d - .95) / .55)) * (.15 + .95 * front);
    height += .084 * exp(-squared((d - 2.0) / .55)) * front;
    height += .077 * exp(-squared((d - .85) / .38)) * (1. - front);
    // Behind it, snow banks up against its side and trails off downwind.
    float lee = smoothstep(-.2, .9, away.x / radius);
    float along = away.x / radius - .4, past = .5 * (along + sqrt(along * along + .3));
    height += .147 * lee * exp(-past * .42) * exp(-squared(away.y / radius / (.95 + .10 * past))) * smoothstep(9., 4., d);
  }
  return height;
}`;
