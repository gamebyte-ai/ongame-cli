// Add this Pass to your existing EffectComposer before OutputPass; draw HUD afterwards.
// HUD already rendered inside the input scene is affected too.
// In the existing loop, call pass.update(deltaSeconds); on a confirmed hit call pass.trigger(projectedContactUV).
// Advance existing effects before delivering this frame's new hit events, then render.
// trigger() returns false while active; ignored triggers are not queued.
// Sequence durations use milliseconds; update uses seconds. Sub-frame stages may be skipped.
// reset() cancels immediately; changed valid settings also cancel the current sequence.
// render() never advances time. Idle passes are disabled and skipped by EffectComposer.
// Optional cold-start elimination: await pass.prewarm(renderer, width, height) before combat.
// Input/output are linear, alpha is preserved, and the host retains its tone mapping.
// Seven default beats, 400 ms: silhouette/tear/burst/clean/release/detonate/shock.
// Final two beats (133.33 ms): self-contained monochrome blast at the supplied hit center.
// The release star marks that same hit; decorative star layouts never move it.
// Finale ignores starSize/starStrength; its segment intensity controls the blend.
// Subjects invert locally against the blast; old pose names and sequences remain valid.
// trigger({x,y}) accepts a viewport UV center (bottom-left origin); default is {x:.5,y:.5}.
// setCenter({x,y}) may track a projected world hit as the camera moves, without restarting.
// threshold selects source marks; softness controls their transition.
// Call setSubjects(scene,camera,[character,weapon]) to preserve solid silhouettes and occlusion.
// Built-in masks support standard Mesh/SkinnedMesh, morphs, instances and alpha-test cutouts.
// Custom vertex shaders, blended selected transparency or displacement require setSubjectMask(texture).
// External mask: R=visible subject coverage, linear, same camera/viewport; caller owns it.
// External mask wins; setSubjectMask(null) restores the built-in mask.
// trigger(center,direction) and setDirection({x,y}) use bottom-left viewport UV vectors.
// The leading star of each pose attracts ink; direction is the fallback when stars are disabled.
// Some poses mix normal and reverse-color stars with a local ink surround.
// Omit direction on trigger (or setDirection(null)) for radial fallback.
// Subject references and masks are runtime bindings, not serialized settings.
// Place before screen-warping effects, or warp the mask to match the source.
// No separate burst ring or colored overlay is included.
// original segments and intensity zero pass through the original color including HDR.
// Active MaskPass is unsupported. No game freeze, collision logic, demo assets or loop.
// Remove the pass from your composer before dispose(); only owned resources are freed.

import * as THREE from 'three';
import { buildImpactFramePass, createImpactSubjectRenderer, normalizeImpactFrameValues } from './runtime/impactFrame.js';
import {Pass} from 'three/addons/postprocessing/Pass.js';

export const defaultOptions=Object.freeze({
  "threshold": 0.5,
  "softness": 0.05,
  "strokeLength": 0.65,
  "inkDensity": 0.65,
  "backgroundSuppression": 0.35,
  "starSize": 1,
  "starStrength": 1,
  "sequence": [
    {
      "pose": "silhouette",
      "mode": "inverted",
      "durationMs": 66.66666666666667,
      "intensity": 1
    },
    {
      "pose": "tear",
      "mode": "monochrome",
      "durationMs": 66.66666666666667,
      "intensity": 1
    },
    {
      "pose": "burst",
      "mode": "inverted",
      "durationMs": 66.66666666666667,
      "intensity": 1
    },
    {
      "pose": "clean",
      "mode": "monochrome",
      "durationMs": 33.333333333333336,
      "intensity": 1
    },
    {
      "pose": "release",
      "mode": "inverted",
      "durationMs": 33.333333333333336,
      "intensity": 1
    },
    {
      "pose": "detonate",
      "mode": "inverted",
      "durationMs": 66.66666666666667,
      "intensity": 1
    },
    {
      "pose": "shock",
      "mode": "monochrome",
      "durationMs": 66.66666666666667,
      "intensity": 1
    }
  ]
});
Object.freeze(defaultOptions.sequence);
for(const stage of defaultOptions.sequence)Object.freeze(stage);
function normalizeImpactFrameOptions(values={},previous=defaultOptions){return normalizeImpactFrameValues(values,previous,defaultOptions);}
export default function createImpactFramePass(options={}){return buildImpactFramePass(THREE,Pass,normalizeImpactFrameOptions(options),normalizeImpactFrameOptions,createImpactSubjectRenderer);}
