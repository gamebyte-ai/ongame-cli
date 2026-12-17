import { AudioService, UpdateManager, UnsubscribeBag, type IInstanceResolver, type IViewController } from '@gamebyte/gamelabsjs/core';
import type { IGameScreenView } from '../views/IGameScreenView';
import { SliceEndCardDemoConfig } from '../SliceEndCardDemoConfig';

export class GameScreenViewController implements IViewController<IGameScreenView> {
  private _audio: AudioService | null = null;
  private _updates: UpdateManager | null = null;
  private _view: IGameScreenView | null = null;
  private _config: SliceEndCardDemoConfig | null = null;
  private readonly _subs = new UnsubscribeBag();

  public inject(resolver: IInstanceResolver): void {
    // Controllers receive the app container. IInputManager is bound only in the view
    // container; resolving it here throws "No binding found for token: IInputManager".
    // Handle pointer input in GameScreenView and extend IGameScreenView to expose input intent.
    this._config = resolver.getInstance(SliceEndCardDemoConfig);
    this._audio = resolver.getInstance(AudioService);
    this._updates = resolver.getInstance(UpdateManager);
  }

  public initialize(view: IGameScreenView): void {
    this._view = view;
    view.connectCelebration(this._audio!, this._updates!);
    this._view.setTitle(this._config!.title);
  }

  public destroy(): void {
    this._subs.flush();
    this._view = null;
    this._config = null;
    this._audio = null;
    this._updates = null;
  }
}
