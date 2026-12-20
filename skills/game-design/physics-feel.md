# Physics feel: contact, cloth, soft bodies and pulls

These rules are game-specific, not universal physics presets. Apply only the sections that match the
game's mechanics and tone (three.js or Unity); skip or tune the opposite way when the core feel
intentionally wants arcade bounce, strict slot-fit rejection or abstract motion.
Source: a maker's corrections on 4 games (clothes-match, tidy-trip, park-squish, magnet-pop),
Nov-Dec 2026. Each rule was asked for after a build shipped without it.

## 1. Nothing passes through anything, and nothing shakes at rest

- **Applies when:** Rigid/soft bodies, stacked items, containers or particle piles where physical
  contact sells the world. Skip for ghost/phase-through or abstract mechanics where overlap is intentional.
- **Why (game goal):** Solid boundaries and still resting objects keep player trust in where pieces
  sit (keep deliberate bounce or wobble only when energetic arcade feedback is the goal).
- Two objects that touch never sink into each other, and a container's walls and bottom are solid:
  an item never shows through a basket board, and a basket never looks bottomless.
- Resting objects are still. Vibration at contact means the solver is under-stepped or the
  colliders overlap at spawn. Fix it at the cause: more substeps or solver iterations, a small
  contact offset, spawn without overlap, and let bodies sleep once their speed stays near zero.
  Do the same for particles at rest (a sand surface that jitters fails the same way).
- Look at every contact pair in a close capture before calling the feel done: item-item,
  item-container, item-floor.

## 2. Cloth is heavy and settles

- **Applies when:** Tactile fabric games (laundry, clothes sorting, folding, drapery, plush piles)
  where real cloth weight is part of the appeal. Skip for cartoon/bouncy, inflatable or stylized
  arcade games where springy motion is deliberate.
- **Why (game goal):** Heavy, damped settling makes fabric feel tangible and calming rather than
  rubbery or plastic.
- Cloth drops, drapes and settles where it lands into a soft pile. It does not wobble like jelly
  or bounce back. Use high damping, low stretch, a little bend stiffness and gravity-led motion.
- Folds are soft and wide. A sharp, crackling crease is a mesh-resolution error: raise the cloth
  mesh density or smooth the normals until creases read as fabric, not as polygon breaks.
- Cloth looks like fabric, not plastic: a fabric shader with a woven normal map, soft sheen and
  no hard specular highlight. Self-collision stays on so cloth never folds through itself.
- For a cape, skirt or apron on a rigged character, use `skills/character-cloth/SKILL.md`.

## 3. Containers accept and show what they hold

- **Applies when:** Physical packing, sorting, basket-fill or tray puzzles where fitting items into
  a visible container is the core satisfaction. Skip for strict grid/shape-fit puzzles (where exact
  slot refusal IS the mechanic) or abstract inventory/HUD counters.
- **Why (game goal):** Gentle edge push-in removes frustrating near-miss rejections without solving
  the puzzle for the player, and visible pile-up turns progress into tangible reward.
- An item dropped on a container's edge is pushed gently inside when it can fit. Never refuse it
  with a "does not fit" message and never throw it out. Items push each other to make room.
- Push gently, but do not solve the puzzle for the player: never rearrange the whole container
  automatically. Only the item just dropped and its direct neighbours move.
- Only soft items squash (a plush toy, a towel), and only a little. Hard items keep their shape.
- Falling items keep their momentum: they can tumble or roll by how fast and where they were dropped.
- A goal container shows its contents. Items pile up inside it, the player sees it fill, and it
  leaves only when full. A symbolic counter alone is not enough.

## 4. Bending meshes need loops, and levels end straight

- **Applies when:** Soft-body, squishy-vehicle, rope or stretchable-object puzzles that deform
  around obstacles and finish in a clean rest pose. Skip for rigid-only games, or puzzles whose goal
  is a folded, knotted or sculpted end shape.
- **Why (game goal):** Extra bend loops keep deformation smooth instead of jagged, and returning to
  a straight rest shape gives a clear visual payoff that the puzzle is solved.
- A low-poly mesh that bends or stretches (a squishy car, a bellows bus, a rope) needs extra edge
  loops at each bend point, or it creases badly when it deforms. Add the loops in the model
  (Blender loop cuts) or subdivide the bend region in code before deforming.
- A deformable object ends the level in its natural rest shape. A car that must be straight is
  straight in the solved state; generate levels whose solution needs no bent end pose.

## 5. Pulls and streams are continuous

- **Applies when:** Magnet, vacuum, suction, vortex or resource-stream mechanics that collect a
  group of items over time. Skip for turn-based, beat-synced or deliberate pulse/wave collectors.
- **Why (game goal):** Smooth ease-in streams and front-of-queue anticipation feel powerful and
  satisfying instead of stuttering.
- When objects are pulled to a target (magnets, a vacuum, a suction cyclone), they flow as one
  continuous stream with a short stagger. They never arrive in a "trrt trrt" sequence of bursts.
- A pulled object speeds up as it gets closer, like a magnet. Ease in, not linear.
- Anticipation scales with turn: only the next objects to go shake, and the shake grows as their
  turn comes. Objects far back in the queue stay still. Keep the shake small.
