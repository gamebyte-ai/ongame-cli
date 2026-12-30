/** What published games of each genre do. The installer reads it for its notes; it never ships inside a game.
 * Ranges only: this repo is public, so no name of a studied game.
 * Every value names the number of games it rests on. Null: fewer than 3 games gave a number, so it is not known.
 * Never fill a null from another genre. Propose a number to the game's owner instead. */

/** `usual` is the median, where one was measured. */
const range = (from, to, games, usual) => ({ from, to, games, ...(usual === undefined ? {} : { usual }) });

/** `starts`: `own` = the game starts with its own row of GENRE_NUMBERS (policy-schema.ts), `puzzle` = it starts with the
 * studio's puzzle numbers and the ranges are only a suggestion, `owner` = no forced ads until the owner sets the numbers. */
const row = (starts, what, measured) => ({
  updated: '2026-12-30', starts, what,
  firstAdLevel: null, firstAdMinutes: null, gapSeconds: null, afterRewardedSeconds: null,
  /** Games that show a forced ad after a lost level, and games that do not. */
  adAfterLoss: null,
  /** First level of the rewarded ad for more coins on the win screen, the one place with enough games. */
  rewardedWinCoinsLevel: null,
  noAdsUsd: null, firstPackUsd: null,
  ...measured,
});

export const GENRE_RESEARCH = {
  'sort-puzzle': row('puzzle', 'sort water, screws, goods or passengers', {
    firstAdLevel: range(2, 61, 20, 6.5), gapSeconds: range(60, 240, 21, 90), afterRewardedSeconds: range(20, 100, 6),
    adAfterLoss: { yes: 7, no: 2 }, rewardedWinCoinsLevel: range(6, 21, 5),
    noAdsUsd: range(1.99, 9.99, 15, 6.99), firstPackUsd: range(0.99, 4.99, 13, 1.99),
  }),
  'match-puzzle': row('puzzle', 'match three or more pieces or tiles', {
    firstAdLevel: range(5, 20, 8, 10.5), gapSeconds: range(30, 180, 8, 105),
    adAfterLoss: { yes: 4, no: 0 }, rewardedWinCoinsLevel: range(3, 11, 4),
    noAdsUsd: range(4.99, 9.99, 3, 6.99), firstPackUsd: range(0.99, 1.99, 5, 1.99),
  }),
  'block-puzzle': row('puzzle', 'place, slide or clear blocks', {
    firstAdLevel: range(5, 20, 9, 12), firstAdMinutes: range(0.5, 1440, 5), gapSeconds: range(30, 180, 11, 120),
    adAfterLoss: { yes: 10, no: 0 }, rewardedWinCoinsLevel: range(6, 50, 4),
    noAdsUsd: range(5.99, 14.99, 5, 7.99), firstPackUsd: range(1.99, 9.99, 7, 1.99),
  }),
  'word-puzzle': row('puzzle', 'find, build or sort words', {
    firstAdLevel: range(5, 20, 8, 15), gapSeconds: range(0, 300, 11, 60),
    adAfterLoss: { yes: 5, no: 2 }, rewardedWinCoinsLevel: range(4, 15, 4),
    noAdsUsd: range(4.99, 9.99, 9, 9.99), firstPackUsd: range(0.99, 2.99, 9, 1.99),
  }),
  'path-puzzle': row('puzzle', 'draw a path, fill a board or clear a way out', {
    firstAdLevel: range(4, 15, 7, 10), gapSeconds: range(30, 300, 7, 95),
    adAfterLoss: { yes: 5, no: 1 }, firstPackUsd: range(0.99, 1.99, 3, 0.99),
  }),
  'physics-puzzle': row('puzzle', 'aim at bubbles or pieces, or cut and drop them', {
    firstAdLevel: range(6, 20, 4, 11.5), gapSeconds: range(60, 180, 7, 120),
    adAfterLoss: { yes: 6, no: 1 },
    noAdsUsd: range(4.99, 11.99, 5, 9.99), firstPackUsd: range(1.99, 1.99, 5, 1.99),
  }),
  // The physics puzzles start from level 6. A study of ball-smash games alone finds level 20, so they have their own row.
  'ball-smash': row('puzzle', 'throw balls to smash a stack, on a ladder of puzzle levels', {
    firstAdLevel: range(6, 20, 5, 20), gapSeconds: range(120, 240, 5, 120),
    adAfterLoss: { yes: 4, no: 1 },
    noAdsUsd: range(7.99, 9.99, 5, 9.99), firstPackUsd: range(1.99, 1.99, 5, 1.99),
  }),
  // Knocking down buildings follows its own study, not the physics puzzles: short levels, no booster or life shop.
  destruction: row('own', 'aim and knock down buildings, castles or towers', {
    firstAdLevel: range(4, 9, 5), firstAdMinutes: range(1, 3, 4), gapSeconds: range(30, 180, 4, 70),
    adAfterLoss: { yes: 7, no: 0 },
    noAdsUsd: range(0.99, 9.99, 4), firstPackUsd: range(0.99, 1.99, 4),
  }),
  // An idle game whose core is shooting waves follows this row, not `idle`: the closest shooters start later and rest longer.
  shooter: row('own', 'shoot waves of enemies, idle and cover shooters included', {
    firstAdLevel: range(4, 11, 5, 6), firstAdMinutes: range(1, 4320, 5), gapSeconds: range(30, 250, 5, 120),
    afterRewardedSeconds: range(60, 500, 4),
    noAdsUsd: range(0.99, 9.99, 9), firstPackUsd: range(0.99, 9.99, 5, 3.99),
  }),
  cooking: row('own', 'cook and serve orders against the clock', {
    firstAdLevel: range(2, 8, 3, 7), gapSeconds: range(20, 180, 5, 60),
    adAfterLoss: { yes: 4, no: 0 }, rewardedWinCoinsLevel: range(5, 5, 3, 5),
    noAdsUsd: range(2.99, 7.99, 4, 5.99), firstPackUsd: range(0.99, 1.99, 4, 1.99),
  }),
  idle: row('own', 'earn over time and buy upgrades, without shooting at its core', {
    firstAdLevel: range(1, 6, 4, 4), firstAdMinutes: range(1, 10, 5, 2), gapSeconds: range(0, 180, 7, 60),
    noAdsUsd: range(2.99, 21.99, 10, 7.99), firstPackUsd: range(0.99, 3.99, 11, 0.99),
  }),
  // Players complain in reviews about the usual 30 s, so our row starts with a longer gap.
  conquest: row('own', 'send troops from tower to tower to take the map', {
    firstAdLevel: range(1, 7, 7, 3), firstAdMinutes: range(0, 4, 5, 0), gapSeconds: range(30, 180, 9, 30),
    noAdsUsd: range(1.99, 9.99, 7, 2.99), firstPackUsd: range(0.99, 0.99, 7, 0.99),
  }),
  tower: row('own', 'defend a base or a lane with towers or units', {
    firstAdMinutes: range(12, 2880, 4), gapSeconds: range(60, 250, 4, 115), afterRewardedSeconds: range(5, 500, 3),
    noAdsUsd: range(2.99, 9.99, 4, 9.99), firstPackUsd: range(0.99, 3.99, 5, 1.99),
  }),
  merge: row('owner', 'merge equal pieces into better ones', { gapSeconds: range(60, 120, 4, 90) }),
  // Two of the three games share a publisher.
  'turn-battle': row('owner', 'take turns to shoot at an opponent', { gapSeconds: range(35, 75, 3) }),
};

/** The puzzle genre and its kinds: they start with the studio's puzzle numbers. */
export const PUZZLE_GENRES = ['puzzle', ...Object.keys(GENRE_RESEARCH).filter((id) => GENRE_RESEARCH[id].starts === 'puzzle')];

const FIELDS = [
  ['firstAdLevel', 'first forced ad at level', ''], ['firstAdMinutes', 'first forced ad after', ' min'],
  ['gapSeconds', 'gap', ' s'], ['afterRewardedSeconds', 'gap after a rewarded ad', ' s'],
  ['rewardedWinCoinsLevel', 'rewarded win coins from level', ''],
  ['noAdsUsd', 'No Ads price', ' USD'], ['firstPackUsd', 'cheapest pack', ' USD'],
];

/** One genre's measured ranges and its unknown fields, in plain words. */
export function describeResearch(genre) {
  const r = GENRE_RESEARCH[genre];
  const known = FIELDS.filter(([key]) => r[key]).map(([key, label, unit]) => {
    const { from, to, games, usual } = r[key];
    return `${label} ${from === to ? from : `${from} to ${to}`}${unit} (${usual === undefined || from === to ? '' : `usual ${usual}, `}${games} games)`;
  });
  if (r.adAfterLoss) known.push(`ad after a loss in ${r.adAfterLoss.yes} of ${r.adAfterLoss.yes + r.adAfterLoss.no} games`);
  const unknown = [...FIELDS.filter(([key]) => !r[key]).map(([, label]) => label), ...(r.adAfterLoss ? [] : ['ad after a loss'])];
  return `Measured in ${genre} games, ${r.updated}: ${known.join('; ')}.${unknown.length ? ` Not known: ${unknown.join(', ')}.` : ''}`;
}
