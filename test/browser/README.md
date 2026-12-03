# Phone check for the menu-icons skill

`menu-icons-phone.mjs` plays a built game's bottom menu on a 390x844 touch screen and checks that its icons move
part by part. It is not in `node --test test/*.test.mjs`: it needs a built game and a browser.

## Make the fixture game

The fixture is a fresh game from the onGame CLI with the template's bottom menu:

1. `scaffold_materialize({ gameDir, gameName: "Petal Market", engine: "gamelabs", dimension: "2d" })`, then
   `deps_install({ gameDir })`.
2. `template_get({ key: "template:shell-bottom-nav" })`. Save its two TypeScript blocks as
   `src/shell/BottomTabs.ts` and `src/shell/BottomNav.ts`.
3. Before: copy `menu-icons-fixture/before/src/` over the game's `src/`. Run `npm run build` and keep `dist/`.
   Its three icons are one plain shape each.
4. After: save the same `template_get` answer as JSON (it holds the three motion files; a paid session):
   `echo '{"key":"template:shell-bottom-nav"}' | ongame-cli tool-call template_get - > <answer>`. Run
   `node skills/menu-icons/apply.mjs <gameDir> --template <answer>`. Copy `menu-icons-fixture/after/src/` over the
   game's `src/`. `node skills/menu-icons/check.mjs <gameDir> --template <answer>` must exit 0. Run `npm run build`
   and keep `dist/`.
   The after files were written by an agent that read only `skills/menu-icons/SKILL.md`.

## Run it

```sh
NODE_PATH=<folder holding playwright> node test/browser/menu-icons-phone.mjs <before dist> <out> --before
NODE_PATH=<folder holding playwright> node test/browser/menu-icons-phone.mjs <after dist> <out>
```

Set `CHROME` to a Chrome binary when Playwright's own build is not installed.

The `--before` run checks one thing: a one-piece icon at rest draws the same pixels 0.7 s apart. That is the
control for the after run's first check. Both runs take those two shots only once the onGame launch card
(`#ogc-card`, `skills/credit`) has left the page: a game made by `/make-game` carries it, and its fade changes the
icon's pixels. After 30 s of wall time the check stops, fails and says so. The after run checks:

- the selected icon idles part by part, at full strength, over one 4 s idle loop of game time, and the others at 35 %;
- a press moves the pressed icon's parts while the finger is still down, and picks nothing;
- the tap picks the tab and finishes a part sequence whose measured interval overlaps 0.3-0.8 s of game time;
- Calm keeps every part still, through a tap and a pick;
- moving every part costs under 0.1 ms per frame.

It records each input's effect from before the input lands, so a slow host cannot hide a press. It times the pick in the
seconds the game passes to `icons.update` (`pick-clock.mjs`), so a frame the host stalls counts as long as the game saw it. Both runs record
`before.webm` or `after.webm`: every icon idling, then Shop, Settings and Home tapped in turn.

It samples the idle in the same game seconds (`idle-clock.mjs`), until one 4 s idle loop has passed. A loaded host
draws fewer frames, so the sample takes longer in wall time. After 60 s of wall time it stops, and the check fails and
says so.

## Guided first-play check

`onboarding.mjs` serves the small static game in `onboarding-fixture/` on an ephemeral loopback port and uses
`skills/game-verify/onboarding.mjs` to play it with real taps. Run with the existing Playwright installation:

```sh
NODE_PATH=<folder holding playwright> node test/browser/onboarding.mjs
```

Set `CHROME` to an installed browser when needed. The control runs before the menu-first, between-level menu
and transient-offer failures, then a corrected fresh context passes. Missing instrumentation, timing drift,
page errors, reloads, a move to another page and deadlines must fail and close the context. A game that adds one
history entry at start-up for the phone's back key must pass, with a back press at the end; a reload after that entry
must still fail. The fixture's six levels each finish after
0.2 seconds; its short targets test the model contract, not production pacing. No dependencies are installed and
no server or browser survives the run. This browser suite is separate from the default Node unit suites.

To cover consumers that transform the helper through Vite SSR (including Vitest), add `--vite` and make an
existing Vite installation available alongside Playwright:

```sh
NODE_PATH=<folder holding playwright and vite> node test/browser/onboarding.mjs --vite
```

The raw-ESM control runs first. The helper is then loaded through Vite's `ssrLoadModule`; the guided control
and all failure cases run through that transformed module. This catches imported host bindings leaking into
Playwright's serialized browser callback. The Vite server closes on success and failure.
