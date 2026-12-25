# Universal UI, HUD, rescue, ribbons and boosters

These standards apply across every game by default (any genre or theme) unless the user explicitly asks
for a different pattern. Apply them while building — not as a late polish pass — so makers never repeat
the same visual or UX fixes across games.

## 1. Rescue / Out-of-moves menu

- **Applies when:** Any game with a fail state (out of moves, out of time, or lost life) that offers a
  continue/rescue popup. Skip only for no-fail relaxing games.
- **Why (game goal):** A cluttered rescue wall overwhelms the player at the moment of frustration,
  whereas one clear, readable rescue deal converts cleanly without hurting trust.
- Follow Cube Land's clean deal structure: one prominent primary continue offer (extra moves or extra
  time on an escalating coin ladder — `STUDIO_PLAY_ON_PRICES`: `900` → `1,900` → `2,900` coins per retry
  in the same level for Studio UI Kit's coin scale, scaled proportionally for smaller coin economies —
  plus a single optional rewarded-ad continue, video icon + `FREE`, when rewarded ads are ready) and a secondary `Give Up` /
  close path. Cube Land's fail screen counts down from 3. Never stack a crowded multi-offer wall inside the rescue popup.
- Center the lives count text both horizontally and vertically dead-center inside its heart or badge
  container (`anchor(0.5, 0.5)` / visual optical centering verified at phone size).

## 2. Win Endcard

- **Applies when:** Every level-based or round-based game with a win screen.
- **Why (game goal):** An empty or dry end card kills the emotional payoff of winning; a high-energy
  pre-celebration and flying gold reward make every clear feel earned.
- Play an energetic pre-celebration sequence (Fruit Stand-style) immediately **before** the end card
  opens: layered fireworks and particle bursts, an animated praise callout (`"Amazing!"` / equivalent),
  and optional theme-matched performance rank/tier badges when the player crosses a threshold (for
  example chef tiers in a cooking game or mastery tiers in a word game). Never cram the shout into a
  cramped end-card header, and never ship a dry/empty win card.
- Keep typography, font weight, stroke, and motion language cohesive between the pre-celebration and the
  end card itself.
- Make the gold/coin reward the clear visual focal point: always award 3 bright stars on win (unless the
  game explicitly hides stars), show a balanced 6-coin pile with real animated sparkles, live coin
  count-up (`coin-count-chime`), and curved coin flight to the top-left HUD coin pill with `coin-hit-hud`
  SFX, light haptics, and pill scale/glow punch (`skills/soft-launch-end-card/SKILL.md`,
  `skills/studio-ui-kit/SKILL.md`).

## 3. Typography

- **Applies when:** Every game and every text surface (web and native).
- **Why (game goal):** One consistent, crisp display typeface holds the whole UI together as one
  crafted product instead of a patchwork of mismatched screens.
- Default to the **`onGame Curve`** font family (`skills/game-font/onGameCurve-Regular.woff2` / `.ttf`)
  consistently everywhere: headers, ribbons, banners, HUD counters, popups, buttons, badges, and result
  cards. Switch away only when the user or approved art direction explicitly specifies another font.
- Render crisp high-DPI vector text (`resolution: Math.min(window.devicePixelRatio || 1, 2)` on Pixi
  text; never blurry low-DPI rasterized labels).
- Await font load with a bounded timeout before measuring or laying out text (`loadStudioFont()` and
  its `OnGame Play` fallback from `skills/studio-ui-kit/fonts/ongame-play-v1.ttf` when using Studio UI
  Kit; otherwise `document.fonts.ready` raced against a short timeout), and verify localized diacritics
  (such as Turkish `İ, Ş, Ğ, Ç, Ö, Ü`) render cleanly.

## 4. Ribbons & Banners

- **Applies when:** Any screen, header, level badge, or popup that uses a forged ribbon, scroll, or
  banner graphic.
- **Why (game goal):** Jagged cutouts, clipped gold rims, double text, or flat contrast immediately make
  otherwise strong art look unfinished.
- Verify ribbon and banner cutouts with `skills/concept-diff/SKILL.md` (`edges` check) and zoom review:
  edges must be clean with zero jagged fringes or stray alpha splinters, and decorative top/side rims
  (such as gold bevels or crests) must never be clipped by tight texture bounds or container masks.
- **Zero baked text underneath live text:** strip any painted or forged words/numbers out of ribbon and
  banner art so only live `onGame Curve` text renders on top — never layer live text over leftover
  baked text (verify with `concept-diff` `text-overlap.js` `onArt`).
- Center `Level N` and title labels cleanly inside the ribbon's safe printable band so text never drifts
  off-center or overlaps curled tails.
- Guarantee clear foreground/background separation: give ribbons, banners, and floating UI badges subtle
  elevation (drop shadow, rim contrast, or soft backing glow/scrim) so they pop cleanly off busy game or
  lobby backdrops.

## 5. Buttons & HUD

- **Applies when:** Every lobby, gameplay HUD, popup, and Settings screen.
- **Why (game goal):** Misaligned buttons, leftover legacy icons, or pointless toggles create immediate
  friction and visual noise during play.
- Keep buttons crisp, high-contrast, and cleanly centered inside their parent panel with equal left and
  right margins. When two buttons sit side by side (such as `Continue` + `Quit`, `Continue` + `Retry` or `Claim` + `CLAIM 2X`),
  center the pair symmetrically inside the panel with zero rightward drift or edge overflow on narrow
  `360 px`–`390 px` phones.
- **Keep Settings and gameplay chrome strictly actionable:** omit any non-interactive or always-on
  toggles (if a capability is permanently on and cannot be turned off, do not render a toggle for it),
  omit a Credits button from Settings, and remove stray decorative dividers that do not match the panel.
- **Treat every button's presence, size, contrast, and placement as a behavioral design decision:**
  on Rate Us modals and dismissible conversion/offer popups (rewarded offers, heart/booster refills, No Ads,
  starter packs), never place a prominent `'Not Now'`, `'Later'`, or `'No Thanks'` secondary dismiss button
  underneath the primary CTA. Keep the conversion CTA as the sole focal button and route dismissal to a
  subtle top-right close (`×`) button on the popup frame (section 9; the Fail / Out-of-Moves screen keeps
  its dedicated `Give Up` restart action per sections 1 and 7).
- Use one consistent Cube Land-style symmetrical heart icon and one consistent circular front-facing gold
  coin icon across every screen (lobby HUD, gameplay HUD, Shop, Rescue, Win, lives popup). When updating
  coin or heart art, grep and replace every legacy icon reference so no stale asset remains anywhere.

## 6. Boosters

- **Applies when:** Any level-based game that includes player boosters or power-ups. Skip for games
  without boosters.
- **Why (game goal):** Dumping all boosters on level 1 overwhelms new players, flat icons get ignored,
  and poorly placed buttons cause frustrating accidental taps during fast play.
- **Sequential level-gated unlocks (Cube Land style):** unlock boosters one at a time across early
  levels, deriving each unlock level from `skills/game-design/onboarding.md`'s measured cumulative
  play-time schedule rather than arbitrary hard-coded level numbers. Show a clear locked state on earlier
  levels and a brief unlock intro or tooltip when each booster first becomes available.
- **Clear function and tooltip:** make each booster's effect unmistakable at a glance through a distinct
  silhouette, distinct color coding, and a short tooltip or unlock explanation.
- **Pop-out, eye-catching icons:** design booster icons so the foreground art breaks/pops slightly out of
  its circular button frame with cartoon/3D depth, bright specular highlights, and strong rim contrast —
  never tiny flat icons trapped inside a plain circle.
- **Deliberate tap-safe sizing and placement:** keep each booster button large enough to tap comfortably
  (`>= 44x44 px` hit target) while separating the booster dock cleanly from primary drag, swipe, or
  fast-tap gameplay zones so players never trigger a booster by accident. Verify booster clearance on
  both short (`375x600`) and standard (`390x844`) phone viewports.

## 7. Early levels: gameplay only, no lobby

- **Applies when:** Any game with numbered levels and a lobby, map or main menu. Skip for a game with no
  lobby, or when the lobby itself is the game (a decorating or base-building hub).
- **Why (game goal):** A new player came to play. Every screen between two early levels is a place to
  leave, and a lobby full of locked features says nothing to them yet.
- **One switch decides everything.** Keep one lobby-open level in config and ask one function for it:
  `isStudioLobbyOpen(currentLevel)` in `src/shell/studioScreens.ts`. Never test the level separately on each screen.
  The default keeps the lobby closed through level 11 (`STUDIO_DIRECT_NEXT_UNTIL_LEVEL = 11`), as Cube Land does:
  its code holds one number, `MainMenuLevel = 12` (read from the 0.6.9 build), and opens the lobby when the
  player's current level reaches it. A game that tunes it keeps its number in one config constant and passes that constant as
  `directNextUntilLevel` to every `isStudioLobbyOpen` call, the Win and Fail cards and the end card.

- The table is *observed* in Cube Land, except the music row, which is our choice.

| moment | lobby closed (levels 1–11) | lobby open (level 12+) |
|---|---|---|
| App launch, first or returning | Straight into the current level | Lobby |
| Win button | `Continue`: next level | `Claim`: coins to the HUD, then the lobby |
| Settings in a level | `Continue` + `Retry` | `Continue` + `Quit` |
| Second Settings button | Restarts the level at once, no confirmation | Confirms, then goes to the lobby |
| Fail card | Extra moves and Give Up (restarts the level); no ×, no life text | Extra moves, Give Up and × |
| Lives | Hidden; a fail or retry costs none and never blocks | Shown; zero lives opens the refill popup |
| Music | The play track only | Menu track in the lobby, play track in levels |

- **No leak:** while the lobby is closed, no button, popup close, Android back key (order:
  `skills/mobile-ready/SKILL.md` section 3), deep link or error path may reach it. Support and Privacy sit in
  the in-level Settings, because the player has no other way to reach them.
- **Features that live in the lobby wait for it:** shop tab, daily reward, quests, events, leaderboard, profile
  and their tutorials. Give each its own later opening level; never open several on the lobby's first visit.
- **Check:** from a fresh install, play to the last closed level, relaunching once on the way. The lobby never
  appears, Settings shows `Retry`, and winning the first open level lands in the lobby.

## 8. Level-by-level pacing

- **Applies when:** A level-based game with boosters, new mechanics, offers or ads. Use the order and the
  spacing; scale the numbers to the game's level length (`onboarding.md`).
- **Why (game goal):** One new thing at a time stays exciting and understandable. Asking for money, a rating or
  an ad before the player is attached costs more players than it earns.
- *Observed* in Cube Land:

| what | when |
|---|---|
| Lobby | From level 12 (section 7) |
| In-level boosters | One each at 4, 6, 8, 10 and 12 |
| Pre-level boosters | 20 and 25 |
| New mechanics | 9, 13, 30, 40, 50, 60, 80, 100: each with an intro popup and a level built to teach it |
| Hard levels | None before 19. From 23, levels ending in 3 or 6 are Hard and in 9 Very Hard |
| Rate-us prompt | 16, 21 and 26, never earlier (*inference*: its config lists these numbers, and we read them as levels; see section 9) |
| Ads | x2 coins from 11, interstitials from 26: all rules in `skills/game-services/SKILL.md` |
| One-time offers | No Ads at 21, starter pack at 25, chain offer at 37, after-a-super-hard-level offer at 58; once each |
| Starting wallet | 1,000 coins and 2 of each booster |
| Win reward | 30 coins, times 1, 2, 5 or 10 for normal, Hard, Very Hard and the hardest levels |

- Our *inference*, stricter than Cube Land: never put two first-time things on the same level (a booster, a
  mechanic, an offer, a rating prompt, the first Hard level), and show a rating prompt only after a win.
- Label a Hard or Very Hard level before it starts, and pay more for it.

## 9. Rate Us & Conversion Popups (Behavioral UX)

- **Applies when:** Every Rate Us / 5-star review prompt and every dismissible conversion or offer popup
  (rewarded ad offer, heart/booster refill, No Ads, or starter pack). Note: the Fail / Out-of-Moves screen
  is distinct and keeps its dedicated `Give Up` restart action per sections 1 and 7 (required while the
  lobby is closed and no `×` destination exists).
- **Why (game goal):** Every button's presence, size, contrast, and placement directly shapes player
  behavior. Placing a large, high-contrast `'Not Now'` or `'Later'` button right under a conversion CTA
  invites reflexive dismissal and erodes ratings and offer conversion, while sequentially animating 5 stars
  one by one visually nudges happy players toward a 5-star rating.
- *Observed* across shipped top puzzle games:
  - **Cube Land** (`com.rotatelab.cubeblast`): `RateUsManager` triggers the native OS in-app review sheet
    directly (Google Play In-App Review / iOS `RequestReview`) on levels `16, 21, 26` — with **no custom
    pre-prompt and no `'Not Now'` button**. Nearly all popup close buttons sit at the top-right corner
    (`anchor (1, 1)`), and conversion popups such as `HeartPurchasePopup` pair conversion buttons
    (`buyWithCoinButton`, `buyWithRewardedAdButton`) with a corner `closeButton` (`×`) instead of stacking
    a competing `'Not Now'` / `'No Thanks'` button beneath the CTA.
  - **Word Tiles** (`com.agavegames.wordtiles`): uses native Google Play In-App Review (`IsRateUsActive`).
  - **Color Maze Adventure**: custom 5-star rating modal (`"Do you like the game?"`) uses 5 stars plus a
    corner close button (no `'Not Now'` button), triggered on levels `17` and `32`.
  - **Brick Smash**, **Smash Party**, **Sand Out**, **Tidy Room**, **Water Sort**, and **Pixel Flow**: ask
    only after wins on spaced milestone levels with cooldowns and capped retries; older custom pre-prompts
    that routed 1–4 stars away from the store violate current App Store and Google Play policies and must
    never be copied.
- **Native OS review sheet vs custom pre-prompt (iOS & Android):**
  - **iOS (`SKStoreReviewController` / `StoreKit.requestReview`):** hard OS cap of 3 prompts per 365 days;
    Apple requires the native API and prohibits review-gating pre-prompts. **Direct native review
    (`template:store-review`) is best on iOS.**
  - **Android (Play In-App Review `ReviewManager.launchReviewFlow`):** opaque OS quota (silently no-ops
    when throttled); Google's In-App Review UX guidelines explicitly forbid opinion or predictive
    pre-prompt questions before `launchReviewFlow`. **Direct native review (`template:store-review`) is
    best on Android store builds.**
  - Use a custom Rate Us modal (`StudioRateUsPopup`) for web previews, non-store builds, or an explicit
    custom Store-link dialog — never to review-gate 1–4 stars away.
- **Permanent Rate Us modal & conversion popup layout:** whenever a game renders a Rate Us / 5-star review
  modal or any dismissible conversion popup:
  - **Animate the 5 stars sequentially 1 → 5 on open:** whenever a Rate Us modal opens, light up and fill
    the 5 stars one by one (`1 → 2 → 3 → 4 → 5`, step-by-step pop + sparkle glint, with optional chime /
    light haptic on each star via `StudioRateUsPopup`'s `onStarStep`) to motivate a 5-star rating.
  - **Never place a prominent `'Not Now'`, `'Later'`, or `'No Thanks'` secondary button underneath the
    primary CTA.** Keep the primary conversion CTA (`'Rate Us'`, video icon + `'FREE'`, `'Buy'`) as the sole focal
    button in the CTA zone.
  - **Use a subtle top-right close (`×`) button on the popup frame** (`StudioRateUsPopup` or
    `StudioPopup({ closeStyle: 'subtle' })` / `studioSubtleCloseButton` in `skills/studio-ui-kit/`). Keep
    the visual `×` quiet and low-contrast so it never competes with the primary CTA, while keeping a
    comfortable `>= 44 px` touch hit target and Android back-key dismissal (`close()`).
- **General behavioral UX rule for all screens:** decide deliberately whether a dismiss or secondary
  button should exist at all, and match its visual weight, size, contrast, and position to the player
  behavior the screen is designed to support. Reserve primary thumb-zone prominence and breathing emphasis
  for the positive conversion action; keep opt-out actions quiet and separated from the CTA stack.

## 10. Rewarded-ad buttons

- *Applies when:* any button plays a rewarded ad.
- *Why (game goal):* the video icon already says an ad plays, so a short reward label stays large enough to read.
- **Video icon + short reward label.** Never write `Watch ad` or `Watch video` on the button. Put the icon left of the
  text, or as a corner badge on an icon-only HUD slot. A button that plays no ad never carries the icon.

  | Where | Text beside the video icon | When a button that is free without an ad is in the same popup |
  |---|---|---|
  | Continue or revive, next to a coin price | `FREE` | `Play On`, or the reward: `+5 Moves` |
  | Refill lives | `+1 Life` | `+1 Life` |
  | Free booster | `FREE` (compact HUD slot: `+1`) | `+1` |
  | Win coins times 2 | `CLAIM 2X` | `CLAIM 2X` |
  | Daily or shop gift | `FREE` | the reward: `+50 Coins` |
  | Any other reward | `+N` and its name: `+1 Spin` | the same |

- When the text is `FREE`, the card names the reward. Show a daily cap as `0/5`, with no words.
- *Check:* no ad button says `Watch ad`, every ad button shows the video icon, and `FREE` never sits beside a button
  that is free without an ad.
