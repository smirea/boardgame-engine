import type { AssetLoader, AssetManifest, AssetProgress } from "../browser/assets.ts";

export type SvelteAssetLoader<M extends AssetManifest> = AssetLoader<M> & {
  readonly state: AssetProgress;
  readonly version: number;
};

export declare function createSvelteAssetLoader<const M extends AssetManifest>(
  manifest: M,
  options?: { concurrency?: number },
): SvelteAssetLoader<M>;
