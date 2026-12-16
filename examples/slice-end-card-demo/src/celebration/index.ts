/** Compiling stub. Install template_get({ key: 'template:celebration' }) for the win effect. */
export interface CelebrateOptions {
  intensity?: number;
  palette?: readonly string[];
  reward?: CelebrationReward;
}
export interface CelebrationReward {
  amount: number;
  label: string;
  iconUrl?: string;
}
export interface CelebrationSound {
  enabled(): boolean;
  play(cue: 'win' | 'burst'): void;
}
export class Celebration {
  constructor(_mount: HTMLElement, _sound?: CelebrationSound) {}
  celebrate(_options: CelebrateOptions = {}): void {}
  update(_dtSeconds: number): void {}
  stop(): void {}
  dispose(): void {}
}
