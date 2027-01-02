# More ways to break an enemy

`wobble-fx/damage/` gives holes, a flinch, lost limbs and their fall. Read this page when the concept asks for more.
Build only what the concept shows. Each part works without the others.

**One idea carries all of it.** Work in the resting pose: how the model stood before any animation. The skin's shader
knows where each pixel was in that pose. Store a wound or a cut there once, and it moves along with the skin. Skip
pixels instead of changing the mesh. Then effects combine in any order, and healing means emptying a list.
`damage/skin.mjs` shows how.

| The concept shows | Build it like this |
|---|---|
| Chunks fly off (stone, ice, robot, fruit) | Cut the model into pieces while the level loads: scatter points, and give each spot to its closest point. Note which pieces touch. A hit hides the closest pieces on the body and shows loose copies of them |
| Nothing floats after a chunk is gone | After each hit, start at the piece the legs hang on and walk from neighbour to neighbour. Every piece you cannot reach falls. A big group falls as one solid part |
| A cut straight through, with a blade | The swipe and the camera make a plane. Draw the body twice, and let each copy skip one side. Show a thin line first, then let the halves slide apart |
| A detailed cut end | Put a flat lid with a picture of the inside on both ends. Let small bits stick out around it, or it looks like a sticker |
| Slime that stretches, then snaps | Tie spots on both ends together with strings of points. Make a string thinner as it gets longer. Past its limit, release the middle link |
| Splashes that melt into puddles | Do not leave an object for each drop. Paint a soft spot into a picture of the floor seen from above, stretched along the flight. Draw liquid where the sum is high |
| Something dangles from a cord | Use a row of points. Move each one on by its last move plus gravity. Then pull neighbours closer that are too far apart. Never push them |
| It keeps coming with one leg, or none | Before each step, ask `damage.gone`. Two legs walk, one leg hops, no legs crawl. Blend from the current pose, and place each step from the foot or hand on the ground |

**Keep it fast.**

- Build every shader before play: call `renderer.compile(scene, camera)` on the loading screen.
- Cap what lies around. Fade the oldest pieces first.
- Share the model and its textures between enemies. Only the lists of wounds belong to one enemy.
- On phones, use fewer and larger pieces, and draw liquid at half size.

**Keep it kind.** Choose the filling to fit the game's look and age rating: fruit, slime, wood, stuffing, wires or ice.

Method from the "Zombie orange" lab of `https://github.com/dxu/wobble-fx` (MIT), written in our own words.
