// ongame:studio-ui-kit - written by the onGame studio-ui-kit skill (apply.mjs). Change the skill, not this copy.
/** Studio-grade Royal Blue & Gold art asset manifest and texture registry.
 *
 * `apply.mjs` copies the 32 forge-generated PNGs into `public/assets/studio-ui-kit/`.
 * Call `await loadStudioKitAssets()` during boot/splash so every screen, button, panel, ribbon,
 * HUD pill and nav icon renders with the finished glossy art. Components fall back cleanly to
 * the kit's vector gradients when rendered before textures finish loading.
 */
import * as PIXI from 'pixi.js';

export const STUDIO_ASSET_FILES = Object.freeze({
  'backdrop-royal': 'backdrop-royal.png',
  'btn-blue': 'btn-blue.png',
  'btn-green': 'btn-green.png',
  'btn-purple': 'btn-purple.png',
  'btn-red': 'btn-red.png',
  'coins-chest': 'coins-chest.png',
  'coins-large': 'coins-large.png',
  'coins-medium': 'coins-medium.png',
  'coins-small': 'coins-small.png',
  'icon-ad': 'icon-ad.png',
  'icon-avatar': 'icon-avatar.png',
  'icon-booster-magnet': 'icon-booster-magnet.png',
  'icon-booster-wand': 'icon-booster-wand.png',
  'icon-broken-heart': 'icon-broken-heart.png',
  'icon-close': 'icon-close.png',
  'icon-coin': 'icon-coin.png',
  'icon-gift': 'icon-gift.png',
  'icon-heart-inf': 'icon-heart-inf.png',
  'icon-heart': 'icon-heart.png',
  'icon-home': 'icon-home.png',
  'icon-lock': 'icon-lock.png',
  'icon-no-ads': 'icon-no-ads.png',
  'icon-plus': 'icon-plus.png',
  'icon-settings': 'icon-settings.png',
  'icon-shop': 'icon-shop.png',
  'icon-star-empty': 'icon-star-empty.png',
  'icon-star': 'icon-star.png',
  'no-ads-hero': 'no-ads-hero.png',
  'panel-frame': 'panel-frame.png',
  'ribbon-red': 'ribbon-red.png',
  'ribbon-royal': 'ribbon-royal.png',
  'splash-crest': 'splash-crest.png',
} as const);

export type StudioAssetKey = keyof typeof STUDIO_ASSET_FILES;
export type StudioKitTextureMap = Partial<Record<StudioAssetKey, PIXI.Texture>>;

export const STUDIO_DEFAULT_ASSETS_PATH = './assets/studio-ui-kit';

const loaded: StudioKitTextureMap = {};
let inflight: Promise<StudioKitTextureMap> | null = null;

/** Preloads every studio UI kit PNG from `basePath` (default `./assets/studio-ui-kit`). Safe to call repeatedly. */
export async function loadStudioKitAssets(
  basePath = STUDIO_DEFAULT_ASSETS_PATH,
  onProgress?: (ratio: number) => void,
): Promise<StudioKitTextureMap> {
  const keys = Object.keys(STUDIO_ASSET_FILES) as StudioAssetKey[];
  const pending = keys.filter((k) => !loaded[k]);
  if (pending.length === 0) {
    onProgress?.(1);
    return loaded;
  }
  if (inflight) return inflight;
  const prefix = basePath.replace(/\/+$/, '');
  let done = keys.length - pending.length;
  inflight = Promise.all(pending.map(async (key) => {
    const url = `${prefix}/${STUDIO_ASSET_FILES[key]}`;
    try {
      const tex = await PIXI.Assets.load<PIXI.Texture>(url);
      if (tex) loaded[key] = tex;
    } finally {
      done += 1;
      onProgress?.(done / keys.length);
    }
  })).then(() => loaded).finally(() => { inflight = null; });
  return inflight;
}

/** Registers preloaded textures directly (useful in custom asset pipelines or tests). */
export function registerStudioKitTextures(map: StudioKitTextureMap): void {
  Object.assign(loaded, map);
}

/** Returns the loaded studio texture for `key`, or `null` if `loadStudioKitAssets` has not completed yet. */
export function studioTexture(key: StudioAssetKey): PIXI.Texture | null {
  return loaded[key] ?? null;
}

/** Creates a centred sprite for `key`, proportionally fit inside `maxW x maxH` when sizes are given. */
export function studioSprite(key: StudioAssetKey, maxW?: number, maxH?: number): PIXI.Sprite | null {
  const tex = studioTexture(key);
  if (!tex) return null;
  const sprite = new PIXI.Sprite(tex);
  sprite.anchor.set(0.5);
  if (maxW !== undefined) {
    const targetH = maxH ?? maxW;
    const scale = Math.min(maxW / Math.max(1, tex.width), targetH / Math.max(1, tex.height));
    sprite.scale.set(scale);
  }
  return sprite;
}

export interface StudioNineSliceInsets {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Minimum native span before scaling the whole slice down so ornate corners never collide. */
  minWidth?: number;
  minHeight?: number;
}

/** Creates a centred `NineSliceSprite` that scales smoothly down to compact pills without squashing corners. */
export function createStudioNineSlice(
  key: StudioAssetKey,
  width: number,
  height: number,
  insets: StudioNineSliceInsets,
): PIXI.NineSliceSprite | null {
  const tex = studioTexture(key);
  if (!tex) return null;
  const sprite = new PIXI.NineSliceSprite({
    texture: tex,
    leftWidth: insets.left,
    topHeight: insets.top,
    rightWidth: insets.right,
    bottomHeight: insets.bottom,
  });
  sprite.anchor.set(0.5);
  resizeStudioNineSlice(sprite, width, height, insets);
  return sprite;
}

export function resizeStudioNineSlice(
  sprite: PIXI.NineSliceSprite,
  width: number,
  height: number,
  insets: StudioNineSliceInsets,
): void {
  const minW = insets.minWidth ?? insets.left + insets.right + 16;
  const minH = insets.minHeight ?? insets.top + insets.bottom + 16;
  const scale = Math.min(1, width / minW, height / minH);
  sprite.scale.set(scale);
  sprite.width = width / scale;
  sprite.height = height / scale;
}
