// ongame:studio-effects
/**
 * Studio-standard tile/cell shatter recipe (reference: skills/studio-effects/references/tile-shatter-reference.png).
 * Register as feel:studio-tile-shatter in the game's feel table.
 */

export const STUDIO_TILE_SHATTER_FEEL_ID = 'feel:studio-tile-shatter' as const;

export type ShatterLayerKind = 'fragment' | 'droplet' | 'smoke' | 'streak';

export type StudioTileShatterRecipe = {
  id: typeof STUDIO_TILE_SHATTER_FEEL_ID;
  /** Base tile fill colour (0xRRGGBB) — shards inherit with slight variation. */
  tileColor: number;
  outlineColor: number;
  layers: {
    fragments: { countMin: number; countMax: number; lifeMs: number; speed: number };
    droplets: { countMin: number; countMax: number; delayMs: number; lifeMs: number; colors: number[] };
    smoke: { countMin: number; countMax: number; delayMs: number; lifeMs: number };
    streaks: { count: number; whenFastBreak: boolean };
  };
};

export const defaultStudioTileShatterRecipe = (tileColor: number): StudioTileShatterRecipe => ({
  id: STUDIO_TILE_SHATTER_FEEL_ID,
  tileColor,
  outlineColor: 0x1e293b,
  layers: {
    fragments: { countMin: 4, countMax: 8, lifeMs: 360, speed: 220 },
    droplets: {
      countMin: 6,
      countMax: 14,
      delayMs: 33,
      lifeMs: 520,
      colors: [0x38bdf8, 0x0ea5e9, 0x7dd3fc],
    },
    smoke: { countMin: 2, countMax: 5, delayMs: 50, lifeMs: 420 },
    streaks: { count: 3, whenFastBreak: true },
  },
});

/** Minimal particle spawn surface — games map this to HudParticleEmitter / ParticleManager. */
export type ShatterSpawn = (
  kind: ShatterLayerKind,
  x: number,
  y: number,
  vx: number,
  vy: number,
  lifeMs: number,
  color: number,
  size: number,
) => void;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(arr: T[]) => arr[(Math.random() * arr.length) | 0];

/**
 * Spawn the layered studio shatter at `x`,`y` in screen space. `fastBreak` enables motion streaks.
 * Call from the controller when a tile/cell is destroyed — not from input handlers directly.
 */
export function spawnStudioTileShatter(
  spawn: ShatterSpawn,
  recipe: StudioTileShatterRecipe,
  x: number,
  y: number,
  fastBreak = false,
): void {
  const { layers, tileColor, outlineColor } = recipe;
  const fragN = (layers.fragments.countMin + layers.fragments.countMax) / 2 | 0;
  for (let i = 0; i < fragN; i++) {
    const a = (i / fragN) * Math.PI * 2 + rand(-0.2, 0.2);
    const sp = layers.fragments.speed * rand(0.7, 1.15);
    spawn('fragment', x, y, Math.cos(a) * sp, Math.sin(a) * sp, layers.fragments.lifeMs * rand(0.85, 1.1),
      tileColor, rand(6, 11));
    spawn('fragment', x, y, Math.cos(a) * sp * 0.92, Math.sin(a) * sp * 0.92, layers.fragments.lifeMs * 0.6,
      outlineColor, rand(2, 3));
  }
  const dropN = (layers.droplets.countMin + layers.droplets.countMax) / 2 | 0;
  for (let i = 0; i < dropN; i++) {
    const a = rand(0, Math.PI * 2);
    const sp = rand(80, 200);
    spawn('droplet', x, y, Math.cos(a) * sp, Math.sin(a) * sp - rand(40, 120), layers.droplets.lifeMs,
      pick(layers.droplets.colors), rand(4, 9));
  }
  const smokeN = (layers.smoke.countMin + layers.smoke.countMax) / 2 | 0;
  for (let i = 0; i < smokeN; i++) {
    const a = rand(0, Math.PI * 2);
    spawn('smoke', x, y, Math.cos(a) * rand(20, 60), Math.sin(a) * rand(20, 60) - rand(10, 40),
      layers.smoke.lifeMs, 0xffffff, rand(14, 26));
  }
  if (fastBreak && layers.streaks.whenFastBreak) {
    for (let i = 0; i < layers.streaks.count; i++) {
      const a = rand(-0.8, 0.8);
      spawn('streak', x, y, Math.cos(a) * 280, Math.sin(a) * 280, 120, 0xffffff, rand(3, 5));
    }
  }
}