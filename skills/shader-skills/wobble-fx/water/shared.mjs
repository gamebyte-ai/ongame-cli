// What several files have to agree on.
export const ballRadius=.245;

// Where the sunlight comes from, for the light itself and for every shader.
export const sunAt=[-4,7,-5];
export const sunDirection=`normalize(vec3(${sunAt.map(v=>v.toFixed(1))}))`;

// Random numbers from 0 to 1 that repeat for the same seed.
export function randomFrom(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
