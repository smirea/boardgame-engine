import { createAssetLoader } from "../browser/assets.ts";

export function createSvelteAssetLoader(manifest, options) {
  const loader = createAssetLoader(manifest, options);
  let state = $state.raw(loader.progress());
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
    get: (key) => {
      void version;
      return loader.get(key);
    },
    status: (key) => {
      void version;
      return loader.status(key);
    },
    error: (key) => {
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
