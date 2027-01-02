// 56 small spells that share one runtime: bolts, beams, ground circles, bursts, vortexes, smoke and slashes.
// createSpell(id, options) returns { group, update(dt), hit(point, normal), stop(), reset(), finished, dispose() }.
// Every spell takes size, speed, detail, color and density; the row below also names quantity and spread where they work.
import { createEffect } from './runtime/legacy.js';

// id: what the runtime needs, with the default of each option. Density is 0.5 and the rest 1 where a row names none.
const SPELLS = {
  'fireball': {"lifecycle":{"start":0.35,"end":0.8,"hitEnd":2},"color":"#ff823e","maxParticles":768,"kind":0,"variant":0,"duration":5,"burst":false,"seed":9187},
  'plasma-bolt': {"lifecycle":{"start":0.35,"end":0.8},"color":"#73e3ff","maxParticles":512,"kind":0,"variant":1,"duration":5,"burst":false,"seed":18374},
  'arcane-missile': {"spread":{"min":0.5,"max":3,"default":1},"quantity":{"min":1,"max":6,"default":3},"lifecycle":{"start":0.35,"end":0.8},"color":"#c99aff","maxParticles":768,"kind":0,"variant":3,"duration":5,"burst":false,"seed":36748},
  'continuous-beam': {"lifecycle":{"start":0.4,"end":0.6},"color":"#ff6555","maxParticles":512,"kind":1,"variant":0,"duration":5,"burst":false,"seed":45935},
  'pulse-beam': {"quantity":{"min":1,"max":8,"default":4},"lifecycle":{"start":0.4,"end":0.6},"color":"#71e7dc","maxParticles":512,"kind":1,"variant":1,"duration":5,"burst":false,"seed":55122},
  'charged-beam': {"lifecycle":{"start":1.6,"end":0.6},"color":"#f6c76c","maxParticles":768,"kind":1,"variant":2,"duration":5,"burst":false,"seed":64309},
  'arc-ray': {"quantity":{"min":1,"max":12,"default":6},"lifecycle":{"start":0.4,"end":0.6},"color":"#2878ff","maxParticles":768,"kind":1,"variant":3,"duration":5,"burst":false,"seed":73496},
  'healing-field': {"lifecycle":{"start":0.7,"end":1},"color":"#86e9b2","maxParticles":512,"kind":2,"variant":0,"duration":5,"burst":false,"seed":82683},
  'burning-ground': {"lifecycle":{"start":0.7,"end":1},"color":"#ff914a","maxParticles":1024,"kind":2,"variant":1,"duration":5,"burst":false,"seed":91870},
  'frost-field': {"lifecycle":{"start":0.7,"end":1},"color":"#9bdfff","maxParticles":512,"kind":2,"variant":2,"duration":5,"burst":false,"seed":101057},
  'magic-barrier': {"lifecycle":{"start":0.7,"end":1},"color":"#bba3ff","maxParticles":768,"kind":2,"variant":3,"duration":5,"burst":false,"seed":110244},
  'fire-explosion': {"lifecycle":{"start":0.28,"end":1.26},"color":"#ff5c26","maxParticles":256,"kind":3,"variant":0,"duration":2.8,"burst":true,"seed":119431,"renderStyle":"toon"},
  'energy-burst': {"quantity":{"previewTime":0.35,"min":1,"max":24,"default":12},"lifecycle":{"start":0.28,"end":1.26},"color":"#2878ff","maxParticles":768,"kind":3,"variant":1,"duration":2.8,"burst":true,"seed":128618,"renderStyle":"toon"},
  'shockwave': {"lifecycle":{"start":0.28,"end":1.26},"color":"#f0cf9d","maxParticles":512,"kind":3,"variant":2,"duration":2.8,"burst":true,"seed":137805,"renderStyle":"toon"},
  'ice-shatter': {"quantity":{"min":1,"max":18,"default":9},"lifecycle":{"start":0.28,"end":1.26},"color":"#b8e5ff","maxParticles":768,"kind":3,"variant":3,"duration":2.8,"burst":true,"seed":146992,"renderStyle":"toon"},
  'wind-vortex': {"lifecycle":{"start":1.7,"end":1.4},"color":"#a4dfd1","maxParticles":768,"kind":4,"variant":0,"duration":5,"burst":false,"seed":156179,"renderStyle":"toon"},
  'dust-devil': {"lifecycle":{"start":1.7,"end":1.4},"color":"#dcbb87","maxParticles":1024,"kind":4,"variant":1,"duration":5,"burst":false,"seed":165366,"renderStyle":"toon"},
  'fire-vortex': {"lifecycle":{"start":1.7,"end":1.4},"color":"#ff884b","maxParticles":1024,"kind":4,"variant":2,"duration":5,"burst":false,"seed":174553,"renderStyle":"toon"},
  'energy-vortex': {"lifecycle":{"start":1.7,"end":1.4},"color":"#bba5ff","maxParticles":768,"kind":4,"variant":3,"duration":5,"burst":false,"seed":183740,"renderStyle":"toon"},
  'smoke-column': {"lifecycle":{"start":0.5,"end":1.2},"color":"#aeb9cb","maxParticles":128,"kind":5,"variant":0,"duration":5,"burst":false,"seed":192927},
  'ground-fog': {"lifecycle":{"start":0.5,"end":1.2},"color":"#a6c9ca","maxParticles":128,"kind":5,"variant":1,"duration":5,"burst":false,"seed":202114},
  'steam-jet': {"lifecycle":{"start":0.5,"end":1.2},"color":"#d1dfe8","maxParticles":96,"kind":5,"variant":2,"duration":5,"burst":false,"seed":211301},
  'smoke-puff': {"lifecycle":{"start":0.35,"end":1.575},"color":"#b1afc8","maxParticles":96,"kind":5,"variant":3,"duration":3.5,"burst":true,"seed":220488},
  'flame-surge': {"quantity":{"min":1,"max":10,"default":5},"lifecycle":{"start":0.3,"end":1.35},"kind":3,"variant":4,"color":"#ff823e","duration":3,"burst":true,"maxParticles":512,"seed":302119},
  'frost-wheel': {"lifecycle":{"start":0.35,"end":0.8},"kind":0,"variant":4,"color":"#a9dfff","duration":5,"burst":false,"maxParticles":512,"seed":312126},
  'arcane-matrix': {"quantity":{"min":1,"max":18,"default":9},"lifecycle":{"start":0.7,"end":1},"kind":2,"variant":4,"color":"#bd9aff","duration":5,"burst":false,"maxParticles":512,"seed":322133},
  'thunder-strike': {"lifecycle":{"start":0.26,"end":1.17},"kind":3,"variant":5,"color":"#2878ff","duration":2.6,"burst":true,"maxParticles":512,"seed":332140},
  'radiant-beam': {"lifecycle":{"start":0.4,"end":0.6},"kind":1,"variant":4,"color":"#ffe3a0","duration":5,"burst":false,"maxParticles":512,"seed":342147},
  'binding-curse': {"quantity":{"min":1,"max":6,"default":3},"lifecycle":{"start":0.7,"end":1},"kind":2,"variant":5,"color":"#ae7be5","duration":5,"burst":false,"maxParticles":512,"seed":352154},
  'thorn-crown': {"quantity":{"min":1,"max":8,"default":4},"lifecycle":{"start":0.7,"end":1},"kind":2,"variant":6,"color":"#88d49a","duration":5,"burst":false,"maxParticles":512,"seed":362161},
  'shadow-glaive': {"lifecycle":{"start":0.35,"end":0.8},"kind":0,"variant":5,"color":"#a28bce","duration":5,"burst":false,"maxParticles":512,"seed":372168},
  'tidal-surge': {"lifecycle":{"start":0.32,"end":1.44},"kind":3,"variant":6,"color":"#66cddd","duration":3.2,"burst":true,"maxParticles":512,"seed":382175},
  'quicksand-seal': {"quantity":{"min":1,"max":6,"default":3},"lifecycle":{"start":0.7,"end":1},"kind":2,"variant":7,"color":"#dfba7c","duration":5,"burst":false,"maxParticles":512,"seed":392182},
  'astral-convergence': {"quantity":{"min":1,"max":20,"default":10,"previewTime":1.45},"lifecycle":{"start":0.34,"end":1.53},"kind":3,"variant":7,"color":"#c1b8ff","duration":3.4,"burst":true,"maxParticles":512,"seed":402189},
  'spiral-gale': {"lifecycle":{"start":0.35,"end":0.8},"kind":0,"variant":6,"color":"#b4e5d5","duration":5,"burst":false,"maxParticles":512,"seed":412196},
  'venom-pool': {"quantity":{"min":1,"max":14,"default":7},"lifecycle":{"start":0.7,"end":1},"kind":2,"variant":8,"color":"#acdc6f","duration":5,"burst":false,"maxParticles":512,"seed":422203},
  'magma-fissure': {"quantity":{"min":1,"max":26,"default":13},"lifecycle":{"start":0.18,"end":0.81},"color":"#ff823e","maxParticles":512,"kind":3,"variant":8,"duration":1.8,"burst":true,"seed":358293},
  'prism-guard': {"quantity":{"min":1,"max":7,"default":7},"lifecycle":{"start":0.3,"end":0.65},"color":"#73e3ff","maxParticles":512,"kind":7,"variant":0,"duration":5,"burst":false,"seed":367480},
  'prism-parry': {"quantity":{"min":1,"max":4,"default":4},"lifecycle":{"start":0.055,"end":0.2475},"color":"#ffe3a0","maxParticles":512,"kind":7,"variant":1,"duration":0.55,"burst":true,"seed":376667},
  'astral-gate': {"lifecycle":{"start":0.8,"end":0.8},"color":"#c1b8ff","maxParticles":512,"kind":8,"variant":0,"duration":5,"burst":false,"seed":385854},
  'soul-siphon': {"quantity":{"min":1,"max":18,"default":9},"lifecycle":{"start":0.35,"end":0.65},"color":"#a883e8","maxParticles":512,"kind":1,"variant":5,"duration":5,"burst":false,"seed":395041},
  'revival-bloom': {"quantity":{"min":1,"max":28,"default":14},"lifecycle":{"start":0.22,"end":0.99},"color":"#ff8fbd","maxParticles":512,"kind":3,"variant":9,"duration":2.2,"burst":true,"seed":404228},
  'frost-lance-rain': {"spread":{"min":0.5,"max":3,"default":1},"quantity":{"min":1,"max":18,"default":9},"lifecycle":{"start":0.24,"end":1.08},"color":"#a9dfff","maxParticles":512,"kind":3,"variant":10,"duration":2.4,"burst":true,"seed":413415},
  'venom-stream': {"quantity":{"min":1,"max":16,"default":8},"lifecycle":{"start":0.25,"end":0.7},"color":"#acdc6f","maxParticles":512,"kind":1,"variant":6,"duration":5,"burst":false,"seed":422602},
  'painterly-grass': {"kind":10,"variant":0,"color":"#829544","maxParticles":512,"seed":607319,"duration":5,"burst":false,"lifecycle":{"start":0.6,"end":0.8},"defaultDensity":0.75},
  'dimensional-rend': {"kind":6,"variant":1,"color":"#729dff","seed":671423,"duration":3.4,"burst":true,"maxParticles":128,"lifecycle":{"start":0.2,"end":2.4},"sizeRange":{"min":0.25,"max":4,"default":2},"panelCount":{"min":0,"max":32,"default":9},"quantity":{"min":1,"max":32,"default":18},"spread":{"min":0.5,"max":4,"default":2},"defaultDensity":0.3},
  'black-hole': {"kind":2,"variant":9,"color":"#ffab42","seed":719903,"duration":6,"burst":false,"maxParticles":256,"lifecycle":{"start":1.1,"end":1.4},"sizeRange":{"min":0.25,"max":12,"default":1.5},"detailRange":{"min":0.25,"max":4,"default":2},"defaultDensity":1},
  'azure-sweep': {"kind":2,"variant":10,"color":"#2878ff","seed":829641,"duration":0.85,"burst":true,"maxParticles":12,"lifecycle":{"start":0.08,"end":0.43}},
  'weapon-smear': {"kind":2,"variant":11,"color":"#2878ff","seed":829642,"duration":4,"burst":false,"maxParticles":0,"lifecycle":{"start":0.001,"end":0.18},"sizeRange":{"min":0.25,"max":1,"default":1}},
  'spatial-sweep': {"kind":2,"variant":12,"color":"#e9f5ff","seed":829643,"duration":0.85,"burst":true,"maxParticles":8,"lifecycle":{"start":0.08,"end":0.43}},
  'spatial-smear': {"kind":2,"variant":13,"color":"#e9f5ff","seed":829644,"duration":4,"burst":false,"maxParticles":0,"lifecycle":{"start":0.001,"end":0.18},"sizeRange":{"min":0.25,"max":1,"default":1}},
  'electric-magic-arrow-strike': {"kind":0,"variant":7,"color":"#ffd36a","seed":829646,"duration":5,"burst":false,"maxParticles":256,"lifecycle":{"start":1.2,"end":1.4}},
  'golden-chain-rain': {"textureDensity":{"min":0.25,"max":3,"default":0.7},"crackBloom":{"min":0,"max":5,"default":0.15},"crackBloomSpread":{"min":0.25,"max":3,"default":1},"kind":2,"variant":15,"color":"#ffd166","seed":829647,"duration":7.5,"burst":true,"maxParticles":2454,"lifecycle":{"start":0.35,"end":1.1},"quantity":{"min":1,"max":12,"default":8},"spread":{"min":0.5,"max":2,"default":1}},
  'billowing-airburst': {"kind":3,"variant":11,"color":"#ff7a24","seed":829648,"duration":2.4,"burst":true,"renderStyle":"toon","maxParticles":128,"lifecycle":{"start":0.15,"end":1.8},"quantity":{"min":2,"max":6,"default":4,"previewTime":0.22}},
  'sacred-relic-descent': {"kind":2,"variant":18,"color":"#f5cc75","seed":829652,"duration":13,"burst":true,"maxParticles":416,"lifecycle":{"start":1.35,"end":1.65},"spread":{"min":0.5,"max":1.5,"default":1}},
  'arcane-arrow-rain': {"kind":2,"variant":20,"color":"#9700ff","seed":829662,"duration":6.5,"burst":true,"maxParticles":1024,"lifecycle":{"start":0.3,"end":1},"quantity":{"min":8,"max":128,"default":64},"spread":{"min":0.5,"max":2,"default":1}},
};

export const spells = Object.keys(SPELLS);

// These are drawn around a point above the ground: their floor is this far below the origin, at every size. The pool
// in battle-fx.js raises them by it, so `at` is the spot on the ground for every spell that stands on it.
const LIFT = {
  'astral-convergence': 1.35, 'energy-burst': 1.35, 'fire-explosion': 1.35, 'flame-surge': 1.3, 'ground-fog': 1.35,
  'ice-shatter': 1.35, 'shockwave': 1.35, 'smoke-column': 1.35, 'smoke-puff': 0.85, 'steam-jet': 1.35,
  'thunder-strike': 1.35, 'tidal-surge': 1.35, 'dust-devil': 1.6, 'energy-vortex': 1.6, 'fire-vortex': 1.6, 'wind-vortex': 1.6,
};

export function createSpell(id, options = {}) {
  if (!Object.hasOwn(SPELLS, id)) throw new Error(`no spell called ${id}`);
  return Object.assign(createEffect({ id, ...SPELLS[id] }, options), { lift: LIFT[id] ?? 0 });
}
