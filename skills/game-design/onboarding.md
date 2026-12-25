# Guided first play, then measured feature unlocks

**First launch in every game, including prototypes.** Before play, show one screen with readable links to the
Terms of Service and Privacy Policy. Explain what Accept covers, including play data when collected. Give it
one **Accept** button. Remove any Refuse, No, close or skip action. Opening either link must leave acceptance
pending. Save acceptance on tap and skip this screen on later launches. Continue straight into the tutorial
or the returning player's current level. Keep OS and ad network forms unchanged.

## Guided play

This rule applies to a polished, store-ready game and before a store build. For a prototype or a test publish it is
advice (`game-rules.md`). It belongs with the shared game rules in this directory.

**First launch opens directly into a step-by-step tutorial, never the main menu.** Play the first four or five
levels back to back, tuned to the game. Teach by doing: a cue, the player's action, feedback, then the next cue.
No main menu, shop, offer, ad, reward popup or unrelated feature interrupts this sequence. Keep celebrations
inside play and advance automatically. The terms screen, loading and the required onGame launch credit may precede
the first game screen. They never require a Play button. For a game without numbered levels, define equivalent
guided rounds; explain the length instead of inventing four puzzle levels. An unfinished tutorial
resumes its guided progress.

**The lobby opens later than the tutorial ends.** After the guided levels, keep going from level to level with no
menu until the lobby-open level (default: closed through level 11). A returning player before it launches
straight into their current level; after it, into the lobby. Settings shows `Retry`, not `Quit`, until then.
Full rule: `ui-ux-standards.md` section 7. Lobby features such as the shop unlock no earlier than the lobby.

**Optional features start locked and open at measured play-time milestones.** Record scripted seconds per level,
including the early levels that finish in seconds. Use a named player script and input profile on the built game.
These are scripted timings, not human play-time or retention measurements. Choose modest cumulative time targets
that spread new features across early sessions; explain the targets in `docs/GAME_DESIGN.md`. Do not open every
feature at once, hard-code arbitrary level numbers, or invent one universal delay for every genre.
Boosters are the exception: they open on the fixed levels in `ui-ux-standards.md` section 6, from level 4, and stay
out of this model's `features`.

Save `onboarding.model.json` in the game and import `unlockSchedule` from
`skills/game-verify/onboarding.mjs` into its normal progression tests. Schema:

```json
{
  "schemaVersion": 1,
  "tutorialLevels": 4,
  "measurement": {"driver": "tests/first-play.mjs", "profile": "normal scripted input", "clock": "browser-monotonic"},
  "levels": [
    {"level": 1, "seconds": 10, "samples": 1},
    {"level": 2, "seconds": 12, "samples": 1},
    {"level": 3, "seconds": 14, "samples": 1},
    {"level": 4, "seconds": 16, "samples": 1},
    {"level": 5, "seconds": 18, "samples": 1}
  ],
  "features": [{"id": "shop", "targetSeconds": 60, "afterLevel": 5}]
}
```

The numbers above illustrate the format; replace them with recorded measurements. A target maps to the first
completed level whose cumulative seconds reach it, no earlier than tutorial completion. Targets must increase
and map to separate completion levels. Test actual game unlock configuration against the returned schedule.
Measure through the last target, not only the tutorial. A tuned tutorial length outside 4–5 needs
`tutorialReason`; no optional features needs `features: []` and `noFeaturesReason`. Record multiple samples when
randomness changes durations and save the raw run reports beside the aggregate model. Remeasure after timing,
level or tutorial changes. Do not silently change numbers to make a failing schedule pass.

## Fresh-install proof before the play gate

Use `playOnboarding` from `skills/game-verify/onboarding.mjs` in the game's browser test. Supply the existing
Playwright browser, built preview URL, model, and a `play(page)` function that uses real keyboard/touch input
through every tutorial level and the last planned unlock. The helper creates and closes its own fresh context;
it never clears the maker's save. Run separately for desktop and phone, passing viewport/touch context options.
Do not pass storageState, seed a save, jump levels, emit events from the driver or force a win. The player must
settle all automatic transitions and delayed overlays before it returns. Use its event/deadline waits, not sleeps.

Wire this event contract into the game's actual state and overlay transition boundary, before rendering:

```js
window.dispatchEvent(new CustomEvent('ongame:onboarding', {detail: {type: 'screen', screen: 'tutorial', level: 1}}));
```

- `screen`: every screen/overlay transition, including brief ones; category is `tutorial`, `play`, `transition`,
  `menu`, `offer`, `loading` or `credit`. Loading/credit must explicitly have `interactive: false`.
  A shop, reward card or ad is `offer`, not `transition`. Review this mapping against rendered footage.
- `inventory`: once before level 1 starts, `{locked: [all optional feature ids], unlocked: []}`.
- `start` and `complete`: `{level: 1}` from the actual level lifecycle, sequentially.
- `guidance`: `{level: 1, step: 'tap-first-piece'}` when a real guided cue is shown; every tutorial level needs one.
  Show the cue with `StudioTutorialFinger` (`skills/studio-effects/SKILL.md`, reference `m_qwcwy3bn`);
  its `references/visual-spec.md` has the visual rules.
  A generic cursor, a flat hand or any hand drawn in code fails store-ready review.
- `unlock`: `{feature: 'shop'}` at the actual unlock. It must follow the configured completed level.

Emit the initial screen, inventory, start and guidance before setting `window.__game.onboardingReady = true`.
The recorder installs before page code and supplies monotonic timestamps itself. The first screen is checked
before any player input. Menus/offers during the tutorial, incomplete guidance, skipped levels, missing/early
unlocks, unknown events, errors, reloads, moves to another page and deadlines fail. A same-page history entry is
allowed: `history.pushState` for the phone's back key, a hash change, and the back press that closes them.
Save the returned report: it contains raw events,
measured seconds per completed level, and the computed schedule. Each observed level must stay within 25% of
its recorded scripted duration; drift fails and requires remeasurement, not a wider tolerance. This consistency
check does not predict human pacing. Missing instrumentation is unverified, a store
warning; never call it a pass. Review the real transition wiring and the footage: this helper checks explicit
runtime evidence, not screen meaning inferred from pixels or words.

Run this before `play_gate` on the same final build, and report both results. A failed or unmeasured onboarding
check is a store rule: a test publish shows it as a `guided_onboarding` warning in `storeWarnings`, and it must
pass before a store build. The remote `play_gate` does not yet enforce this helper's
result; a separate core integration must bind it to the build/dist identity. Do not claim server
enforcement until that integration is released. Native games use the same event/model contract through their
engine's test harness; without that runtime evidence report onboarding unverified.
