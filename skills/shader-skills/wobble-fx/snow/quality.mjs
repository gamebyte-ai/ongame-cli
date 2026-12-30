// Where each setting spends its time. `phone` uses a quarter of the cells and far fewer
// particles and corners.
//
//   pixels        the most the picture has
//   cells, wide   the map of the middle and the map of everything around it, in cells across
//   light         the light on the clearing's map
//   shade         the depth picture taken from the sun
//   across        the grid that draws the ground
//   sparkle       squares across each set of glints
//   stars         how many crystals near the lens, and the metres from one to the next
//   flakes, blown, veils   falling snow and drifting snow
//   samples, taps   smoothing of edges, and spots looked at to blur what's out of focus
export const qualities = {
  full: {
    pixels: 2.3e6, cells: 2048, light: 1024, wide: 1024, shade: 4096, across: 400, sparkle: 320, stars: {count: 150000, room: .0023}, flakes: 60000, blown: 200000, veils: 800, samples: 4, taps: 40,
  },
  phone: {
    pixels: 7.5e5, cells: 1024, light: 512, wide: 512, shade: 2048, across: 192, sparkle: 130, stars: {count: 7000, room: .0050}, flakes: 9000, blown: 22000, veils: 260, samples: 2, taps: 32,
  },
};
