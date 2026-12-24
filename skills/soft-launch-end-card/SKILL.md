---
name: soft-launch-end-card
description: Before building or changing a soft-launch game's level-win end card — use the standard com.pg.slice end-card motion baseline (multi-bounce dropping coins, fireworks, staggered title, milestone bar, CTA) preceded by a game-specific theme-matched slap-impact splash + non-overlapping staggered letter logo transition + deliberate exit burst, skinned with the game's own forged assets and custom NB3 font; apply.mjs copies the shell modules, check.mjs verifies soft-launch web games ship it by default unless a custom end-card design was requested.
---

**Every soft-launch game uses the standard end-card motion choreography by default** unless the user explicitly
requested a custom end-card design. Do not invent a one-off victory layout or different beat timing for a soft launch.

**CRITICAL — Motion baseline only, NEVER a visual target:**
- The `com.pg.slice` / `slice-end-card-demo` choreography and the module's fallback `PIXI.Graphics` shapes are the
  approved **motion baseline**, NOT a visual target.
- **Real games MUST NEVER ship with primitive/assetless shapes or the bare demo look.**
- Every game MUST skin every visual element of both the pre-end-card logo transition and the end card with its own
  forged game-specific assets: forged logo art / backplate crest (`logoArt` / `backplateTexture`), custom NB3 display
  font (`fontFamily`), forged ribbon/card frame (`cardFrame`), forged stars (`starTexture` / `emptyStarTexture`),
  forged coins (`coinTexture`), forged milestone icon/crate (`milestoneIcon`), forged CTA buttons
  (`continueButtonTexture` / `watchAdButtonTexture`), color palette (`palette`), and theme-matched splash/particle
  assets and VFX (`splashTexture`, `particleTexture`, `vfxTheme`, `mechanicVfx`).

**What stays identical across every soft-launch game (motion choreography from `com.pg.slice`, `v_332x520b`, with
Juicy Sort celebration animations; see `skills/game-design/ui-ux-standards.md` for universal win-card and
`onGame Curve` typography defaults unless the game explicitly specifies a custom display font):**
- **Pre-end-card celebration:** dark scrim fade over paused gameplay, pooled **Juicy Sort fireworks**
  (`CelebratoryFireworks`: curved climbing rockets, 24-star 8-tone multi-color bursts and 20-star golden willow
  bursts, 8-segment tapered trails, single-shape radial `FillGradient` flashes, 4-point glints), and standalone
  **Phase 1 energetic celebration interstitial** (`CelebrationShoutBanner`: staggered letter jump-in,
  squash-stretch settle, idle float/sway, breathing halo, shine sweep; plays BEFORE the end card and exits
  cleanly — never crammed into the end-card header; `SOFT_LAUNCH_PRAISE_WORDS` / `pickSoftLaunchPraise(level)` /
  `celebrationShout` option, optionally paired with a theme-matched rank badge).
- **Stars, coin pile, and HUD coin flight:** **always 3 bright stars on win** (never 1 or 2 dimmed partial stars;
  pass `stars: 0` only to hide stars, with crisp cleanly cut high-res star assets), **balanced 6-coin multi-bounce
  dropping/stacking pile** with gravity, 3-bounce restitution, impact squash-stretch, pile-clink reaction,
  randomized animated bounce/idle sparkle glints (never static painted sparkles), circular front-facing coin
  fallback, live coin counter tally, and **pooled coin-to-HUD-pill flight** (`hudCoinTarget` / `flyCoinsToHud`
  with trailing glints, rapid pitir-pitir collect SFX hooks, and punchy scale + radial glow impact on the
  top-left HUD coin pill).
- **Title, milestone, and CTA flow:** concurrent two-line non-overlapping letter-by-letter `"Level N / Completed"`
  title, milestone icon + right-to-left progress bar reveal + increment, and **early direct-next (`Continue`,
  levels 1–11) → `Claim`-to-Home (level 12+)** primary CTA flow (`resolveSoftLaunchWinFlow` /
  `defaultSoftLaunchCtaLabel`).

**Mandatory quality standards (every soft-launch game):**
1. **Non-overlapping logo kerning & line spacing:** stroke-aware glyph advance (`computeLetterLineLayout`) and
   guaranteed two-line vertical clearance (`computeTwoLineLogoMetrics`) across both desktop and mobile viewports.
   Letters and lines must never overlap or crowd.
2. **Theme-matched juicy slap-impact FX ("şlap"):** before/as letters appear, slam a theme-matched impact onto the
   screen — spreading splash blotches/crest, radial gradient flash, expanding shockwave ring, squash-stretch + micro-shake,
   and pooled spreading theme particles (`vfxTheme: 'splash' | 'slash' | 'shatter' | 'pop' | 'drift'` plus optional
   `mechanicVfx`). Never copy bare motion without juicy theme FX.
3. **Staggered letter pop-in ("pıtır pıtır") + deliberate exit:** letters pop in rapidly one by one with bouncy
   overshoot right after the impact slap, hold with a framing swoosh + glint, then exit deliberately with anticipation
   swell, whip-spin upward collapse, and an exit shockwave/particle burst — never vanishing abruptly.
4. **Bouncing & stacking end-card coins:** coins drop from above with gravity, bounce 3 times with squash-stretch and
   bottom-to-top pile clinks, flash bounce glints on impact, and tally live into the reward counter — never static.

## 1. Install the shell modules

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/shell/endCardChoreography.ts` (pure timing, easing, non-overlapping kerning, coin drop/bounce physics,
and responsive layout — zero Pixi dependency) and `src/shell/softLaunchEndCard.ts` (PixiJS v8 `SoftLaunchEndCard`
and `DimensionalLogoIntro`).
A second run refreshes stale copies. It never overwrites a same-named file without the
`// ongame:soft-launch-end-card` marker: it exits 2 and writes nothing.

For Unity or another non-Pixi engine, read `shell/endCardChoreography.ts` and reproduce the exact timing table,
kerning math, coin bounce physics, and normalized layout ratios below.

## 2. Exact choreography timeline (measured from `v_332x520b` & `v_wro3lhza`)

| phase / beat | start | duration | motion & layout |
|---|---:|---:|---|
| Dark scrim (`#060912`) | `0 ms` | `233 ms` | alpha `0 -> 0.86`, swallows taps on gameplay behind |
| Theme slap-impact splash FX | `0 ms` | `150–420 ms` | crest slap squash-stretch + micro-shake, radial flash, shockwave ring, spreading splash blotches + 20 pooled theme particles |
| Logo line 1 letter-by-letter | `140 ms` | `140 ms`/char | `36 ms` stagger ("pıtır pıtır"), stroke-aware non-overlapping kerning, overshoot `2.35` |
| Standalone `"Amazing!"` interstitial | `140 ms` | exits `1667–1833 ms` | Juicy Sort arched glossy praise interstitial **before** the end card (`32 ms` stagger, squash-stretch settle, idle float/sway, breathing halo, shine sweep; hidden once `cardLayer` opens; pass `celebrationShout: false` to disable) |
| Background fireworks (Juicy Sort) | `167 ms` | loop (`460 ms`) | climbing rockets with curved tapered trails, 24-star 8-tone multi-color bursts & 20-star golden willow bursts, radial `FillGradient` flashes & 4-point glints |
| Pre-end-card mechanic VFX pass 2 | `333 ms` | `100 ms` | second theme sweep across logo |
| Logo line 2 letter-by-letter | `433 ms` | `140 ms`/char | `36 ms` stagger, guaranteed vertical clearance under line 1, overshoot `2.4` |
| Framing swoosh ring + glint | `567 ms` | `200 ms` | ring scales `0.82 -> 1.00`; specular glint sweeps `733–866 ms` |
| Deliberate logo & shout exit + burst | `1667 ms` | `166 ms` | anticipation swell + counter-tilt (`66 ms`), whip-spin upward collapse + exit shockwave & particle burst (`100 ms`) |
| Always-3-stars row & balanced coin pile (`6` coins) | `1833 ms` | `726 ms` | always 3 bright earned stars (crisp high-res star art, pass `stars: 0` to hide) + 6 staggered dropping coins with gravity, 3-bounce restitution, squash-stretch, pile-clink reaction, randomized animated sparkle glints (`y = 0.509`) |
| `"Level N"` / `"Completed"` title | `2200 ms` | `120 ms`/char | **both lines pop left-to-right concurrently**, `40 ms` stagger, non-overlapping kerning (`y = 0.172 / 0.258`) |
| Live coin tally + reward count pop | `1833–2367 ms` | pop `67 ms` | live tally climbs as coins land/bounce; bold count pops at `2300 ms` (`y = 0.552`) + randomized twinkling golden glints |
| Milestone icon / crate pop | `2500 ms` | `167 ms` | right-hand forged reward crate pops (`x = 0.795`, `y = 0.692`) |
| Milestone progress bar reveal | `2700 ms` | `133 ms` | pill track expands right-to-left (`scaleX 0 -> 1`) out from crate |
| Primary `"Continue"` / `"Claim"` CTA pop | `2833 ms` | `133 ms` | forged pill CTA (`y = 0.785`, hit >= `44 px`): `Continue` (levels 1–11 direct-next) -> `Claim` (level 12+ collects coins to top-left HUD pill and returns to Home) |
| Optional `[video icon] CLAIM 2X` CTA pop | `2913 ms` | `133 ms` | forged secondary pill CTA (`y = 0.870`), always the video icon + a short reward label; timings carried over from the row this replaces, not re-measured in this repo |
| Milestone fill increment | `3333 ms` | `134 ms` | bar slides `from -> to` (e.g. `8/10 -> 9/10`) with crate glow pulse |
| Pooled coin-to-HUD-pill flight (`flyCoinsToHud`) | on Claim | `~750 ms` | coins arc from the pile to top-left `hudCoinTarget` with trailing glints, pitir-pitir SFX hooks (`onCoinFlySfx` / `onHudCoinImpact`), and single-shape radial glow + pill punch on each hit |

## 3. Game-specific pre-end-card logo transition & forged-asset skinning

Before the end card appears (`0 -> 1833 ms`), **every game plays its own theme-matched dimensional logo transition**
with juicy slap-impact FX, non-overlapping staggered letters, and a crisp exit burst, then transitions seamlessly
into the multi-bounce coin drop at `1833 ms`. Pick the matching `vfxTheme` and pair it with forged textures +
optional `mechanicVfx`:
- **`'splash'`** (water, liquid, paint, pour, sort — e.g. Dripway): organic splash blotches slap & spread outward + gravity droplets.
- **`'slash'`** (slicer, cutter, blade): diagonal energy slash sweeps + sleek spark streaks.
- **`'shatter'`** (block, cube, brick, crystal): bevelled facet burst + angular shard particles.
- **`'pop'`** (match-3, bubble, candy, merge): festive scalloped burst petals + 4-point sparkle stars & glossy bubbles.
- **`'drift'`** (runner, car, racer, shooter): speed-wing flares + sharp directional sparks.

Always pass the game's forged assets and custom NB3 font — never leave primitive fallbacks in a shipped game:

```ts
import { SoftLaunchEndCard } from './shell/softLaunchEndCard.js';

const endCard = new SoftLaunchEndCard({
  fontFamily: '"GameCustomNB3", "Fredoka", sans-serif', // game's own NB3 display font
  palette: gameEndCardPalette,                          // game's own color palette
  cardFrame: gameWinCardFrameSprite,                    // forged ribbon/panel frame behind card
  coinTexture: gameForgedCoinTexture,                   // forged coin sprite (drops & bounces)
  starTexture: gameForgedStarTexture,                   // forged earned star sprite
  emptyStarTexture: gameForgedEmptyStarTexture,         // optional forged unearned star sprite
  continueButtonTexture: gameForgedPrimaryBtnTexture,   // forged Continue button art
  watchAdButtonTexture: gameForgedAdBtnTexture,         // forged Watch-Ad button art
  milestoneIcon: gameForgedChestSprite,                 // forged milestone reward icon
  // preEndCard: customTransition,                      // optional full PreEndCardTransition override
});
popupLayer.addChild(endCard);
endCard.resize(viewW, viewH, safeInsets);

endCard.onContinue = () => goToNextLevel();
endCard.show({
  level: currentLevel,
  rewardCoins: 20,
  logo: {
    topWord: 'DRIP',
    bottomWord: 'WAY',
    vfxTheme: 'splash',                                 // 'splash' | 'slash' | 'shatter' | 'pop' | 'drift'
    backplateTexture: gameForgedLogoCrestTexture,       // forged backplate/crest art
    splashTexture: gameForgedSplashTexture,             // forged theme splash lobe texture
    particleTexture: gameForgedDropletTexture,          // forged theme particle texture
    palette: { backplateTop: 0x1aa7ff, backplateBottom: 0x0b4fc9, splashColor: 0x4de6ff, accentColor: 0xffe44d },
    mechanicVfx: (ev) => drawGameMechanicSweep(ev),     // extra game-specific mechanic FX (optional)
  },
  milestone: { from: 8, to: 9, total: 10 },
  // Only pass watchAdOffer when the game's 2X rewarded-ad rule enables it on this level:
  watchAdOffer: show2xOffer ? { multiplier: 2, onWatchAd: () => runRewarded2x() } : undefined,
});

// In your frame loop (dt in seconds):
endCard.update(dt);
```

- Every soft glow, radial flash, button face and bar fill uses **one shape with one `FillGradient`** (`skills/gradients/SKILL.md`).
- Honour `prefers-reduced-motion` via `endCard.setReducedMotion(true)`.
- An optional rewarded-ad offer shows the video icon and a short reward label, never `Watch ad` (`skills/game-design/ui-ux-standards.md`
  section 10). The card draws the icon (`adIconTexture` replaces it) and defaults to `CLAIM 2X`.
- **End-card audio continuity (`skills/game-design/sound.md` section 5):** keep the gameplay audio context while the
  End Card is open (duck/fade gameplay BGM for the win fanfare and 3-beat reward claim SFX, never jump to `music-menu`,
  and let active SFX tails finish across Continue/Next).
- Call `endCard.hide()` on screen exit and `endCard.destroy()` on teardown so no listener or gradient leaks.

## 4. Opting out for a custom end-card design

Only opt out when the user explicitly asked for a bespoke end-card design (for example, an approved custom concept or
`skills/studio-ui-kit/SKILL.md` Royal Blue & Gold screen). Games using `skills/studio-ui-kit/SKILL.md`
(`// ongame:studio-ui-kit`) are recognized automatically; for any other custom design, place `// ongame:custom-end-card`
at the top of the game's custom end-card source file so `check.mjs` recognizes the intentional opt-out.

## 5. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 0 when the modules are installed and current (or the game is non-gamelabs or explicitly carries
`// ongame:custom-end-card` or `// ongame:studio-ui-kit`). Every gamelabs web game counts as a soft-launch game by
default unless it carries one of those opt-out markers. Exit 1 names missing or stale files; re-run `apply.mjs`.
