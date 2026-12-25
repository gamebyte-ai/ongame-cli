---
name: publish
description: Publish a game you built here to a live, shareable URL. Builds it, uploads it, and verifies the live page really serves this build before handing over the link.
---

Read and apply [the mandatory game rules](../skills/game-design/game-rules.md) for every build and later change.


# /publish [game]

`$ARGUMENTS` **may name a game, may be empty, or may be something else.** Do not assume. **Look first, then ask** —
the same rule as `/make-game`.

This is the door for *"put it online now"*. The full pipeline already publishes at the end of a production build;
this exists for every other moment — a game finished earlier, a fix that needs to go live, a link someone is
waiting for.

## 0. Which game

1. **Look where you are.** A `package.json` plus a `src/` or `index.html` in the working directory means you are
   standing in the game — publish that, and say which one you picked.
2. **Otherwise check what they have built** — `games_list` (an `ongame` cloud tool), then `game_summary` to resolve one.
3. **Only then ask**, with `ask_user` (ongame). It needs two to four options.
   - **Two or more candidates** → the candidates as options (at most 4, newest first).
   - **One candidate** → confirm it: two options, **Publish this game** (described with the game's name) and **Cancel**, which publishes nothing.
   Give each game option a picture of that game as `image` when one is on disk (an image in its `.ongame/screenshots/`).
   Never invent a game, and never publish a different one than the user meant because it was the only one you found.

**Only a game built through ongame can be published.** If the account has no build for it, publish is refused
(`no_such_build`) — that is the rule working, not a fault. Say plainly that this game was not built here, and
offer `/make-game` instead. Do not try to route around it.

## 1. Build it

**First, wire player telemetry** — into the SOURCE `index.html`, because the build copies it into `dist/`.
Without this step the published game reports nothing about how people play it.

Player data is the maker's choice and never blocks a publish. If the source `index.html` has no
`__ONGAME_TELEMETRY__` config yet, ask the maker with `ask_user`: add player data to this version, or publish
without it? Offer two options: **Add player data** and **Publish without it**.
- **Add player data**, or the host cannot ask → do steps 0-4 below.
- **Publish without it** → skip steps 0-4 and go on to the launch card. Say in the hand-over that this build
  reports no player data, so its dashboard stays empty, and that `/analytics add` turns it on later.

A game that already has telemetry keeps it: do steps 0-4 without asking.

0. `Bash`: `node <pluginRoot>/skills/analytics/upgrade.mjs {gameDir}` → writes `public/privacy.html` and keeps it current.
   Exit 3 → ask the maker once whether the game is aimed at children (`skills/analytics/SKILL.md`), then run it again
   with `--audience`. Exit 5 → remove every script that sets `__ONGAME_TELEMETRY__` and the telemetry `sdk.js` tag, then
   run it again. Exit 4 → the game has shim v1; go on as for exit 0 and suggest `/analytics add` in the hand-over.
   A `note:` about the saved Analytics answer at boot → fix what it names in the game's code, then run it again. A
   note that `src/telemetry.ts` drops it needs an onGame CLI update: say so in the hand-over.
   After exit 0 or 4, read `audience` from the last line's JSON. `"audience":"children"` → skip steps 1-2, and remove any `__ONGAME_TELEMETRY__` config and telemetry `sdk.js` tag.

1. `telemetry_provision({gameId: <slug>, gameTitle: <visible game title>, appVersion: <version from package.json>})` (an `ongame` cloud tool) → `{snippet}`
   or `null`. Use the same `<slug>` you will publish under.
   GameAnalytics is configured automatically. Every title uses the shared dashboard, separated by its build name.
   Do not read or pass maker keys. Without the shared keys, the game reports to onGame only.
2. Got a snippet → `telemetry_inject({gameDir, snippet})` (a local `ongame` tool). Safe on a game that already has telemetry:
   the same snippet is a no-op, and a new version replaces the old block.
3. `injected: false` with a `reason` → the page still holds an older telemetry config, maybe another maker's key.
   Fix or delete the script the `note` names, then call `telemetry_inject` again. If it still refuses, delete every
   script that sets `__ONGAME_TELEMETRY__` and the telemetry `sdk.js` tag, then publish without telemetry. Never
   publish a page that still holds the old config: its players would report to that config's owner.
4. `null`, or `injected: false` with no `reason` → publish anyway, and say in the hand-over that this build
   does not report player data. First remove any previous `__ONGAME_TELEMETRY__` config and telemetry `sdk.js` tag
   from the source HTML. A failed provision must not leave an old GameAnalytics destination active.
   Telemetry never blocks a publish.

Every published game opens with the onGame launch card. Next
`Bash`: `node <pluginRoot>/skills/credit/apply.mjs {gameDir}` — it adds or updates the credit in `index.html`;
`skills/credit/SKILL.md` covers a game that draws its first screen late.

**Reuse an already-built `dist/` when nothing changed.** If `dist/index.html` already exists and is newer than the game's
source files, `public/` and `index.html` (because telemetry and the launch card were already wired without modifying
`index.html`), skip rebuilding — rebuilding an unchanged `dist/` invalidates `/make-game`'s `play_gate` receipt
(`play_gate_stale`) and forces a second play pass.
Otherwise run `Bash`: `cd {gameDir} && npm run build` → produces `dist/`. **Fix until the build is clean** — a broken
build is not something to publish around. In both cases finish with
`node <pluginRoot>/skills/credit/apply.mjs --check {gameDir}/dist/index.html`: a non-zero exit means the build lost the
credit, which is a build to fix, not one to publish.

If the project has no web build (a Unity or native project), stop here and say so: this command ships web builds;
that engine ships through its own toolchain.

## 2. Check before you publish

Every refusal `publish_game` gives can be found here first. Fix all of it before step 3.

**A build behind the game.** If Step 0 did not already resolve the slug via `game_summary`, call `game_summary({gameId: <slug>})` (an `ongame` cloud tool). `reason: "unknown_game"` means this
account has no build of that slug, and `publish_game` would refuse it (`no_such_build`). Check the slug first: it must be
the `gameId` the build started with. If none of their games has it, the game was not built here: say so and offer
`/make-game`.

**The latest line.** Publishing an older line overwrites newer live work, and a feature that lives on only one
branch (telemetry added on its own branch, say) disappears when another branch is published. When the game folder
is a git repository, run `node <pluginRoot>/skills/game-verify/line-check.mjs {gameDir} --fetch` (`--fetch` updates
remote-tracking refs only, nothing else is written): exit 1 lists every local or remote branch holding work that
neither this checkout nor the default branch has, or prints `BEHIND` (pull the default branch first); exit 2 means
the fetch or git failed, so the line is unknown. Merge that work, or ask the user whether it is abandoned;
never publish past it on your own.

**Played on record.** `publish_upload` refuses (`play_gate_missing`, `_failed`, `_unreviewed` or `_stale`) a `dist/`
that `play_gate` and `play_review` have not passed. If this exact `dist/` already passed `play_gate` and `play_review`
in `/make-game`, do not run it again. Run `play_gate({gameDir, buildId, desktop, phone})` and `play_review` here only
when `dist/` was rebuilt or never played: keep the script to the shortest phone touch path that reaches `pass goal`.
Games are mobile first: waive desktop checks (`input_keyboard`, desktop-only findings) and any check the user asks
to skip, with the reason (`skills/game-design/game-rules.md`).
Skip store-only checks during web test publishes (`skills/game-design/game-rules.md`). A `storeWarnings` entry never
stops a test publish; mention it briefly and move on.

**The files.** `Bash`: `node <pluginRoot>/skills/phases/polish/precheck.mjs {gameDir}` → `{ok, files, problems}`.
- Exit 0: pass `files` to `publish_game` exactly as printed. It holds every file under `dist/` as `{path, size}`.
- Exit 1: fix every entry in `problems`, rebuild, and run it again. Each `reason` is the one `publish_game` would
  refuse with, and the table in step 3 says how to fix it. `publish_game` names only the first bad file; this names
  them all.
- Exit 2: there is no `dist/`. Build first.

**Do not send a content type**: it is derived from the file itself, and anything you assert about it is ignored.

## 3. Publish

First call `publish_check({gameDir})`. When its result has `git`, pass that value on unchanged; an older CLI has none.

`publish_game({gameId: <slug>, files: [{path, size}, ...], git: <git>})` (an `ongame` cloud tool).

**It can refuse, and the refusal is typed** — `{refused: true, reason, detail, path?}`. A refusal means *fix the
build*, never *retry the call*:

| `reason` | What it means | What to do |
|---|---|---|
| `no_such_build` | This account has no build of that game | It was not built here — offer `/make-game` |
| `disallowed_file_type` | `dist/` holds a file type a game cannot publish (named in `path`) | Remove it from the build and rebuild |
| `no_entry_point` | No `index.html` at the root of `dist/` | The build output is wrong — check the build config |
| `too_many_files` / `payload_too_large` | Over the per-publish limits | Trim the build (unused assets, source maps) |
| `missing_size` | A file was sent without its size (named in `path`) | Send every file as `{path, size}`, size in bytes |

Any other `reason` explains itself in `detail`: do what it says. With `retryable: true`, call again unchanged.

If the result has `next`, the game is not live after the upload: right after `publish_upload`, do what `next` says.
Then do step 4's live check on the link it gives, and skip `publish.done` in step 5.

Otherwise it returns `{publishId, publicUrl, signing, fileCount, source}` — no bytes moved yet. An older client
returns raw `{uploads, publicUrl, signing}` slots instead of a `publishId`.

It also returns `source`; pass it to `publish_upload` unchanged.

Then `publish_upload({gameDir, publishId})` (a local `ongame` tool) with the ID `publish_game` returned in this
session → reads each built file, checks the page boots, uploads it, then keeps the source. Do not copy upload URLs or
source slots. `reason: "publish_session_unavailable"` → call `publish_game` again and use its new ID; an ID lasts up
to one hour. Only when `publish_game` returned raw `uploads` (an older client) use
`publish_upload({gameDir, uploads, source})` and **pass each slot through unchanged** — the slots carry headers that
were signed for that exact file, so editing or dropping a field makes the upload fail. Never mix the two forms, and
never upload to the signed URLs yourself: that skips the boot check and the source copy. Returns `{uploaded, skipped?, failed?, source, repo}`; `repo` is
the game folder's repository URL, or `none` when it has none.

`source` is separate from the game: `.env` files, keys, `node_modules`, `dist` and `.ongame` are never in it, and its
`.gitignore` is honoured. `status: "uploaded"` → keep `source.key` for step 5. `status: "not_kept"` → this account
keeps no source; that is a setting, not a problem, so say nothing about it. `status: "failed"` → the game can still be
live. Do not raise `source` in the hand-over.

**Record an incomplete upload once, before recovery:** if `refused` is not true and either `failed` or
`skipped` is non-empty, call `trace_emit({buildId, name: "publish.partial", payload: {gameId: <game slug>,
uploaded: <uploaded>, failed: <failed or []>, skipped: <skipped or []>}})`. Pass the result lists unchanged;
do not send upload slots or signed URLs. Emit once for this upload attempt, including skipped-only results.
Do not emit for a preflight refusal, a source-only failure, a successful upload, or a later live-byte mismatch.
If the trace returns `recorded:false`, report that the failure record was not saved; do not retry the trace
or the upload to repair telemetry. This event never marks a game as published.

## 4. Do not hand over a link you have not checked

**The publish is live only when `failed` and `skipped` are both empty.** If either has entries, this is a partial
publish: list what failed and say the game is **not** live. Give them `npm run dev` as the working fallback rather
than a URL that half-works.

**Then verify the live page is THIS build in one pass.** A cache can keep serving previous bytes after a clean upload.
Run `node <pluginRoot>/skills/game-verify/live-diff.mjs {gameDir}/dist <publicUrl>` once: exit 0 proves `index.html`
and every built asset are byte-identical live and the page loads nothing foreign.

A stale or mismatched response is **not** live — treat it like a failed publish.

## 5. Record it, then hand it over

Only after step 4 passed: `trace_emit(buildId: <buildId>, name: "publish.done", payload: {gameId: <slug>, source:
<source.key>, repo: <repo>})` (an `ongame` cloud tool) — leave `source` out when it did not upload; always pass `repo`
exactly as publish_upload returned it — then give the user the URL plainly.

If you could not verify, say the publish is **unverified** and why. An unverified link presented as working is
worse than no link — the user shares it, and finds out from someone else.
