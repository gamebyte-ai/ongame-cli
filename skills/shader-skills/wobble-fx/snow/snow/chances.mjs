import * as T from 'three';
import {following, scramble, share} from '../random.mjs';

// Most snow in the air shows only a share of its pieces: a light snowfall has fewer flakes, and a
// calm wind blows fewer grains. Each piece gets a chance from the number it has, and shows when
// the share is larger. This lists the pieces with the lowest chances first, so the graphics chip
// can stop at the first ones that don't show.
const GROUPS = 24;

// `from` is what the shader adds to a piece's number to start its random numbers, and `skipped`
// how many of those it draws before the chance.
export function byChance(count, from, skipped) {
  const groups = Array.from({length: GROUPS}, () => []);
  for (let number = 0; number < count; number++) {
    let seed = scramble(number + from);
    for (let i = 0; i <= skipped; i++) seed = following(seed);
    groups[groupOf(share(seed))].push(number);
  }
  let last = 0;
  const ends = groups.map(group => last += group.length);
  return {numbers: new T.InstancedBufferAttribute(Uint32Array.from(groups.flat()), 1), upTo: most => ends[groupOf(Math.min(1, most))]};
}
// Small shares are the usual ones, so their groups are finer.
const groupOf = chance => Math.min(GROUPS - 1, Math.floor(Math.sqrt(chance) * GROUPS));
