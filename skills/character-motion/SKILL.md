---
name: character-motion
description: Before you write or edit keyframes or procedural motion for a rigged 3D character (walk, jog, run, sprint, crouch, any body move), when such a character moves wrongly in a game — a knee or elbow collapses or folds like a straw, a wrist or shoulder twists like a candy wrapper, a leg snaps straight, feet slide or float, or a hand misses its prop — and before calling a game with a moving 3D character done. Gives gait numbers, joint limits and the order to build a clip in, then finds the cause of a fault on the frozen frame, repairs the right layer, and measures skin, joints and loop with skin-probe.mjs and motion.py. Not for loose cloth (character-cloth) or for a rig fresh from generation (forge-assets).
---

Read and apply [the mandatory game rules](../game-design/game-rules.md) for every build and later change.

# Character motion: joints, feet and props that hold up

**Writing motion? Start at "Write a clip". Repairing motion? Start at section 1.**

Check the skin the player sees, not the bones: a skeleton can be right while the mesh around it folds.
A fault has one layer. Find that layer first; a fix on another layer hides the fault in one clip and breaks the next.

## Write a clip

A ready library clip skips to step 7.

**1. Look up the movement first.** Read published biomechanics for this exact movement before the first key: how long
each foot is down, the joint angles, what leads and what follows. The tables hold what is already looked up. For any
other movement (limp, climb, throw) search, and note the source beside each number. Mark a number you chose as style.

**2. Set the gait numbers.** Speed is `cadence / 120 × stride`, and one loop is `120 / cadence` seconds. A stride is
two steps. Choose the speed the game needs, then keep the three numbers consistent.

| Gait | Cadence, steps/min | Stride ÷ body height | Trunk lean forward |
|---|---|---|---|
| Walk | 104–117 [1] | 0.85–0.93 [1] | 6° [2] |
| Jog, 7–9 km/h | 160–172 [3] | 0.84–1.08 [3] | 7° [4] |
| Run, 11–13 km/h | 167–184 [3] | 1.26–1.47 [3] | 7° [4] |
| Sprint, 9.9 m/s | 276 [5] | 2.46 [5] | 10–13° [6] |
| Crouch walk | start from walk (style) | start from walk (style) | 30–50° [2] |

Lean is measured at 3.4 m/s for run and used for jog too. Knee bend: about 45° while a runner's foot is down; its peak
in the air is about 60° walking, 90° running, 105° sprinting [7]. A cartoon body may leave the table: say so, and keep
the speed formula.

**3. Stay inside the joints.** Clamp to these, in degrees from the straight standing pose. They are averages of the
largest passive range of adults, so normal motion stays well inside.

| Joint | Limits |
|---|---|
| Hip | flexion 130, extension 17 [8] |
| Knee | flexion 138, never backwards [8] |
| Ankle | toes up 13, toes down 55 [8] |
| Shoulder | flexion 169 [8] |
| Elbow | flexion 145, never backwards [8] |
| Forearm | palm down 77, palm up 85 [8] |

Two guides are not limits. They are what people used in measured tasks, so do not clamp to them. Go past one only when
the movement needs it:
- Wrist, in daily tasks: flexion 54, extension 60, to the little finger 40, to the thumb 17 [9].
- Head, walking, running in place and hopping: it pitches through 20 at most [10].

**4. Plant with IK, recover with FK.**
- Foot down: fix it to the ground and solve hip and knee with IK. Heel lands, sole lies flat, then the foot rolls over the toes.
- Move the hips for reach. Keep the leg under about 99% of its length, or the knee snaps.
- Foot in the air: drive it with FK from the hip. The thigh swings forward, the knee folds behind it, the shin opens late.
- Start and end the FK curves with the angle **and speed** of the IK pose at lift-off and touchdown. The foot already
  moves back with the ground when it lands.
- Give the knee one bend while loaded and one in the air. An extra dip reads as a stumble.
- Lift the sole above 3% of the body height in mid-swing (style): the probe counts a sole under 2% as planted.

**5. Turn pelvis and chest against each other.** The pelvis turns with the forward leg and the chest with the opposite
arm. Runners' pelvis turn spans about 14–17° [11]; walking takes less (style). Spread the difference over the spine bones.
Give the neck and head the opposite turn, so the face keeps looking ahead.

**6. Let the arm follow through.** The arm swings against the leg on its side. The shoulder leads, the elbow follows
about 5% of the loop later and the wrist about 10% later (style). The elbow stays nearly straight in a walk and bends
in a run [12], near 90° (style).

**7. Check every clip, library clips too.** Bake at 120 keys a second, then probe at 120 `fps`:

```js
const { track } = probeClip({ THREE, root: model, clip, height, fps: 120, feet: ['LeftFoot', 'RightFoot'],
  bones: ['Hips', 'Spine', 'Head', /* and each upper and lower leg, foot, upper and lower arm, hand */],
  place: (t) => { model.position.z = speed * t; } });
```

Save `track` as JSON. Run `python3 ../juice/motion.py track.json --size <height>`,
and add `--loop` when the clip loops. It fails a sliding foot, a joint that snaps and an open loop. Fix the curve, not
the limit. A real hit may snap: list its time in `hits` in the JSON. In Unity, sample the clip and write the same JSON.

Sources: [1] 10.3390/s25020581 · [2] PMC5744953; Thorstensson 1984 · [3] PMC13608732 · [4] Teng and Powers 2014 ·
[5] PMC7739839 · [6] 10.23736/s0022-4707.17.07137-7; Thorstensson 1984 · [7] Novacheck 1998 · [8] CDC joint range study,
ages 20–44, lower of the two averages (men, women) · [9] Ryu 1991 · [10] Pozzo 1990 · [11] PMC12852323 · [12] 10.1242/jeb.197228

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
| Boot or heel stretches in each step | The heel shares its weight with the shin | Heel and sole: foot bone only. Shaft: shin only. One narrow fold just above the ankle. Points at the same place keep equal weights |
| Ankle folds to a sharp V and the laces crush, while the sole is flat and the shin leans forward | The heel leaves the ground too late, or the hips are too low | Correct the clip, not the weights. Roll the heel up over the toes before the bend passes the ankle limit above. If it still passes, raise the hips within the leg's reach. Then check the bend and foot slide again |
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
