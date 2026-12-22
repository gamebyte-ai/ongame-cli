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
  plus a single optional `Watch ad` continue when rewarded ads are ready) and a secondary `Give Up` /
  close path. Never stack a crowded multi-offer wall inside the rescue popup.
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
  right margins. When two buttons sit side by side (such as `Continue` + `Quit` or `Claim` + `Watch ad`),
  center the pair symmetrically inside the panel with zero rightward drift or edge overflow on narrow
  `360 px`–`390 px` phones.
- **Keep Settings and gameplay chrome strictly actionable:** omit any non-interactive or always-on
  toggles (if a capability is permanently on and cannot be turned off, do not render a toggle for it),
  omit a Credits button from Settings, and remove stray decorative dividers that do not match the panel.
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
