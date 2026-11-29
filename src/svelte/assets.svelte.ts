import { createAssetLoader } from "../browser/assets.ts";
import type {
  AssetLoader,
  AssetManifest,
  AssetProgress,
  AssetStatus,
  AssetValueOf,
} from "../browser/assets.ts";

export type SvelteAssetLoader<M extends AssetManifest> = AssetLoader<M> & {
  readonly state: AssetProgress;
  readonly version: number;
};

export function createSvelteAssetLoader<const M extends AssetManifest>(
  manifest: M,
  options?: { concurrency?: number },
): SvelteAssetLoader<M> {
  const loader = createAssetLoader(manifest, options);
  let state = $state.raw<AssetProgress>(loader.progress());
  let version = $state(0);

  const unsub = loader.subscribe((next) => {
    state = next;
    version += 1;
  });

  return {
    get state() {
      return state;
    },
    get version() {
      return version;
    },
    load: (key) => loader.load(key),
    loadMany: (keys) => loader.loadMany(keys),
    loadGroup: (group) => loader.loadGroup(group),
    loadPriority: (priority) => loader.loadPriority(priority),
    loadAll: () => loader.loadAll(),
    preloadIdle: (keysOrGroup) => loader.preloadIdle(keysOrGroup),
    get: <K extends keyof M & string>(key: K): AssetValueOf<M[K]> | undefined => {
      void version;
      return loader.get(key);
    },
    status: <K extends keyof M & string>(key: K): AssetStatus => {
      void version;
      return loader.status(key);
    },
    error: <K extends keyof M & string>(key: K): string | undefined => {
      void version;
      return loader.error(key);
    },
    progress: (keys) => {
      void version;
      return loader.progress(keys);
    },
    subscribe: (listener) => loader.subscribe(listener),
    evict: (key) => loader.evict(key),
    dispose: () => {
      unsub();
      loader.dispose();
    },
  };
}
