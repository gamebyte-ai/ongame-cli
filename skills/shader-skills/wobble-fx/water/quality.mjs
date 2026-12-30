// Where each setting spends its time.
//
//   pixels    the most the picture has along its longer side. The water does a lot of work for each
//   shadow    how wide the sun's shadow picture is
//   mirror    how large the mirrored view is drawn, as a share of the picture. 0 leaves only the sky
//             in the water, and saves drawing the whole scene a second time
export const qualities={
  full:{pixels:1240,shadow:3072,mirror:.8},
  phone:{pixels:960,shadow:1024,mirror:0},
};
