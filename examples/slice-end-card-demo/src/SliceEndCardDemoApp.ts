import { GamelabsApp, Hud, LogTypes, UIEvents } from '@gamebyte/gamelabsjs/core';
import { Ticker } from 'pixi.js';

import { GameScreenView } from './views/GameScreenView.pixi';
import { GameScreenViewController } from './controllers/GameScreenViewController';

import { SliceEndCardDemoConfig } from './SliceEndCardDemoConfig';
import { SliceEndCardDemoUIIds } from './SliceEndCardDemoUIIds';
import type { FrameDriver } from './testHook';
import type { LayoutNode, LayoutRoot } from './layoutProbe';

export class SliceEndCardDemoApp extends GamelabsApp {
  private readonly _config = new SliceEndCardDemoConfig();

  public constructor(stageEl: HTMLElement) {
    // THE HUD IS CREATED HERE, EXPLICITLY, and that is what lets this file run on either engine entry. The
    // engine's `/core` entry (no three.js — what a 2D game imports) builds no HUD unless it is handed a
    // factory; without one `this.hud` stays null and boot stops on a null `addChild`. The full entry would
    // make this same HUD by default, so passing it changes nothing there.
    super({ mount: stageEl, createHud: (ctx) => Hud.create(stageEl, { logger: ctx.logger }) });

    // PIXI'S `Ticker.shared` IS A SECOND CLOCK, and it is part of a frame. The engine never uses it,
    // but `AnimatedSprite`, `@pixi/layout` containers and `@pixi/ui` components tick on it by
    // default. Left on its own animation-frame callback it runs in an order nobody chose, keeps
    // running while a verifier pauses and never moves when it steps — a stepped capture then shows a
    // sprite cycle that never started, a broken moment in a working game. So it never starts itself
    // (`autoStart` off BEFORE anything can add a listener: Pixi starts an auto-start ticker on the
    // first `add`) and is advanced by the engine's own update, last, with the frame's `dt`. The real
    // loop and `advanceFrame` then drive it identically, and pausing the loop pauses it.
    // `lastTime + dt` keeps it on the frame's clock; `update()` with no argument would read the wall
    // clock instead.
    Ticker.shared.autoStart = false;
    Ticker.shared.stop();
    this.updateManager.register((dtSeconds) => {
      Ticker.shared.update(Ticker.shared.lastTime + dtSeconds * 1000);
    }, Number.MAX_SAFE_INTEGER);
  }

  /**
   * The verification surface's clock handle (`src/testHook.ts`). It lives here, and only here,
   * because a frame is made of members that are `protected` on `GamelabsApp`.
   *
   * `advanceFrame` MUST stay identical to the body of the engine's own rAF tick — today
   * `updateManager.tick(dt)` then `onStep(dt)` then `world.render()`, in that order. If the engine
   * changes what a frame is, change it here too: a stepped frame that differs from a real frame
   * measures something that never happens during play.
   *
   * Gameplay never calls this. Nothing in the game may read it or depend on it.
   */
  public get frameDriver(): FrameDriver {
    return {
      advanceFrame: (dtSeconds: number): void => {
        this.updateManager.tick(dtSeconds);
        this.onStep(dtSeconds);
        this.world?.render();
      },
      startLoop: (): void => this.mainLoop(),
      stopLoop: (): void => this.stopMainLoop(),
    };
  }

  /**
   * The HUD stage the default `__game.layout()` reads (`src/layoutProbe.ts`), or null before `initialize()` made
   * the HUD. gamelabs.js keeps its Pixi application private on `Hud`, so this reads that one field; if a gamelabs.js
   * release renames it, this returns null, `layout()` throws, and the play gate's `layout_fits` says the layout was
   * not measured instead of passing on nothing. Gameplay never calls this.
   */
  public get layoutRoot(): LayoutRoot | null {
    const pixi = (this.hud as unknown as { _app?: { stage?: LayoutNode; canvas?: LayoutRoot['canvas']; screen?: { width: number } } } | null)?._app;
    if (!pixi?.stage || !pixi.canvas) return null;
    return { stage: pixi.stage, canvas: pixi.canvas, screenWidth: pixi.screen?.width ?? 0 };
  }

  /**
   * The HUD's Pixi application, or null before `initialize()` made the HUD. `main.ts` hands it to `watchTaps`
   * (`src/telemetry.ts`) so the deployed analytics count taps on labelled Pixi objects. Same private field as
   * `layoutRoot`; if a gamelabs.js release renames it, this returns null and only the automatic taps stop.
   */
  public get pixiApp(): unknown {
    return (this.hud as unknown as { _app?: unknown } | null)?._app ?? null;
  }

  protected override configureDI(): void {
    // Bind only game-specific config/services here. GamelabsApp already binds
    // UpdateManager and StorageService; binding either again throws "Token is already bound".
    // Reuse this.updateManager in the app, or resolve UpdateManager in a controller's inject().
    this.diContainer.bindInstance(SliceEndCardDemoConfig, this._config);
  }

  protected override configureViews(): void {
    this.viewFactory.registerScreen(SliceEndCardDemoUIIds.GameScreen, GameScreenView, GameScreenViewController);
  }

  protected override postInitialize(): void {
    // Only the HUD is checked: `this.world` is null by design in a 2D game (the `/core` entry makes no 3D
    // world). A 3D game reads `this.world` here and can rely on it — the full entry has created it by now.
    if (!this.hud) {
      this.logger.log('HUD is not initialized', LogTypes.Error);
      throw new Error('HUD is not initialized');
    }

    this.diContainer.getInstance(UIEvents).createScreen(
      SliceEndCardDemoUIIds.GameScreen,
      this._config.transitions.gameScreenEnter,
    );
  }
}
