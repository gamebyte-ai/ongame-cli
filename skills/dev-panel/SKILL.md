---
name: dev-panel
description: Before shipping a gamelabs web game — install the studio in-game DEV panel (draggable DEV button, level jump, win/lose, speed slider, resources, custom hooks, two-tap save wipe) for dev and web previews, and strip it completely from store builds (`MODE !== 'store'`).
---

**Every gamelabs web game ships the studio in-game DEV panel in dev and web previews, and strips it from store builds.**
Testers use it to jump straight to any level or scene, win or lose on demand, change speed, top up resources, trigger
game-specific mechanics and reset the tutorial or save without replaying earlier stages.

## 1. Install the module

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/dev/DevPanel.ts`. A second run refreshes stale copies.
It never overwrites a same-named file without the `// ongame:dev-panel` marker: it exits 2 and writes nothing.

## 2. Wire it and strip it from store builds

Mount the panel into the game's root container (the element holding the canvas) behind `import.meta.env.MODE !== 'store'`
and a dynamic `import()`. Vite replaces that guard with `false` during `vite build --mode store` and drops the module
from the store bundle completely.

```ts
if (import.meta.env.MODE !== 'store') {
  void import('./dev/DevPanel.js').then(({ mountDevPanel }) => {
    mountDevPanel(
      {
        state: () => ({
          level: save.level,
          coins: save.coins,
          lives: save.lives,
          maxLives: save.maxLives,
          phase: flow.phase,
          testMode: debug.testMode,
        }),
        scenes: () => CHAPTERS.map((c) => ({ name: c.name, level: c.startLevel })),
        setLevel: (n) => flow.jumpToLevel(n),
        winRound: () => flow.winActiveRound(),
        loseRound: () => flow.loseActiveRound(),
        setTestMode: (on) => { debug.testMode = on; },
        speed: () => sim.timeScale,
        setSpeed: (s) => { sim.timeScale = s; },
        addCoins: (n) => wallet.addCoins(n),
        addBoosters: (n) => wallet.addAllBoosters(n),
        setLives: (n) => wallet.setLives(n),
        resetTutorial: () => tutorial.reset(),
        resetSave: () => { saveStore.wipe(); location.reload(); },
        sections: () => [
          {
            key: 'board',
            title: 'Board',
            rows: [[{ label: 'Spawn obstacle', onClick: () => board.spawnTestObstacle(), tone: 'go' }]],
          },
        ],
      },
      hostElement,
      { storagePrefix: 'mygame' },
    );
  });
}
```

- Pass only the hooks this game supports; omitted hooks hide their buttons and sections cleanly.
- Use `sections()` for game-specific shortcuts (pack scenes, obstacle tests, chest fill, upgrades, daily reward reset).
- Keep all mutations inside the game's own managers/controllers through `DevHooks`; never bypass the save model.

## 3. Panel rules

- **DOM overlay above the canvas:** the panel mounts into the DOM host (`z-index: 20/21`), never into Pixi or Three, so no
  screen layout has to know about it. It stops `pointerdown`, `pointerup`, `pointermove`, `mousedown`, `mouseup`,
  `click`, `touchstart`, `touchend`, `wheel`, `keydown` and `keyup` propagation so taps never leak to the game.
- **Draggable toggle:** a tap opens or closes the sheet; dragging past 6 px moves the `DEV` button anywhere on screen and
  saves its fractional `{ x, y }` position in `localStorage` under `<storagePrefix>.dev.pos`, outside the game save.
  The sheet opens below or above the button depending on space and scrolls inside its bounds.
- **Foldable sections (`play_gate`-safe):** only `"level"` starts open by default so the open sheet fits mobile screens
  with no scrolled-away buttons. Open sections persist under `<storagePrefix>.dev.sections`.
- **Two-tap save wipe:** `Wipe Save` asks for a second tap within 3 seconds (`wipeConfirmMs`) before calling `resetSave`.
- **Studio bottom-bar Dev tab:** games wearing `skills/studio-ui-kit/` can also expose the panel as a bottom tab via `studioBottomTabs(baseTabs, { ...STUDIO_DEV_TAB, icon }, import.meta.env.MODE !== 'store')` so testers can jump straight into Dev controls from the lobby nav in dev/preview builds.
- **Zero store footprint:** never statically import `DevPanel.ts` at the top of `src/main.ts` or `App.ts`. Always guard
  a dynamic `import()` with `import.meta.env.MODE !== 'store'`. `skills/store-build/store-check.mjs` fails any store
  build whose shipped JS contains dev-panel code.

## 4. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 1 lists a missing or stale `src/dev/DevPanel.ts`. `/make-game` runs this for gamelabs web games, and
`skills/store-build/store-check.mjs` verifies the panel does not leak into store builds.
