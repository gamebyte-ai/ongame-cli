---
name: battle-fx
description: Before a Three.js game shows a fight, a spell, a weapon swing, an explosion, a shield, a beam, a heal, smoke, a portal or a danger area on the ground — copy the matching ready-made effect from the 75 bundled here, without being asked, instead of drawing particles by hand.
---

75 finished battle effects for Three.js web games, bundled with the plugin. No template, picture or download is needed.
An enemy that shows holes and loses limbs is `wobble-fx/damage/` in `skills/shader-skills/SKILL.md`; use it together
with a hit from here. For PixiJS, Unity and small taps and pops, follow `skills/juice/SKILL.md`.

## Pick

Names in the first two columns come from `spells.js`: `createSpell('fireball', options)`. Names in the last column are
files with one default export: `import makeShield from './energy-shield.js'`.

| The moment | Calm or small | Strong | Showpiece, one at a time |
|---|---|---|---|
| A shot that flies | `plasma-bolt` `arcane-missile` `frost-wheel` `shadow-glaive` `spiral-gale` | `fireball` `electric-magic-arrow-strike` | `flame-magic-bolt` |
| A beam between two points | `continuous-beam` `pulse-beam` `soul-siphon` `venom-stream` | `charged-beam` `radiant-beam` `arc-ray` | `sustained-arc` |
| A hit or an explosion | `energy-burst` `smoke-puff` `ice-shatter` `comic-ink-arcs` (file) | `fire-explosion` `flame-surge` `billowing-airburst` `shockwave` | `starblade-explosion` `colorful-big-explosion` `crimson-slash-hit` |
| A strike from above | `thunder-strike` `frost-lance-rain` | `golden-chain-rain` `arcane-arrow-rain` `sacred-relic-descent` | `meteor-strike` `dark-lightning` `ice-sword-summon` |
| A swing | `azure-sweep` `spatial-sweep` | `weapon-smear` `spatial-smear` | `fierce-slash` |
| A shield or a parry | `magic-barrier` `prism-parry` | `prism-guard` | `energy-shield` `aegis-weave` |
| A heal or a revive | `healing-field` | `revival-bloom` | `verdant-restoration` |
| An area that harms or holds | `burning-ground` `frost-field` `venom-pool` `quicksand-seal` `binding-curse` `thorn-crown` | `arcane-matrix` `magma-fissure` `tidal-surge` | `black-hole` `dimensional-rend` |
| A whirlwind | `wind-vortex` `dust-devil` | `fire-vortex` `energy-vortex` | `energy-tornado` |
| A portal or a charge-up | `astral-gate` | `astral-convergence` | |
| Smoke, steam, fog, grass | `smoke-column` `steam-jet` `ground-fog` `painterly-grass` | | `interactive-ground-fog` |
| A warning before an attack | | | `spell-indicator-circle` `-rectangle` `-sector` |
| The whole picture flashes on a hit | | | `impact-frame` |

Match `docs/ART_DIRECTION.md`: set `color` on a spell. Use one or two families in a game, so the player learns what each means.

## Install

Copy `LICENSE`, `battle-fx.js`, the files you picked and the `runtime/` file each one imports into `src/fx/battle/`. Keep the
comment at the top of each file: it lists that effect's calls. Use `three` 0.187.0, the only version tested here.
`spells.js` needs `runtime/legacy.js`, 160 KB gzipped for all 56 spells, so load it with `import()` behind the loading
screen. The other files are 3 to 38 KB each. To look first, serve this folder and open `demo.html?fx=fireball`.

## Use

```js
import { createBattleFx } from './fx/battle/battle-fx.js';
const fx = createBattleFx(scene);
fx.load('boom', () => createSpell('fire-explosion', { size: 0.7, color: '#ff5c26' }), 3);   // three may burn at once
fx.load('bolt', () => createSpell('fireball', { size: 0.6 }), 4);
await fx.warm(renderer, camera);                  // on the loading screen, or the first hit stutters
fx.play('boom', enemy.position);                  // the spot on the ground; a third value turns it, in radians
const bolt = fx.play('bolt', hand);               // hand: a Vector3 at chest height
bolt.setDirection(aim, 12);                       // a Vector3 and metres per second
bolt.hit(point, normal);                          // it bursts and ends
// each frame: fx.update(dt, camera); renderer.render(scene, camera);     on a restart: fx.clear()
```

- **Ends by itself or not.** Bursts end alone. Bolts, beams, areas, whirlwinds, smoke and shields run until `stop()`
  or, for a bolt, `hit()`. Keep what `play` returned and stop it, also when its owner dies.
- **Height.** Areas and bursts take the ground. Bolts, beams and `billowing-airburst` take chest height.
- **Direction.** Spell bolts and beams lie along X until `setDirection` or `setEndpoints(from, to)`. `flame-magic-bolt`
  flies along -Z. Call either one after each `play`.
- **Swings.** `weapon-smear` and `spatial-smear` need `attachWeapon(sword, { base: [0, 0, 0], tip: [0, 1, 0] })`.
- **Size.** The default suits a person about 2 units tall: 1, but 0.35 for `meteor-strike` and 1.5 for `black-hole`.
  The smoke of `meteor-strike` still hides the fighters for about a second: use it as the last blow.
- **Damage is the game's.** No effect knows who was hit. Take the moment from the comment in its file or
  `onImpact`, never from `finished`, which means that nothing is left to see.
- **Own renderer.** `interactive-ground-fog` needs `prepare(renderer)` once and its `render(renderer, scene, camera)` in
  place of `renderer.render`. `aegis-weave`, `sustained-arc`, `verdant-restoration`, `fierce-slash` and
  `crimson-slash-hit` glow more with theirs, but play without. Only one `render` can run per frame, and it switches
  tone mapping off.
- **`impact-frame`** is a pass for `EffectComposer`, placed before `OutputPass`. Call `pass.trigger({ x, y })`, 0 to 1 on
  the screen. It flashes strongly: keep it for a boss hit, at most once in 3 seconds, and switch it off with the
  game's reduced-motion setting.

## Phones

An effect takes 3 to 23 draw calls and up to 34,000 triangles; `billowing-airburst` has 74,000 and `meteor-strike`
80,000. It was not timed on a real phone. Load only what the level uses, keep copies low, lower `density` and
`detail` first, and hold 55 fps at 390×844 with the busiest fight on screen. Give each hit its sound
(`sound_request`) and a short shake from `skills/juice/SKILL.md`.

## Source

Adapted from `https://github.com/00vchannel/00GameDevs-VFX-Library` (MIT) at commit `b8df661d2d4adb07199e5d3e043acf66080cb7e5`.
The pool, the warm-up and the ground height are ours. Ship `LICENSE` with the game.
