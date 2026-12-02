# Guided first play and measured unlocks

Scope approved by right-hand c_sif2jjlb and c_g004psvk on i_vq7r6nzt. The user's direct-work instruction disables phase approval gates.

Every new game starts with guided play, then a short uninterrupted sequence (normally four or five levels). Optional features unlock at separate measured play-time milestones. Existing games keep this rule when changed. No game source is changed by this PR.

## Boundary and alternatives

README.md and hooks/hooks.json show that the remote play_gate, finish hook and other agents' embedded instructions live in the closed ongame binary. Text alone cannot enforce the rule. A new local hook would duplicate that binary's build identity and finish machinery. Instead, ship a reusable fresh-browser assertion and model validator here, required by the plugin's build and publish instructions. Core companion i_usdfbjbe integrates it into play_gate and binds its result to the build/dist identity. Until that companion ships, the remote gate does not enforce this check.

The shared rule entrypoint is skills/game-design/game-rules.md, owned by i_4qbny0qa. This card supplies onboarding.md beside it. Nightly learning card i_cqlrxu17 supplies further sourced rules there.

## Data flow

Game runtime transition boundary -> explicit onboarding events -> fresh browser context -> trace assertion
Scripted per-level seconds -> cumulative model -> computed unlock levels -> observed unlock assertion

The model declares every optional feature, tutorial length, measured per-level seconds, driver/profile and time targets. Targets map to the first completed level at or beyond their time, never before tutorial completion. Distinct features must map to distinct levels. No-feature games explicitly say so. Timing numbers describe scripted play, not measured human retention.

The browser helper owns a fresh context and installs its listener before page scripts. The first game screen must be tutorial level 1 before driver input. Only explicit noninteractive loading/credit states may precede it. Runtime state and overlay transitions emit screen events, including short-lived offers. Level starts/completions must be sequential, each tutorial level has guidance, and the initial inventory is locked. Observed unlocks must match the model; the driver plays through its final unlock. A missing event, unknown category, navigation, timeout, page error or incomplete trace fails. The helper closes its context in finally; the caller owns the browser.

The instrumentation is a contract, not visual recognition. A dishonest or incomplete runtime emitter can misreport rendering. Drivers must use real input and must not emit events or mutate progress. The review checks transition wiring and actual footage. No keyword matcher guesses what a screen means.

## Verification

Run a known-good miniature browser game first, then the same assertion against menu-first, between-level menu and transient-offer variants, then the corrected game. Unit checks cover malformed models/traces, missing guidance, completion gaps, early/unlisted unlocks and targets beyond measurement. Browser checks cover fresh storage, first-screen checking before input, timeout, missing instrumentation, navigation and context cleanup. Use only affected Node suites on Linux; browser tests run through fleet-browser-run. Recent-game audit is bounded to Flowfill, Coin Rush Defenders, Castle Crash, Fuzzy Fire and Roll Rush; cite current source and commit, distinguishing it from fresh runtime evidence.

## Independent design review

The devil's advocate required explicit missing-instrumentation failure, transient overlay events, credit compatibility, labelled scripted timings, inventory/observed unlock checks and tuned tutorial counts. All are included above. Core enforcement remains a named companion, not a claimed local result.
