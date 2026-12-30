// Where each setting spends its time.
//
//   pixels      the most the picture has
//   samples     how many spots of each pixel are looked at, for smooth edges
//   segments    pieces per trail
//   specks      glitter per spark
//   march       steps through the smoke
//   sheet       how wide the texture is that holds the smoke's shade, in pixels
//   smoke       how large the smoke is drawn, as a share of the picture
export const qualities = {
  full: {pixels: 2e6, samples: 4, segments: 40, specks: 34, march: 56, sheet: 2048, smoke: .25},
  phone: {pixels: 7.5e5, samples: 4, segments: 24, specks: 12, march: 24, sheet: 1024, smoke: .17},
};
