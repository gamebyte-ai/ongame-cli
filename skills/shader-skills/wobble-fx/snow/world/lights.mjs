// Kinds of light for the same clearing. `turn` and `lift` say where the sun stands, in degrees
// to the side and up. `bright` is its light before it meets any air, `dust` how hazy the day
// is, `gray` how overcast, `dim` how dark the sky is next to the sun, `night` how many stars
// show and `haze` how soon things fade into the air. `exposure` is what a photographer would
// choose for it. `wind` and `snowfall` are the weather that goes with it.
const usual = {bright: [20, 19.4, 18.8], dust: 1, gray: 0, dim: 1, night: 0, haze: .0028, wind: .6, snowfall: .5};
export const lights = {
  'Golden hour': {...usual, turn: -50, lift: 5.6, dust: 1.7, exposure: 1.02},
  Noon: {...usual, turn: -34, lift: 33, exposure: .50, snowfall: .25},
  Sunset: {...usual, turn: -50, lift: 1.9, dust: 2.4, exposure: 1.62, snowfall: .3},
  Moonlight: {...usual, turn: -44, lift: 21, bright: [2.7, 3.35, 4.5], dust: .5, dim: .42, night: 1, exposure: 1.12, snowfall: .25},
  Whiteout: {...usual, turn: -50, lift: 16, gray: 1, haze: .075, exposure: .95, wind: 9, snowfall: 1},
};
// Partway from one light to another.
export function between(a, b, t) {
  const mix = (x, y) => x + (y - x) * t;
  return Object.fromEntries(Object.keys(b).map(key => [key, Array.isArray(b[key]) ? b[key].map((value, i) => mix(a[key][i], value)) : mix(a[key], b[key])]));
}
// Daylight with the sun anywhere: the three daytime lights, blended by how high it stands.
export function daylight(turn, lift) {
  const {Sunset, 'Golden hour': golden, Noon} = lights, low = lift < golden.lift, [a, b] = low ? [Sunset, golden] : [golden, Noon];
  const t = Math.min(1, Math.max(0, (lift - a.lift) / (b.lift - a.lift)));
  return {...between(a, b, low ? t : t ** .6), turn, lift};
}
