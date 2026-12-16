import { demo } from './views/GameScreenView.pixi';
import { SliceEndCardDemoApp } from './SliceEndCardDemoApp';
import { installDiagnostics } from './diagnostics';
import { installTestHook } from './testHook';
import { readLayout } from './layoutProbe';
import { selfCheck } from './selfCheck';
import { watchTaps } from './telemetry';

/**
 * NO TOP-LEVEL `await` IN THIS FILE, and BOTH SURFACES PUBLISHED BEFORE `initialize()` IS AWAITED.
 *
 * PixiJS v8 loads its browser-environment extension through a dynamic `import()` inside
 * `Application.init()`. When the bundler has split pixi across several chunks, that import can
 * depend on the ENTRY chunk — which is still evaluating, because it is blocked on a top-level
 * await. The cycle never settles, and it fails in the quietest possible way: no error, no
 * rejection, no 404, no failed network request. Only the `world3d` canvas gets created, `hud2d`
 * never does, and `window.__game` stays undefined.
 *
 * MEASURED, three builds of this template, production bundles served over HTTP:
 *   top-level await + the pixi chunk rule in vite.config.ts .... both canvases, boots fine
 *   async boot()    + the pixi chunk rule ...................... both canvases, boots fine
 *   top-level await + NO chunk rule ............................ `hud2d` never created,
 *                                                                `window.__game` undefined,
 *                                                                CONSOLE COMPLETELY CLEAN
 *
 * So the load-bearing half of the fix is the `manualChunks` rule in `vite.config.ts` — read its
 * comment, and do not delete it. This file is the other half: with the async boot the deadlock has
 * no top-level await to hang on even if the chunking changes under you, and a failure that does
 * happen lands somewhere a human and a headless probe can both see it.
 *
 * The dev server is UNAFFECTED by all of this, which is what makes it expensive: a black screen
 * that only appears in the build you ship, on a page whose console is clean. Verify on
 * `vite preview` / `dist`, never on the dev server — the dev server cannot show you this.
 */
async function boot(): Promise<void> {
  const stage = document.getElementById('stage');
  if (!stage) throw new Error('#stage mount element is missing from index.html');

  const app = new SliceEndCardDemoApp(stage);

  // ORDER IS LOAD-BEARING, and it is not a style choice. `installDiagnostics` ASSIGNS
  // `window.__game`; `installTestHook` GROWS whatever is already there, skipping keys it finds. Run
  // them the other way round and the assignment silently discards the whole drive surface — no
  // error, and `pause`/`step` simply are not there when a verifier reaches for them. Their key sets
  // are disjoint (report vs. clock), so in this order the two compose into one object.
  installDiagnostics(app);

  // The runtime drive surface — read-and-drive only; gameplay never touches it. Pass the game's own
  // `snapshot` / `hitAreas` / `reset` as they come to exist. With none of them `window.__game` still
  // gives `pause` / `resume` / `step`, which is what makes temporal behaviour observable at all.
  // To ship without the surface, remove this line, its import, AND the `surface.markReady()` below,
  // replacing that call with `app.mainLoop()`. `markReady` starts the loop, so dropping only this
  // line leaves `surface` undefined and the game never runs — the previous wording said nothing
  // else depended on it, which was not true of the very next statement.
  // `layout` is passed already: it reads the HUD stage in draw order for the play gate's layout check.
  const surface = installTestHook(app.frameDriver, { layout: () => readLayout(app.layoutRoot), snapshot: () => demo?.snapshot(), hitAreas: () => demo?.hitAreas() ?? [] });

  // Both surfaces are attached BEFORE this await, deliberately. If init hangs or throws, a surface
  // attached afterwards leaves a verifier with nothing at all to read — and "nothing to read" is
  // indistinguishable from "the page never loaded". Attaching first means a hung boot reads as
  // `ready === false`, which is an observable fact rather than an absence.
  //
  // A game with an Analytics switch applies the player's saved "off" HERE, before this first await: `setConsent(false)`
  // from './telemetry'. The deployed SDK starts after this module, and after an await it may already have sent what an
  // earlier visit left queued.
  const font = new FontFace('Lilita One', 'url(fonts/LilitaOne-Regular.ttf)');
  document.fonts.add(await font.load());
  await app.initialize();

  // Taps on labelled Pixi objects are counted by the deployed analytics. A no-op until the game has telemetry.
  watchTaps(app.pixiApp);

  // Starts the loop as well — see `markReady`. Do not also call `app.mainLoop()`.
  surface.markReady();

  // `?test=1` → prints `pass boot`. Each feature adds its own `selfCheck('<feature>', ...)` where it can prove itself.
  selfCheck('boot', surface.ready);
}

void boot().catch((err: unknown) => {
  // A blank canvas with a clean console is the worst outcome to debug, so a boot failure is made
  // visible in three places at once: on the page (for a human), on `globalThis.__bootError` (for a
  // headless probe, which cannot read pixels), and in the console.
  const message = err instanceof Error ? `${err.message}\n\n${err.stack ?? ''}` : String(err);
  (globalThis as { __bootError?: string }).__bootError = message;
  console.error('[game] boot failed', err);

  const stage = document.getElementById('stage');
  if (!stage) return;
  const pane = document.createElement('pre');
  pane.setAttribute('data-boot-error', '');
  pane.style.cssText =
    'position:absolute;inset:0;z-index:9;margin:0;padding:16px;overflow:auto;' +
    'background:#160b0b;color:#ffb4a8;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;' +
    'white-space:pre-wrap;word-break:break-word;';
  pane.textContent = `boot failed\n\n${message}`;
  stage.appendChild(pane);
});
