import type { IScreenView, AudioService, UpdateManager } from '@gamebyte/gamelabsjs/core';

export interface IGameScreenView extends IScreenView {
  connectCelebration(audio: AudioService, updates: UpdateManager): void;
  setTitle(title: string): void;
}
