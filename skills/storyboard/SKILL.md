---
name: storyboard
description: Settle the world's structure, camera, cast, kit and tempo as a countable contract BEFORE generating any visual, so consistency is checkable instead of remembered.
---

Use this between understanding the request and generating the first image, whenever the game has
**more than one scene** or **at least one recurring character**. The initial text storyboard costs one text file and no
generation credits.

**Skip it** when there is nothing for it to hold: a single-screen mechanic prototype, a text or
logic-only change, a request that touches no visual.

Also skip it for the **simple template build** judged by `skills/intake/SKILL.md`, "Match effort to the request".
That build reuses the template's presentation; an existing menu or result screen does not require a new storyboard.
Do not invent scenes or a cast for a simple classic. Later substantial custom visual work follows the normal rules below.

**A REPLICA IS NOT A SKIP — it is the case with the most to hold.** "Make this game", with a link, a
video or a handful of screenshots, does not remove the storyboard; it removes the *inventing*. Every
row is FILLED FROM the reference instead of imagined, and the procedure runs unchanged.
`pattern:concept-deconstruction` is a different job — it measures types and placement inside ONE
supplied composite — and yields no scene list, no cast contract, no tempo and no part gate. Use it
inside this procedure, not instead of it.

1. Call `knowledge_get({ key: "pattern:storyboard" })` and follow the returned instructions.
2. Write the result to `docs/STORYBOARD.md` in the game directory, and put it in front of the user
   before generating anything — level and content art included. Collecting reference evidence
   (frames, crops) comes first; generating comes after the storyboard has been shown.
3. Keep that file as the contract every later phase checks its output against. Re-run this step when
   the user changes what the game contains, and run its checks against the RUNNING game before
   calling the game done — the rows alone are not evidence that the game matches them.

If `knowledge_get` is unavailable, gated or fails, say so and report the storyboard as not produced.
Do not substitute a remembered or improvised version of the procedure — a contract nobody can check
is worse than none, because later phases will trust it.

## Lock one reference for each recurring character and location

Run this once the concept picture exists (the concept set's anchor, `skills/phases/concept/SKILL.md` step 3) and
before the first asset wave. The storyboard names the cast and the places; this step gives each one the picture
every later asset of it is drawn from.

4. For each recurring character and each location in `docs/STORYBOARD.md`, make 2-3 candidates. Request all of
   them in ONE `forge_batch`, each spec with `editOf` set to the concept picture, so they share one style. Set
   `gameId` on every spec, so `asset_library_list({ gameId })` finds them later.
5. Pick one candidate per subject: the one that best fits the storyboard row and the concept picture. Save the
   pick with `assets_materialize`.
6. Record the pick and the rejected ids in the "Locked references" table in `docs/ART_DIRECTION.md`. It is the
   anchor source `skills/asset-anchor/SKILL.md` reads. Write the `a_<hex>` library id from
   `asset_library_list`, not the sealed `meta.assetId`, which dies in about 24 hours.

A subject the user supplied a picture of needs no candidates: that picture is its locked reference. Record it in
the table with no rejected ids.
