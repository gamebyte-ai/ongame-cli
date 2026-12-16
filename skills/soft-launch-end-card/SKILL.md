---
name: soft-launch-end-card
description: Before building or changing a soft-launch game's level-win end card — use the standard com.pg.slice end-card choreography preceded by a game-specific dimensional letter-by-letter logo transition; apply.mjs copies the shell modules, check.mjs verifies soft-launch web games ship it by default unless a custom end-card design was requested.
---

**Every soft-launch game uses the standard end-card choreography by default** unless the user explicitly
requested a custom end-card design. Do not invent a one-off victory layout or different timing for a soft launch.

**What stays identical across every soft-launch game (measured from `com.pg.slice`, `v_332x520b`):**
- Dark scrim fade over paused gameplay, pooled multi-color radial fireworks, coin-stack drop + golden sparkles,
  reward count pop, concurrent two-line letter-by-letter `"Level N / Completed"` title, milestone icon + right-to-left
  progress bar reveal + increment, and glossy 3D green `"Continue"` CTA pop-in.

**What changes per game:**
1. **The game's logo** (two-line wordmark or `logoArt` sprite) and palette.
2. **The pre-end-card logo animation** (`PreEndCardTransition` or `DimensionalLogoIntro.mechanicVfx`): dimensional,
   letter-by-letter, and themed to the game's core mechanic, leading seamlessly into the standard end card at `1833 ms`.

## 1. Install the shell modules

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/shell/endCardChoreography.ts` (pure timing, easing, and responsive layout — zero Pixi dependency) and
`src/shell/softLaunchEndCard.ts` (PixiJS v8 `SoftLaunchEndCard` and `DimensionalLogoIntro`).
A second run refreshes stale copies. It never overwrites a same-named file without the
`// ongame:soft-launch-end-card` marker: it exits 2 and writes nothing.

For Unity or another non-Pixi engine, read `shell/endCardChoreography.ts` and reproduce the exact timing table and
normalized layout ratios below.

## 2. Exact choreography timeline (measured from `v_332x520b` & `v_wro3lhza`)

| phase / beat | start | duration | motion & layout |
|---|---:|---:|---|
| Dark scrim (`#060912`) | `0 ms` | `233 ms` | alpha `0 -> 0.86`, swallows taps on gameplay behind |
| Pre-end-card mechanic VFX pass 1 | `0 ms` | `167 ms` | core-mechanic reveal pass across logo (`y = 0.39`) |
| Logo backplate pop | `0 ms` | `167 ms` | scale `0.25 -> 1.00` (`easeOutBack`) |
| Logo line 1 letter-by-letter | `100 ms` | `140 ms`/char | `38 ms` stagger, dimensional scale-pop + slight tilt |
| Background fireworks | `167 ms` | loop (`460 ms`) | pooled multi-color radial bursts (gold, magenta, blue, green) |
| Pre-end-card mechanic VFX pass 2 | `333 ms` | `100 ms` | second mechanic pass under line 1 |
| Logo line 2 letter-by-letter | `433 ms` | `140 ms`/char | `38 ms` stagger, punchy overshoot (`2.25`) |
| Framing swoosh ring + glint | `567 ms` | `200 ms` | ring scales `0.82 -> 1.00`; specular glint sweeps `733–866 ms` |
| Logo hold -> anticipation -> exit | `1667 ms` | `166 ms` | pulse `1.00 -> 1.16` (`67 ms`), collapse `1.16 -> 0` (`100 ms`) |
| Coin stack cascade (`8` coins) | `1833 ms` | `467 ms` | staggered drop + `easeOutBounce` into 3-pile stack (`y = 0.509`) |
| `"Level N"` / `"Completed"` title | `2200 ms` | `120 ms`/char | **both lines pop left-to-right concurrently**, `40 ms` stagger (`y = 0.172 / 0.258`) |
| Reward count + coin sparkles | `2300 ms` | `67 ms` | bold white count pops (`y = 0.552`) + twinkling golden sparkles |
| Milestone icon / crate pop | `2500 ms` | `167 ms` | right-hand reward crate pops (`x = 0.795`, `y = 0.692`) |
| Milestone progress bar reveal | `2700 ms` | `133 ms` | pill track expands right-to-left (`scaleX 0 -> 1`) out from crate |
| Primary `"Continue"` CTA pop | `2833 ms` | `133 ms` | glossy green 3D pill (`y = 0.785`, hit >= `44 px`), interactive after pop |
| Optional `"Watch ad: 2x"` CTA pop | `2913 ms` | `133 ms` | glossy blue pill (`y = 0.870`), always labelled `"Watch ad: ..."` |
| Milestone fill increment | `3333 ms` | `134 ms` | bar slides `from -> to` (e.g. `8/10 -> 9/10`) with crate glow pulse |

## 3. Game-specific pre-end-card logo transition rule

Before the standard end card appears (`0 -> 1833 ms`), **every game plays its own short dimensional logo transition
themed to its core mechanic**, then collapses cleanly into the coin cascade at `1833 ms`:
- **Slicer / cutter**: bright blade slashes sweep across line 1 (`0 ms`) and line 2 (`333 ms`) — built-in default.
- **Match-3 / tile pop**: gem/tile burst radiates along each popping letter, then snaps into the backplate.
- **Block / cube puzzle**: letters drop or snap together as bevelled blocks with micro-dust puffs.
- **Sort / pour / paint**: colour ribbon or liquid splash arcs behind the letters before the specular ring locks.
- **Runner / car / shooter**: drift skid, target lock or muzzle streak sweeps across the title lines.

Customize via `logo.mechanicVfx` on the built-in `DimensionalLogoIntro`, or pass a custom `PreEndCardTransition`
into `slots.preEndCard`:

```ts
import { SoftLaunchEndCard } from './shell/softLaunchEndCard.js';

const endCard = new SoftLaunchEndCard({
  coinTexture: gameCoinTexture,       // optional: game's own coin art
  milestoneIcon: gameChestSprite,     // optional: game's own unlock crate
  // preEndCard: customTransition,    // optional: full PreEndCardTransition override
});
popupLayer.addChild(endCard);
endCard.resize(viewW, viewH, safeInsets);

endCard.onContinue = () => goToNextLevel();
endCard.show({
  level: currentLevel,
  rewardCoins: 20,
  logo: {
    topWord: 'CUBE',
    bottomWord: 'LAND',
    palette: { backplateTop: 0x2c8dff, backplateBottom: 0x0f47b8, slashColor: 0x62d6ff },
    mechanicVfx: (ev) => drawGameMechanicSweep(ev), // themed to this game's core verb
  },
  milestone: { from: 8, to: 9, total: 10 },
  // Only pass watchAdOffer when the game's 2X rewarded-ad rule enables it on this level:
  watchAdOffer: show2xOffer ? { label: 'Watch ad: 2x', multiplier: 2, onWatchAd: () => runRewarded2x() } : undefined,
});

// In your frame loop (dt in seconds):
endCard.update(dt);
```

- Every soft glow, button face and bar fill uses **one shape with one `FillGradient`** (`skills/gradients/SKILL.md`).
- Honour `prefers-reduced-motion` via `endCard.setReducedMotion(true)`.
- An optional rewarded-ad offer must always state `Watch ad` and name its reward (`normalizeWatchAdLabel` enforces this).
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
