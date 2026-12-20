# 2D scenes with placed objects

These rules are game-specific, not universal defaults. Apply only the sections that match the game's
genre, camera and core goal; skip or adapt any rule when the design intentionally wants the opposite.
Source: a maker's 10 logged messages (1 prompt, 9 corrections) across 10 builds of one tidy-garden game
(Dec 19-20, 2026). Each rule below comes from one of those corrections.

## 1. Generate every object at the scene's camera angle

- **Applies when:** Perspective 2D scenes (isometric, 3/4 top-down, side view) with placed objects.
  Skip for flat top-down boards, card/word/UI grids or abstract tile games.
- **Why (game goal):** Matched perspective makes sprites read as real objects inside the place
  instead of pasted stickers (warp sprites only for hit/juice animation, never for a resting pose).
- Write the scene camera in `docs/ART_DIRECTION.md` first: isometric, 3/4 top-down or straight side,
  with the angle in degrees and the light direction. Put that line in every object's forge text.
- Generate each placed object as its own transparent sprite **at that angle**: a glove lying on a
  table is drawn lying at that angle, not standing upright and laid down in code.
- **Never skew, shear, squash or perspective-warp a flat sprite to make it fit a surface.** If an
  object needs a different pose or angle, generate that pose (`forge_request` with `editOf` the
  first sprite so the style holds). A deformed sprite is the failure the maker rejected outright.
- Objects that appear in the background picture and can be tapped are generated **separately**.
  The background holds only what never moves.

## 2. Ground every object on a real surface

- **Applies when:** Room, garden, shop or hidden-object scenes where items rest on floors, tables,
  shelves or hooks. Skip for zero-gravity, flying, underwater, abstract-board or floating-pickup games.
- **Why (game goal):** Grounding, contact shadows and contextual placement sell a believable
  lived-in world worth tidying; invert only if floating or surreal placement is the game's premise.
- Every object has a foot point and stands on a named surface: the floor, a table top, a shelf, a
  wheelbarrow bed or another object. Record it in the level data (`foot`, `layer`, `restsOn`).
- Draw a soft contact shadow under the foot, in the scene's light direction. No shadow reads as
  "floating".
- The object's base line matches the surface's angle. A hat hangs from a hook; it does not stick
  flat to a wall. Slippers lean on a table leg; a clock lies on the sofa at the sofa's angle.
- Put things where they belong: garden tools by the shed, toys on the lawn, vegetables growing in
  soil. An object with no link to its place (a flower on a workbench, a boat on a tyre) is wrong.
- Build the place around the objects. Do not drop every object on the floor in heaps: use the
  tables, shelves, hooks, pots and beds the place has, and fill it the way the reference does.
- Copy `<pluginRoot>/skills/game-design/scene-stack.ts` into the game's `src/`. Its `floating()` returns every item whose foot is on no surface.
  Use it when the level generator places items, and move the item before the level is saved.

## 3. Draw order and taps follow the stack

- **Applies when:** Freeform cluttered or layered pick-up/tidy puzzles where uncovering buried items
  is the puzzle. Skip for slot-based match/merge boards, or games that allow tapping any visible item.
- **Why (game goal):** Blocking covered items creates a physical uncovering challenge and keeps
  depth honest, unless the design deliberately wants grid slots or explicit dimmed/locked states.
- Sort by surface layer, then by foot position: `drawOrder()` in [scene-stack.ts](scene-stack.ts).
  Something on a table is drawn after the table; something lower on screen is in front.
- **A covered object cannot be taken.** While another object lies on it or covers it, a tap on it
  is refused with a small wiggle. This is the challenge of the genre. Route every tap through
  `pickAt()`: it returns the front-most object under the finger and whether it is still blocked.
  A tap never passes through an object to the one behind it.
- Do not darken, grey or fade covered objects unless the user asks for it. Being covered is how a
  blocked object looks here (`skills/game-design/SKILL.md`, rule 2).
- Do not snap objects into fixed slots. Objects lie where they fall in the composition, like the
  reference game, not in a grid of slots where each sits on top of something.

## 4. Every level is a different place

- **Applies when:** Multi-location tidy, hidden-object or room-renovation games driven by new scenes
  and items. Skip for single-arena, single-board, endless or persistent hub-room games.
- **Why (game goal):** Fresh locations and distinct item sets are the progression payoff; reuse one
  space or piece set when board mastery or building up one persistent room is the goal.
- Each level has its own background place: a corner of the garden, the shed, the greenhouse, the
  patio. Plan the list of places in the level plan before generating anything.
- Do not reuse the same object set from level to level. When the user gives a reference, count its
  objects per level and generate at least that many distinct objects. Variety is the content of
  this genre; a repeat is visible at once.
- Group objects by category when the goal box collects them (`kitchen`, `tools`), and write the
  category name on the box.

## 5. Fill the screen without cropping

- **Applies when:** Single-screen 2D scenes (rooms, gardens, hidden-object frames) meant to be read
  whole on a phone. Skip for scrolling, panning, zooming or camera-following worlds.
- **Why (game goal):** Showing the whole place without dead bands or clipped edges lets the player
  scan every surface and target immediately; pan or crop when exploration beyond the frame is the goal.
- The opening frame is the widest frame, and the whole place is visible in it. Nothing is cut.
- Generate the background tall enough for the phone, or extend it upward with `editOf` (the wall,
  the sky, the fence continues). Never leave a dead band above it and never crop it to fit.
  Do this for every level's background, not only the first.
