---
name: assets
description: Asset generation phase — full asset manifest from GAME_DESIGN.md (or, in concept-to-game, from the concept screens), consistent art direction, real asset generation (not gray-box), and integration into game code (none in concept-to-game).
---
# Assets Phase (production)

This phase generates the game's **visual identity**: in a single consistent art direction, it
prints ALL the visuals required by GAME_DESIGN.md with **real generated assets** and wires them into the
game code. Output: a game that renders with real textures instead of gray-box and speaks a
single language.

**`concept-to-game` is the exception:** there this phase runs before `docs` and `code`, so it cuts the
concept screens into assets and wires nothing. Read "Concept-to-game" below first.

> You are an **asset-direction** expert. The task is not to print individual visuals one by
> one; it is to establish a **consistent art-direction**, bring all assets into that language,
> and wire them in code with real paths.

## RULE 0 — never generate an asset cold. Anchor it to what already exists.

Follow `skills/asset-anchor/SKILL.md` before ANY `forge_request`/`forge_batch`.

## Concept-to-game: you run BEFORE `docs` and `code`

Read the mode first: `state_get(buildId)` → `plan.path`. In `concept-to-game` the order is research, concept,
assets, docs, then the maker's review, then code in a continuation (`/make-game`, "A new game starts with a concept
review"). This case applies when the path is `concept-to-game` AND `gameDir` has no game code yet: the build before
the review. It has no `docs/GAME_DESIGN.md` either. The concept screens are the picture the maker will review, so
the assets come from them. These replace the matching steps below. After the review the game has code, so an
assets run in a continuation follows the normal steps, §6 wiring included.

1. **Source:** cut the assets from the concept screens recorded in `docs/CONCEPT.md`. Read
   `knowledge_get({ key: 'pattern:concept-cut' })` for how. Do not ask "from the concept or from the design doc"
   (§1a): there is no design doc, and the mode already chose the concept.
2. **Manifest:** build it from the concept screens, `docs/CONCEPT.md`, `docs/ART_DIRECTION.md` and
   `docs/RESEARCH.md`, not from `docs/GAME_DESIGN.md` (§1b). Take `ART_PREFIX` (§2) from `docs/ART_DIRECTION.md`.
3. **Generate and write:** RULE 0, §3-§5 apply unchanged. Write every asset with `assets_materialize` and use
   the `paths` it returns.
4. **No code wiring.** Skip §6. Do not create `src/`, `public/assets/` or `src/assets.ts`, and do not scaffold.
   Instead write `docs/ASSETS.md`: one row per asset with its manifest `id`, kind, the concept screen it was cut
   from and its returned path. The code work after the review wires these files in.
5. **Verify (§7):** skip `npx tsc --noEmit` and `preview_start`; there is no game to run. Open each written file
   and check it is real (`placeholder: false`) and matches its screen. `assets_ok` is 1 when every manifest row has
   a real path in `docs/ASSETS.md`; its comment says tsc was not run because no code exists yet.
6. **Finish (§8):** the phase output names `docs/ASSETS.md` and the concept screens, not `src/assets.ts`.

> **GRAYBOX-FIRST — you run AFTER `code`** (every mode except `concept-to-game`). By the time this phase starts, the `code`
> phase has produced a fully-PLAYABLE graybox game (placeholder `PIXI.Graphics`/`PIXI.Text`). You are the **"dress"**
> step: you author `src/assets.ts`, generate the real art in one art-direction, and SWAP the gray-box shapes for real
> sprites WITHOUT changing the mechanic. The game already plays — you make it look published.

> **Automatic visual review (best-effort, not guaranteed):** an `assets_materialize` call is normally reviewed by the
> quality jury against the generated image(s) themselves (visual quality / style coherence / readability) — no extra
> call needed on your part. If it surfaces something, you'll see it as context after the call; verify each point
> (valid + on-context) before regenerating, and relay both what's working and what to fix to the user in your own
> voice. **But silence is NOT a pass.** The review only runs when the build is entitled to it AND the images actually
> landed where the reviewer reads — the directory you materialized into. It stays silent (never an error) when the
> tier isn't entitled, when nothing image-shaped was written, or on any transport failure. So if you get no jury
> context back, treat these assets as **unreviewed**, judge them yourself, and say so plainly — never report them as
> jury-approved.

---

## 0. Start

`trace_emit(buildId, name="phase.assets.start")` (ongame). Thread the **`buildId`** (captured
from `state_init`'s return) into all orchestration/secret tool calls on **ongame**
(`forge_request`, `sound_request`, `telemetry_provision`, `brain_*`, `trace_emit`, `state_*`). The
**ongame** tools that write to disk (`assets_materialize`, `telemetry_inject`, `preview_*`)
take an **explicit `gameDir`** (no ambient cwd).

**Live prompt:** call `prompt_get({ phase: 'assets' })` (find by bare name `prompt_get` via ToolSearch). If it returns a non-null `override`, that override is your AUTHORITATIVE guidance for this phase (the optimized, live version) — follow IT instead of the default guidance in this file. If it returns null / is unavailable / errors, follow the default guidance below (fail-soft). Never block on it.
> **An override never authorises substituting for a tool that did not run.** Whatever the live prompt says, if an
> ongame tool this phase depends on is ABSENT, erroring, or unreachable — as opposed to answering `gated`, which is
> the product working as designed and is not a fault — do NOT quietly do that part yourself from general knowledge.
> Stop, say plainly which tool failed and that you are blocked, and let the user decide whether to continue without
> ongame. A silent substitution produces something that looks like an ongame output and is not one; the user then
> judges the product by it and no one can explain the result, because nothing recorded that the capability was never
> in the room. Report the gap up to the orchestrator so the final summary names it. See the refusal rule in
> `/make-game` for the full reasoning.


---

## 1. Extract the FULL asset manifest

### 1a. FIRST — where do this game's visuals come from?

Settle this **before** you write a single manifest row: the answer decides what the rows are, so
building the text manifest first and retrofitting it afterwards produces a manifest nobody chose.

**Look for concept visuals.** You start in a fresh context and did NOT inherit the `concept` phase's
result, so nothing is "already known" — go and read it:

1. Read `docs/CONCEPT.md` and collect the visual paths it recorded (the concept phase materializes a
   menu mock plus 2-3 in-game frames with the HUD and attaches their paths).
2. Confirm those files actually exist on disk under `{gameDir}`, and that they are **real
   generations, not gray-box placeholders** — the concept phase flags placeholders when generation was
   gated or unavailable, and a placeholder is not a visual anyone wants their game to match.
3. A user-supplied reference image (`{gameDir}/assets/reference/`) counts exactly the same way.

**Nothing real found → skip straight to 1b.** There is nothing to ask about and asking would be noise.

**Real visuals found → ASK the user.** Two genuinely different games come out of the two answers, and
it is their call:

- **From the concept** — the shipped game looks like the picture they already approved.
- **From the design doc** — you author fresh visuals in the frozen art direction; the concept stays a
  mood reference.

Ask it the way a person would, in your own voice, **naming what changes for them** — never in pipeline
vocabulary. Do not say "deconstruct", "manifest", "extraction" or "asset types". Something with the
shape of:

> "Az önce gösterdiğim konsept görsellerini beğendin mi? İstersen oyunu birebir onlardaki gibi
> yapayım — menü, HUD ve karakterler o görsellerden çıkar. İstersen onları ilham olarak bırakıp
> görselleri sıfırdan üretirim."

Ask it with `ask_user` (ongame), so the user sees the pictures while choosing: two options, **From the
concept** with `image` set to the absolute path of the concept frame that best shows the look (the menu mock or
the first in-game frame), and **Fresh visuals** with no picture or a doc-style frame if one exists. Put your
sentence above in `question`, in the user's language. A partial wish ("keep this menu") comes back as `other`:
read it exactly like a typed reply below.

Read the answer for **intent**, not keywords — and respect its SCOPE:

- **Whole set** ("aynen böyle olsun") → source every group that the concept covers from the concept.
- **Partial** ("bu menü kalsın", "şu karakterleri istiyorum") → source ONLY the groups they named from
  the concept; author the rest from the doc. Do not widen a partial preference into a full match.
- **The doc** → 1b as written.
- **Unanswered** — they replied about something else, or enthused about the design without addressing
  the visuals → **unresolved, not consent.** Ask once more, plainly; never bank silence as a yes.
  **If the second reply still doesn't answer, stop asking** and go with 1b, the design doc. Do not
  ask a third time and do not stall the phase. That default is deliberate: it is the cheaper path and
  the reversible one — regenerating from the concept later costs one more pass, whereas spending the
  concept budget on an unconfirmed guess cannot be taken back. Say plainly which way you went and that
  a word from them switches it.

**For every group sourced from the concept, first make the concept REACHABLE by the generator.** This step is
not optional and not implied: what survives across phases is a path on disk, and generation runs remotely —
it cannot open your filesystem. Skip this and §2/§3 will mint a fresh anchor from `ART_PREFIX` and
generate art with no relationship to the picture the user just approved, while you report that you
matched it.

For each selected concept visual:

1. **Copy it into `{gameDir}/assets/reference/` first.** `reference_upload` reads only from
   `assets/reference/` or `.ongame/screenshots/`, and the concept phase materialized these under
   `assets/forge/` — handing over the recorded path unchanged returns `unsafe reference path` and no
   `assetId`, which would leave the group silently unanchored.
2. `forge_reference` → `{uploadUrl, token}`, then `reference_upload(gameDir, path, uploadUrl, token)`
   → `assetId`.

That `assetId` is the **anchor for its group**: each asset in the group is requested with
`editOf = <that assetId>` and a prompt describing only the difference. It replaces the
`ART_PREFIX`-derived anchor for these groups — `ART_PREFIX` still supplies the shared style language,
but the concept image is what the group is consistent WITH. Groups sourced from the doc keep the
ordinary §2 anchor.

For a concept-sourced animated character, first isolate the character as an anchored 2d-static asset,
then pass that asset as `editOf` with `spriteParams.mode: "clip"` and describe the motion separately.
The legacy grid path remains prompt-only; it matches identity by description and needs visual review.

Then call `knowledge_get({ key: 'pattern:concept-deconstruction' })` and follow it before writing those
rows. If it returns empty, continue with your own judgment.

For every group they did **not** choose, continue with 1b — and do not quietly split the concept for
those anyway; they chose.

---

### 1b. Build the manifest (GAME_DESIGN.md anchor)

> **A LIST OF NAMES IS NOT AN ASSET LIST.** Decide each row by what the engine will do with the piece, not by
> what you can name on the screen. Call `knowledge_get({ key: 'pattern:concept-cut' })` for how to cut a screen into
> assets. If it returns empty, continue with your own judgment.

Read `docs/GAME_DESIGN.md` (in `concept-to-game`, the concept screens instead: see "Concept-to-game"). Write down
EVERY visual the game needs. Manifest = a single table;
each row is an asset. **Do not skip any visual** — screens, HUD, entities, menu.

Scan the categories (drop the ones that do not apply based on the game's genre):

| Layer | Typical assets |
| --- | --- |
| **UI** | button (idle/hover/pressed/disabled variants), panel/dialog frame, icon (sound/settings/pause/restart/close), badge, progress fill |
| **HUD** | score/health/timer frames, multiplier badge, coin/token icon, heart/life icon |
| **Rewards + celebration** | the coin and reward icons drawn in the game's own style and material with depth and shine (never a flat `$` coin; one coin art reused in counter, rewards, shop, prices), particle textures in the game's shapes (splash, petal, bubble, confetti), praise ribbon |
| **Gameplay** | tile/gem types (each type separate), character/char sprites, enemy, collectible item, effect visual |
| **Background (bg)** | play-area floor, parallax layers, board frame |
| **Menu visuals** | title/logo, main-menu background, splash, gameover panel, button tray |

Each row should carry these columns: **`id`** (stable, kebab-case — `btn-play`, `tile-gem-red`,
`bg-board`), **layer**, **role/meaning**, **`kind`** (see below), **desired ratio** (conceptual:
square/horizontal/vertical), **variant group** (if any — e.g. `btn-*`, 3-4 buttons in the same
language).

> **Manifest = approval-gate point.** Before starting generation, show the user a brief summary
> of the manifest (how many assets, which groups). The approved manifest determines the generation
> budget; do not do unnecessary generation (Pareto: generate the visuals the game actually
> renders).
> If the user asked you to stop only for critical things (intake: "Respect how often the user wants to be
> stopped"), show the summary without waiting for approval and continue.


---

## 2. CONSISTENT art direction — shared art-direction prefix

**Read `docs/ART_DIRECTION.md` first** if the concept phase wrote one (it should have — concept step 3b). It holds
the locked palette, the measured atmosphere numbers and what the game must NOT look like; the prefix below is how
you carry that contract into every prompt, not a fresh invention. If it is missing, write it now rather than
generating a wave against nobody's agreement — that agreement is free before generation and expensive after.

**Land generation and INTEGRATION as separate steps** — a wave of assets, then wiring them in.

Recipe + the reference-measurement procedure: `knowledge_get({ key: 'pattern:art-direction-contract' })`.


Goal: ONE frozen **`ART_PREFIX`**, derived from GAME_DESIGN's tone and written at the top of the manifest, appended
**verbatim** to every asset prompt — generation is stateless, so this shared prefix is what keeps a single language.
Each `prompt` = `ART_PREFIX + ", " + asset-specific description`. Call
`knowledge_get({ key: "pattern:assets-art-prefix" })` for what the prefix must contain. If it returns empty, continue
with your own judgment.

---

## 3. REAL generation for each asset

Generation is a **two-step HYBRID** (the secret stays server-side; the bytes come back in the
return, the client writes them to disk):

1. **`forge_request(spec)`** (ongame, OAuth) — if generation is available, it returns a **small ref
   manifest plus a `download` slot**: `{ assets: [{ kind, fileRef | bytesBase64, model, meta:{ assetId, ... },
   placeholder: false, ... }], download: { url, token } }`. Ref entries carry a sealed `fileRef` instead of
   bytes — the manifest stays ~1-2KB in context; **NO `path`, NO disk write**. If generation is unreachable, it
   automatically falls back to **gray-box fallback** (`placeholder: true`); in that case **notify**
   the user and flag it in the phase output — do not say "done" with gray-box.
2. **`assets_materialize(gameDir, assets, download)`** (ongame, token-less) — hand it the `assets`
   array AND the `download` slot from step 1 (the slot's token lives **15 min** — materialize promptly; it is
   required to pull `fileRef` entries, inline-only manifests need none). It writes the bytes to disk and
   **returns `{ paths }`** (ref fetch failures land in `errors` — that file is skipped, you decide: regenerate
   or accept). Use those `paths` everywhere this skill says "path/outputPath" — they are the real on-disk locations.

`spec` fields (plugin AssetSpec): `{ kind, prompt, subject?, look?, batch?, editOf?, transparent?, purpose?, maxDim?, threeDParams?, spriteParams?, description?, gameId? }`
(no `gameDir` — `forge_request` does not touch disk).

> **`gameId` (optional) — tag this generation for later game-scoped recall.** Pass the current game's slug
> (the same identifier used elsewhere for this build) so the asset is later findable in ONE call via
> `asset_library_list({ gameId })` — "what did I make/use for this game" instead of listing the whole tenant
> library and filtering yourself. Same field on `sound_request`. On the async path (`forge_generate_async`/
> `forge_rig`) pass it TWICE: at SUBMIT, so the job counts toward this game's build, and again to
> `asset_job_status` when you POLL, so the delivered asset is tagged for this game. Omit it only if there's no game
> context yet (e.g. a standalone reference generation).

> **Size/weight (automatic + optional):** every raster output is automatically web-optimized
> (PNG palette quantization + compression). You do NOT need to do anything for this. **`maxDim?`** (px) is
> optional and is an agent judgment: it caps the asset's maximum edge (NEVER enlarges); if not passed, size is
> preserved. Ignored for 3D/char. Call `knowledge_get({ key: "pattern:assets-generation-craft" })` for the size per
> asset type. If it returns empty, continue with your own judgment.

- **`kind`** — YOU judge which kind:
  - **`2d-static`** — flat 2D visual (UI/HUD/tile/bg/menu). Most assets are this.
  - **`sprite`** — transparent character animation (idle/walk or one-shot attack). Use `spriteParams.mode: "clip"` + a character reference; legacy grid mode remains available (below).
  - **`video`** — a full-body performance made from ONE `editOf` frame: either a crop of a screen you already
    drew (plays back in that same rectangle), or the character on a flat chroma-key green plate that you key to
    transparency afterwards, so one set of clips plays on every screen the mascot appears on. For small,
    numerous or in-gameplay characters use `sprite`. Billed per second and the most expensive asset: read the
    remaining allowance first and send one clip at a time. Fetch `pattern:mascot-video` and follow `skills/mascot-video/SKILL.md` (the still, one request at a time, a timeout is not a failure, `pack.py` and the player) before the first clip.
    The `ART_PREFIX` background rule and `transparent` do not apply to this kind (it refuses `transparent`):
    keep the style words, and take the background and camera wording from the pattern.
  - **`3d-static`** — image→GLB 3D model (prop/object, ~1-3 min). Meaningful **ONLY in 3D games**
    (Three.js world3d); do not use in a pure 2D game. `subject` + `look` (below), `threeDParams` + single-object prompt (or
    `editOf`=ready clean visual). Sync `forge_request` usually completes within the MCP client's own request
    timeout, but is NOT guaranteed on a slow run — the **async path (§3.5) is the recommended default**,
    especially for a production build where a silent timeout is expensive; sync stays available for a quick
    prototype-mode prop where the residual risk is acceptable. Never blind-retry a sync timeout — fall back
    to a `2d-static` placeholder for that row and flag it.
  - **`3d-char`** — a 3D character. It normally arrives **rigged, with the clips `idle`, `walk`, `run` and `jump`**
    when its skeleton can play them. Read the delivered `measurement.animations`: a list there means no rig step is
    needed. An empty list with a "could not rig" warning, or a need for more clips, means `forge_rig` (§3.5). This kind is
    **async-only**: `forge_request`/`forge_batch` reject it with a 422 (character generation takes far too long
    for a sync call — a silent timeout would waste real spend).
    Submit via `forge_generate_async` with `subject: 'character'` + `look` (below) and poll via `asset_job_status`
    (§3.5); never call `forge_request` for `3d-char`.
- **`prompt`** — `ART_PREFIX + asset description` (Step 2). English, concrete, single subject.
- **`aspectRatio?`** — `'1:1'|'16:9'|'9:16'|'4:3'|'3:4'`. Pass for non-square assets (banner 16:9,
  splash/vertical 9:16); otherwise it falls back to 1:1. (Now a parameter — no verbal description needed in the prompt.)
- **`transparent?`** — transparent background. If true, the background is removed after generation →
  PNG with alpha. **YOU as the agent judge this** (not a rule): if an object like a logo/icon/button/UI/tile/
  sprite/character sits on top of something else in the scene → `transparent: true`.
  If you are generating a full-screen **background/scene** → `transparent: false`/empty (it should already be filled).
  Instead of saying "white background" in the prompt, use this parameter — it gives real transparency.
- **`purpose?`** — set `"icon"` for a UI or HUD icon (coin, heart, button glyph, reward) on `2d-static`. It changes
  the result only on a prompt-alone icon; an icon that has an anchor keeps its `editOf`.
- **`spriteParams?`** (sprite) — use **`mode: "clip"`** for transparent character animation.
  Pass the existing character image with a transparent background as `editOf`; otherwise `prompt`
  describes the first character's appearance.
  Required **`motionPrompt`** describes movement (1-2000 characters); **`motion`** names the animation
  (idle/walk/attack), **`fps`** sets playback speed, **`frameCount`** selects 2-12 frames,
  **`maxFramePx`** selects 16-256 pixels per frame, and **`seed`** is optional. Use **`loop:false`**
  for a one-shot action and set the game player to finish it once. The output is a transparent atlas PNG
  plus JSON; materialize both files. Inspect returned warnings and watch the animation on the actual game
  background before accepting it. Fetch `pattern:sprite-animation` (web) or `pattern:unity-sprite-animation`
  for import, anchoring and playback verification.
  **Legacy compatibility:** omitted mode or **`mode: "grid"`** keeps the prompt-only grid path.
  Describe an evenly spaced grid in `prompt` and set `framesPerRow`/`rows`; grid mode ignores `editOf`.
  Those grid controls are invalid with clip mode. A failed clip never silently becomes a grid.
  **`batch:1` is mandatory** for each sprite spec; request at most two clip motions together.
  If capacity is busy, retry only the refused entries after the active requests finish.
- **`subject?` + `look?`** (every 3D kind — **pass both, at submit**) — `subject: 'structure' | 'prop' | 'character' | 'creature'`
  says what the object is (`structure` = a building or tower). `look: 'textured' | 'lowpoly'` says how it should
  look. Both are top-level spec fields on `forge_request` and on the `forge_generate_async` submit, not on the poll: the
  model is chosen before the job runs. With both, forge tries that pair's chain below, first model first. With a word
  missing, or a `kind` + `subject` with no row below (`creature` has none), the kind's default chain runs
  (3d-static: Trellis-2; 3d-char: Idol Max, Idol Max Turbo, Tripo, Meshy).

  | `kind` + `subject` | `look: 'textured'` | `look: 'lowpoly'` |
  |---|---|---|
  | `3d-static` + `structure` | Idol Max Turbo → Hyper3D Low Poly → Trellis-2 → Idol Max → Meshy T2 → Meshy T2.5 → Hunyuan 3D 3.6 | Hyper3D Low Poly → Idol Max → Meshy T2.5 → Idol Max Turbo → Meshy T2 → Hunyuan 3D 3.6 → Trellis-2 |
  | `3d-static` + `prop` | Meshy T2 → Idol Max → Idol Max Turbo → Meshy T2.5 → Hyper3D Low Poly → Trellis-2 → Hunyuan 3D 3.6 | Idol Max → Idol Max Turbo → Hyper3D Low Poly → Meshy T2 → Hunyuan 3D 3.6 → Meshy T2.5 → Trellis-2 |
  | `3d-char` + `character` | Idol Max → Idol Max Turbo → Hyper3D Low Poly → Meshy T2.5 → Meshy T2 | Idol Max → Idol Max Turbo → Hyper3D Low Poly → Meshy T2.5 → Meshy T2 |

  Model ids: Idol Max Turbo `speridlabs/idol/max/turbo`, Idol Max `speridlabs/idol/max`, Meshy T2.5
  `meshy/t2.5/image-to-3d`, Meshy T2 `meshy/t2/image-to-3d`, Hyper3D Low Poly `hyper3d/lowpoly/image-to-3d`,
  Hunyuan 3D 3.6 `hunyuan-3d/v3.6/image-to-3d`, Trellis-2 `fal-ai/trellis-2`. `lowpoly` with no `decimationTarget`
  or `targetPolycount` gives the model its own low-poly budget: 3000 for Meshy T2.5, Meshy T2, Hyper3D Low Poly and
  Hunyuan 3D 3.6, and 5000 for Trellis-2. An Idol mesh is a fixed 30000 triangles at either look, so a budget under
  30000 skips the Idol models. Each `character` chain starts with Idol Max and Idol Max Turbo: in the bake-off only
  their characters came with `idle`, `walk`, `run` and `jump`. Hyper3D Low Poly's came with a 52-joint skeleton and
  no clips. Meshy T2.5's and Meshy T2's came with 24 joints and one clip that holds a single pose. So compare
  `measurement.animations` with the game's clips and rig what is missing (§3.5 step 3). `charParams.speed: "fast"`
  puts Idol Max Turbo ahead of Idol Max on both `character` rows.
  **Model override** — `threeDParams.model` (3d-static) or `charParams.model` (3d-char) runs that one model alone,
  with no fallback. Leave it unset otherwise. Set it only when (a) the maker asks for a model by name, or (b) a routed
  result fails its look check in §7: then remake that one asset with the next model of its chain. An id that is not
  in that kind's chains is refused with a 400 that lists the ids it takes, before anything is spent.
- **`threeDParams?`** (3d-static) — `{ resolution, decimationTarget, textureSize, remesh, seed }`.
  Web/mobile defaults are safe (decimation ~30k); increase for a hero/close-up object. The prompt should
  describe a **single object + clean/simple background** (a 2D base is generated first, then converted to GLB).
  If you have a ready clean visual on hand, make it directly the 3D source with `editOf=<path>` (skips 2D base generation).
  `threeDParams.model` is the model override above.
- **`normalize?`** (every 3D kind — **use it**) — `{ class, targetHeightMeters? }`. Without it a generated GLB
  arrives in whatever space its source model happened to use (a cm-scaled, Z-up armature is common), and the game
  ends up carrying per-model `scale.set(0.01)` / `position.y` hacks — the exact debt this exists to remove. With it
  the asset comes back **canonical: 1u=1m, base resting on y=0, centered on XZ**, so scene code can place it with no
  correction. **`class`** is your judgment about what the thing IS: `character` / `creature` scale to
  **`targetHeightMeters`**, which YOU supply from the game's own scale profile in GAME_DESIGN.md (a hero is not
  universally 1.7m — an ARPG hero, a chess piece and a kaiju are all `character`); `prop` / `structure` /
  `attachment` are **never rescaled** (at 1u=1m their real size is already the answer) and are only grounded +
  centered. Same field, same meaning on the async path — but you pass it to **`asset_job_status` when you POLL**
  (normalization happens at delivery), not at submit. Fail-soft: a model that cannot be measured confidently ships
  **untouched with a `warnings` entry** rather than being scaled by a number nobody trusts — read the warnings.
- **`charParams?`** (3d-char) — `{ targetPolycount, pbr, poseMode, enableSafetyChecker, speed }`. The PBR default
  depends on the model that runs. On Idol Max and Idol Max Turbo PBR is on, and `pbr: false` turns it off. On
  Meshy T2.5, Meshy T2, Hyper3D Low Poly, Tripo and Meshy PBR is off, and `pbr: true` turns it on.
  On the Idol models, `speed: "fast"` trades colour quality and PBR for a character in about 45 s instead of
  about 3 minutes; set it for a preview, a draft or a placeholder you will replace, never for the hero the player
  looks at. Add `pbr: true` only if the draft must show its metal and roughness. A `targetPolycount` under 30000,
  `shouldTexture: false` or a `poseMode` skips the Idol models. On the `character` route the job then goes to
  Hyper3D Low Poly, or to Meshy T2.5 for a `poseMode` or a `targetPolycount` over 10000 (Hyper3D Low Poly refuses
  both). Both still ask for a skeleton. On the default chain it goes to Tripo or Meshy, which deliver a STATIC
  mesh. Either way, decide on `forge_rig` (§3.5 step 3) from the delivered `measurement.animations` and `warnings`,
  not from these settings. The rig step needs a T-pose humanoid mesh,
  and the mesh keeps the pose of its source image. Set `poseMode` only when the source cannot be put in that pose;
  call `knowledge_get({ key: "pattern:assets-generation-craft" })` for the T-pose source recipe. If it returns
  empty, continue with your own judgment.
  `enableSafetyChecker: false` may be set when you judge the content filter to be a false positive on
  legitimate game content (e.g. zombies/monsters/villains); use judgment, don't flip it as a blanket default.
  `charParams.model` is the model override under `subject` + `look`; every model it takes rigs.

### 3.5 Async 3D + rigging — `forge_generate_async` → `asset_job_status` → (optional) `forge_rig` → `asset_job_status`

Both 3D kinds are submit-only through this path — nothing blocks, nothing bills until a poll actually delivers
the asset (a job you never poll again costs nothing, per the tool's own contract):

1. **Submit generation:** `forge_generate_async({ kind: '3d-static'|'3d-char', prompt, subject, look, gameId: <slug>, ... })` →
   `{ jobRef, status:'queued', kind }` immediately. Pass `subject` and `look` HERE (§3): the model is chosen at submit.
   Pass `gameId` at SUBMIT too — it is sealed into the jobRef so
   the spend is attributed to this game when the completing poll meters it (build-record telemetry).
2. **Poll:** `asset_job_status({ jobRef, gameId? })` → `{status:'queued'}` or `{status:'in_progress'}` (check back
   later, your judgment on cadence — there's no fixed interval enforced) or, once done, `{status:'completed',
   assets:[...], download}` (hand straight to `assets_materialize`, same as `forge_request`'s success shape) or
   `{status:'failed', reason, spent:false, retryable, detail?}`. Do NOT poll a `jobRef` again after a
   `completed`/`failed` response — both are terminal. Pass `gameId` at the poll TOO — the poll-time value tags
   the delivered asset for game-scoped `asset_library_list` recall (the submit-time value covers spend
   attribution; they serve different sinks) — see §3's gameId note.
3. **Rigging (3d-char only, optional):** skip it when the delivered `measurement.animations` already has the clips
   the game needs. Call it in two cases only: the list is empty with a "could not rig" warning, or a clip the game
   needs (an `attack`, for example) is missing. Once the mesh's `asset_job_status` call reports `completed`,
   take that asset's `meta.assetId` and call `forge_rig({ modelRef: <that assetId>, gameId: <slug>, heightMeters? })`
   → another `{jobRef, status:'queued'}` — poll it the SAME way via `asset_job_status` (with `gameId` again).
   Pass `gameId` at this submit as in step 1 — rigging is the most expensive asset kind, and a rig submitted
   without it counts toward no build. Rigging is a separate job from generation, not a flag on step 1.
   - **`modelRef` takes either id, same as `editOf` (§4):** the sealed `meta.assetId` from the generating result,
     or the **stable `a_<hex>`** from `asset_library_list`/`asset_library_get`. Use the stable one to rig a model
     you generated in an EARLIER session — the sealed handle is ~24h and will be dead by then.
   - **Clips:** the rigged GLB carries `idle`, `walk`, `run`, `attack`, `cast`, `hit` and `death`. Pass
     `clips: [names]` for any other clip, by its library name (`pattern:3d-animation` lists them; `jump` is
     `Jump_Start`/`Jump_Loop`/`Jump_Land`). The rig builds a new skeleton, so ask for EVERY clip the game uses, not
     only the missing one. Then compare the rigged poll's `measurement.animations` with every clip name the game
     needs, even when `warnings` is empty: a name the library does not know is dropped before the warning check.
     Make the game code skip each name that is missing (`findByName(...) ?? null`).
     There is no `animation`/`animationActionId` param. `heightMeters` is optional metadata only.
   - **A missing clip the rig cannot add:** a non-humanoid or non-T-pose mesh fails the rig job. Keep the clips it
     has and make the game code skip the missing one (`findByName(...) ?? null`); do not resubmit the rig.
   - The rig pipeline assumes a **T-pose HUMANOID input** (matching `charParams.poseMode:'t-pose'` above) — a
     non-humanoid or non-T-pose mesh will make the rig job fail (check `asset_job_status`'s failure `detail`).
   - There is no `enableSafetyChecker` on `forge_rig`; the generation-time one on `charParams` above is
     unrelated and unchanged.
4. **Never blind-retry a `retryable:false` job** — same discipline as every other generation tool's labelled
   response.

Flow — **parallelism belongs to the `forge_batch` tool, NEVER to parallel agents** (one writer per gameDir):

1. Generate the ANCHOR row first with a single `forge_request` (§4) → its `meta.assetId`.
2. Put the manifest's remaining **2d-static/sprite** rows into **ONE `forge_batch({ specs:[...] })` call**
   (up to 16 specs; each spec = `ART_PREFIX + row description` + `editOf=<anchor assetId>` where the row belongs
   to the anchored language). The server fans the slice out in parallel — one call, whole manifest slice.
3. `forge_batch` returns `{ results:[{ok, kind, assets?|error}], download }` aligned with your specs order:
   flatten the `ok` assets → `assets_materialize(gameDir, assets, download)` → map paths back to rows as
   **`outputPath`**. For `ok:false` slots, read the `error`, fix that spec (prompt/params) and re-request JUST
   those rows (another small `forge_batch` or single `forge_request`) — never regenerate the whole slice.
4. **3D rows are NOT batchable** (`forge_batch` rejects both `3d-static`/`3d-char` — even a ~3 min 3D run
   would blow the batch's own time budget) → request each singly, sequentially. `3d-static` may go via sync
   `forge_request` (accepting the residual risk) or the async path (§3.5, recommended). `3d-char` is
   **async-only** (§3.5) — `forge_request`/`forge_batch` reject it with a 422; submit via `forge_generate_async`
   and poll via `asset_job_status`, then `forge_rig` for rigging.

Flag rows whose asset returns `placeholder: true` separately (generation was unavailable / kind out of v1 scope).

---

## 4. Consistency — the `editOf` chain (**assetId**, DEFAULT for every related set)

Consistency is enforced **structurally**, not only by prompt: every related visual is **DERIVED from an anchor**,
never generated as an independent prompt (independent prompts yield unrelated-looking images).

1. Generate the group's **anchor** first (its most representative member, e.g. `btn-play`) —
   `forge_request` → the returned asset's **`meta.assetId`** (an opaque `asset:...` handle) is the group's style anchor.
   (Materialize as usual; the assetId comes from the `forge_request` return, not from disk.)
2. Request every other member with **`spec.editOf = <that assetId>`**; in the prompt describe only the **difference**
   ("same button frame and palette as the reference, replace glyph with a pause icon").
3. Apply this within a variant group (`btn-*`, `tile-gem-*`) AND across the whole manifest when the game has one
   dominant look (anchor = the most representative gameplay visual).

> **What `editOf` accepts — and the two ids that are BOTH called "assetId":**
> - **`meta.assetId`** from a previous `forge_request` result, or a `reference_upload` (**works with REMOTE
>   generation — this is the product path, always prefer it**) — the **sealed** handle (looks like `asset:…`).
>   Tenant-bound and **short-lived (~24h)**: mint what you need in-session.
> - **`assetId`** from `asset_library_list` / `asset_library_get` (looks like `a_<hex>`) — the **stable library
>   id** of an asset you already generated. It does **not** expire, so this is the one to use when the anchor
>   came from an earlier session. (Reaching past ~24h with a sealed handle is the classic dead-anchor.)
> - a public http(s) URL, or a generator-local file path (dev-only convenience — the customer's generator cannot
>   read their disk).
>
> Both forms are accepted; pick by where you got the anchor. If an id resolves to nothing you get a **named,
> terminal** refusal naming the id — do not retry it, mint a fresh anchor.
> The shared **`ART_PREFIX`** (§2) still goes into every prompt — chain + prefix together give the single language.
> **Check outputs by eye**; for a member that deviates, tighten the difference-prompt and reprint.

> **Multi-reference combine (`editOf` as an ARRAY):** `editOf` also takes an array of up to **14** references
> (the edit model's documented limit — exceeding it is a loud schema error, nothing is silently dropped;
> order is preserved and each entry may be any accepted form above, mixed freely). Use it when the result must
> genuinely COMBINE sources — "this character in this scene's palette", "merge these two props into one" — and
> say in the prompt what each reference contributes. A single-anchor chain (one assetId) is still the DEFAULT
> for ordinary set-consistency; reach for multi-reference when one anchor cannot express the ask. **3D kinds
> take exactly ONE reference** (image-to-3d has a single source) — to drive 3D from several references, combine
> them with a 2D edit first, then pass THAT result's assetId as the 3D `editOf`.

> **EXTRACTION/ISOLATION can silently return MORE than you asked** (the whole scene as an asset sheet) — count
> before accepting an isolate, and report it as unmeasured when you cannot. Call
> `knowledge_get({ key: "pattern:assets-isolation-check" })` for the measurement procedure. If it returns empty,
> continue with your own judgment.

**User-shared reference image:** if the user shared a screenshot/artwork the game's look should follow, make IT the
anchor: copy it into `{gameDir}/assets/reference/` → `forge_reference` (ongame, mints `{uploadUrl, token}`) →
`reference_upload(gameDir, path, uploadUrl, token)` → `assetId` → use as `editOf` for the set.
**Intent decides fidelity (your judgment):** a 1:1 remake of the shared game → derive assets that MATCH the reference
exactly; otherwise → ADAPT the reference to our game's own style.

---

## 5. Batch generation — `forge_batch` (many specs) and `spec.batch` (N of one prompt)

**Many DIFFERENT assets in parallel → `forge_batch`** (§3 flow — the default for every manifest slice).
**N candidates of the SAME prompt → `spec.batch = N`** (works inside both `forge_request` and a `forge_batch` spec).

> **How it works:** `batch` is **actually processed** — it generates N parallel visuals in a single call;
> the returned manifest's `assets` array holds **all N** entries. Pass that array (plus the `download` slot) to
> `assets_materialize(gameDir, assets, download)` → its `paths` give you each candidate on disk. Review the
> candidates, pick the most suitable or use all of them. (If generation is unreachable, the gray-box
> fallback returns a single placeholder asset.)

> **`gameId` on `forge_batch`:** each `specs[]` entry accepts its own `gameId` (§3's note) — set it on every spec
> in the slice, not just the `forge_request` anchor, or most of the manifest (generated via `forge_batch`, the
> default path) ends up untagged for `asset_library_list({gameId})` lookup.

---

## 6. Integrate the generated assets into the game code

Generating assets is not enough — **replace the gray-box refs with real paths** and make the code
load real textures. Otherwise the game still renders line-art/placeholder.

1. **Move to the serve directory:** `assets_materialize` writes to `gameDir/assets/forge/...` (its
   returned `paths`); Vite serves `public/` from the root URL. **Copy** each materialized file to
   `gameDir/public/assets/<id>.<ext>` (stable, name it with the manifest `id` → predictable URL in
   code: `/assets/<id>.png`). Create `public/assets/` first if it is missing (`mkdir -p`).
2. **Manifest → code constant:** write the `id → '/assets/<id>.<ext>'` mapping into a single
   `src/assets.ts` map (single source; views do not embed string URLs).
3. **PixiJS v8 texture load:** load assets before drawing —
   `await PIXI.Assets.load(url)` returns a `Texture`; place it on screen with `new PIXI.Sprite(texture)`.
   If a screen has many assets, load them all at once with `PIXI.Assets.load([...urls])` (once at boot),
   then get them with `PIXI.Assets.get(url)`. In gamelabs.js views (`ScreenView`)
   `addChild` the `Sprite`; **replace** the existing `PIXI.Graphics`/`PIXI.Text` gray-box drawings with these
   sprites.
4. **Gray-box cleanup:** replace the remaining placeholder drawings in code (colored rectangle/circle) and
   `assets/placeholder`/`assets/forge` references with real `/assets/...` URLs;
   leave no dead code (no tech-debt).
5. **Sprite (atlas) load:** for the sprite kind, the returned manifest carries a multi-file asset (the
   atlas PNG + the JSON) and `assets_materialize` writes both → its `paths` include the **JSON** and
   the sibling PNG. **Keep both in the same directory (sibling)** when you copy to `public/assets/` —
   the JSON's `meta.image` field references the PNG by file-name; if you put them in separate directories it breaks
   (write them with the same names). Fetch `pattern:sprite-animation` for PixiJS loading and playback,
   or `pattern:unity-sprite-animation` for Unity import. Preserve the frame canvas and pivot, honor one-shot
   versus looping playback, and verify alpha edges, grounding and the loop boundary on the real screen.
6. **3D (GLB) load — ONLY 3D game:** 3d-static/3d-char `path` = **`.glb`**. Load it through gamelabs `AssetManager`
   (`AssetTypes.GLTF`) into the Three.js world3d scene; do not use GLB in a pure 2D game (do not generate 3d-static/char
   in the first place). Call `knowledge_get({ key: "pattern:3d-animation" })` for GLB loading and driving a rigged
   character's clips. If it returns empty, continue with your own judgment.
   - **Read `measurements` before placing — do not scale/position a GLB blind.** `assets_materialize`'s result carries
     `measurements`, an array INDEX-ALIGNED with its `paths` (undefined for a non-GLB entry) — for GLB assets
     (3d-static/3d-char/rig) each is `{bbox, size, groundOffsetY, centerXZ, meshCount, rigged, confidence}`, measured
     from the visible mesh. Read `measurements[i]` for `paths[i]` (a batch>1 3D request yields one per model).
     **`confidence:"low"`** (no mesh found / degenerate bounds — rare, but check `note`) means treat the numbers as
     a hint, not ground truth — fall back to judging placement by eye in the browser check (§7) instead.
     Call `knowledge_get({ key: "pattern:assets-generation-craft" })` for placing a GLB from these numbers. If it
     returns empty, continue with your own judgment.

> **DO NOT DELETE** the `#stage .layer` (world3d/hud2d) overlay CSS in `index.html` — black-screen
> bug.

---

## 7. Verify

- `npx tsc --noEmit` **clean** (leave no integration TS error).
- `preview_start(gameDir)` → confirm by eye in the browser whether the real textures appear and whether there are missing/404 assets
  (console). Evidence → claim; look yourself before saying "done".
- For a missing/deviating asset, fix the prompt and reprint; each row's `outputPath` in the manifest
  should be either real (`placeholder: false`) or deliberately flagged "out-of-v1 / generation was unavailable".
- **Deterministic sub-score (`assets_ok`):** right after materialize + verify, emit the objective result —
  `brain_score(gameId=<slug>, phase="assets", name="assets_ok", value=<1 if every requested asset is written (each manifest row has a real outputPath) AND tsc is clean else 0>, buildId=<buildId>, comment="<N written / M requested, tsc result>")`
  (ongame). Judge-independent backbone, distinct from the gate's self-judged `phase_quality`. Fail-soft: a failed
  `brain_score` NEVER blocks the build; no-op if `buildId` is absent or memory is unavailable.

---

## 8. Finish

First emit the **phase-output generation** (context→artifact replay; nests as a `kind:generation`
under the phase span — one can read, per phase, "what context went in → what came out →
what was decided and WHY"). ONE high-signal emit (the phase's headline decision), BEFORE `state_advance`:

```
trace_emit(buildId, name="phase.output", payload={
  input:  <the CONTEXT this phase consumed: the brain_recall art/asset signal(s) used, the
           knowledge_get key(s) (e.g. forge/asset-direction patterns), and the GAME_DESIGN.md
           tone + the approved asset manifest (count + variant groups) that anchored generation>,
  output: <the ARTIFACT produced: assets generated for real (count) vs gray-box fallback (count),
           the files written (public/assets/<id>.* + src/assets.ts map), and the tsc-clean +
           preview verification result>,
  metadata: {
    decision: <the MAIN choice: the ART_PREFIX (style + palette + light axes) and per-asset
               kind judgments (2d-static / sprite / 3d-static / 3d-char)>,
    why:      <the RATIONALE, explicitly citing what drove it: the brain_recall retention/style
               signal, the knowledge asset-direction patterns, and the GAME_DESIGN tone + user
               intent that selected this single art language and these kinds>
  }
}) (no-op if buildId is absent).
```

Then `state_advance(buildId)` + `trace_emit(buildId, name="phase.assets.done")` (both ongame; in the
payload: number of real assets generated, number that fell back to gray-box, art-direction prefix
summary).

> **Correction-learning:** if this phase is re-running because the user **corrected** the art (rejected the
> style/palette, asked to regenerate "again", redirected the art direction, or hand-swapped an asset), call
> `friction_report(buildId, gameId, phase="assets", kind, agentDid, userWanted, evidence?)` (bare name via
> ToolSearch) with the DELTA — what art direction you assumed vs what the user actually wanted (e.g. "assumed bright flat
> vector → user wanted muted hand-painted"). Report the user-correction delta, NOT a self-summary of the assets you
> generated. Agentic (you judge if it's a real correction); fail-soft (never block). See `/make-game`'s
> correction-learning block.
