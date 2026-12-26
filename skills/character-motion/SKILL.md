---
name: character-motion
description: When a rigged 3D character moves wrongly in a game — the knee or elbow collapses, thins or folds like a straw when it bends or lands, a wrist or shoulder twists like a candy wrapper, a leg snaps straight, feet slide or float while it walks, or a hand misses the prop it holds — and before calling a game with a moving 3D character done. Find the cause on the frozen frame, repair the right layer, and measure the skin with skin-probe.mjs. Not for loose cloth (character-cloth) or for a rig fresh from generation (forge-assets).
---

Read and apply [the mandatory game rules](../game-design/game-rules.md) for every build and later change.

# Character motion: joints, feet and props that hold up

Check the skin the player sees, not the bones: a skeleton can be right while the mesh around it folds.
A fault has one layer. Find that layer first; a fix on another layer hides the fault in one clip and breaks the next.

## 1. Freeze the fault

1. Pause the clip on the worst frame. Give the body one plain matte material.
2. Look from two cameras about 90° apart. A limb that is short in one view only is foreshortened or hidden: move the
   camera, leave the rig alone.
3. Then play the clip with the camera fixed. A camera that follows the body hides sliding feet.

## 2. Name the layer

| What you see | Cause | Repair |
|---|---|---|
| Also wrong at rest: fingers, legs or arm and body are one lump | The mesh is fused | Generate it again with the limbs apart. No weight or clip repairs it |
| Every clip holds the arms wrongly | Joints sit in the wrong place | `../forge-assets/references/rig-checks.md` |
| Knee or elbow gets thin as it bends | Two bones share the skin evenly, and blending cuts the corner | Joint helper, §3 |
| Wrist or shoulder pinches as it turns | The whole twist sits on one joint | Spread the twist along the forearm or upper arm, then §3 |
| The surface opens along a line | Doubled seam points have different weights | Give points at the same place the same weights |
| Leg pops straight, or the knee flips | The foot target is out of reach, or the bend side is chosen again each frame | Lower the hips, stop short of full reach, keep the last bend side |
| Feet slide | Clip speed and game speed differ | §4 |
| The whole body floats or sinks | The clip came from another skeleton | The ground lock in `../forge-assets/references/rig-checks.md` |
| The prop drifts from the hand | Two things move it | §5 |

Joint width and foot speed are measured below. The other causes are inferred from rigging practice: confirm them on the
frozen frame.

## 3. Bends and twists

Standard skinning narrows an evenly shared joint to cos(half the angle): 71% of its width at 90°, 50% at 120°.
`skin-probe.mjs` (next to this file, three.js) measures it on the posed skin and repairs it. `addJointHelper` adds one
bone that turns half as far as the joint and takes over the shared skin.

```js
import { probeClip, addJointHelper } from './skin-probe.mjs';
const knee = addJointHelper(THREE, model, 'LeftLeg'); // once after load, before cloning; again on each clone
// every frame: mixer.update(dt); knee();
const { width, contactSpeed, track } = probeClip({ THREE, root: model, clip, height,
  joints: ['LeftLeg'], feet: ['LeftFoot'], after: knee });
```

`joints` takes the lower bone: shin for a knee, forearm for an elbow. Each needs a child bone. `feet` takes the bone
that carries the sole. `height` is the body height in world units.

- Measured on a test leg, narrowest width before → after: 90° bend 0.68 → 0.85, 120° bend 0.48 → 0.75, 120° twist
  0.61 → 0.84. On one downloaded walking character, the knees went from 0.67 to 0.90.
- Look again below about 0.8 (inferred; a stylised body may accept less). Add helpers only where a clip needs them:
  each one is one more bone on every copy of the character.
- The helper keeps width. It does not add a kneecap or a muscle bulge, and it cannot repair a fused mesh.
- **Unity:** make the same half-turn bone in the model file, or drive it in `LateUpdate`. Measure the posed skin with
  `SkinnedMeshRenderer.BakeMesh`.

## 4. Feet and landings

- **Match the speeds.** Probe the clip in place: `contactSpeed` is its stride speed. Set
  `action.timeScale = gameSpeed / strideSpeed`. Outside about 0.75–1.3 (inferred), use another clip.
- **Skip the match at rest.** When either speed is 0, do not set or probe a `timeScale`: blend to the idle clip.
- **A `null` stride speed was not measured.** The foot was never down for two frames in a row. Probe again with a
  higher `fps`. If it stays `null`, the clip has no step to match.
- **Then prove it.** Probe again with the same `timeScale` and `place: (t) => …` moving `model` as the game does. Save `track` as JSON and run
  `python3 ../juice/motion.py track.json --size <height>`. It fails a planted foot that drifts across the ground.
  A foot that only lowers or lifts passes.
- **Lock what still slides.** Hold the planted foot with IK at the point where it touched down, and release it over a
  few frames. On a lift or a moving platform, store that point in the platform's space, not the world's.
- **Land through the whole leg.** Contact comes first. Then ankle, knee and hip give way together and the chest
  follows. Do not soften the contact itself, or the weight is gone.
- Check between the authored keys too. A foot can be right on every key and sink between them.

## 5. Props

- One owner moves a prop at a time: a hand, the ground or a socket. Parent it to that owner.
- For a two-handed hold, the main hand owns the prop. The other hand reaches a marked grip on it with IK.
- To pass a prop on, change the owner in one frame and keep its world position and rotation (`newOwner.attach(prop)`
  in three.js). Pick the frame where the hand already touches it.
- Update in this order: clip, body, main hand, prop, second hand, joint helpers.

## 6. Before you call it done

- Run every clip the game plays, both left and right, and the blends between clips, not only the clip that failed.
- Look at the repaired frame from both cameras, then at normal speed in the game camera on a phone-sized view.
- Report the numbers before and after, and what you did not check.
