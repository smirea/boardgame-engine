export type AssetPriority = "critical" | "normal" | "lazy";

export type AssetStatus = "idle" | "loading" | "loaded" | "error";

export type AssetDescriptor<T = unknown> = {
  readonly kind: "image" | "json" | "text" | "buffer" | "font" | "custom";
  readonly group?: string | undefined;
  readonly priority?: AssetPriority | undefined;
  load(signal: AbortSignal): Promise<T>;
  dispose?(value: T): void;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AssetManifest = Record<string, AssetDescriptor<any>>;

export type AssetValueOf<D> = D extends AssetDescriptor<infer T> ? T : never;

export type AssetMetaOptions = {
  group?: string;
  priority?: AssetPriority;
};

export function imageAsset(
  url: string,
  options?: AssetMetaOptions & { crossOrigin?: string; decode?: boolean },
): AssetDescriptor<HTMLImageElement> {
  return {
    kind: "image",
    group: options?.group,
    priority: options?.priority,
    load: (signal) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        if (signal.aborted) {
          reject(new DOMException("Asset load aborted", "AbortError"));
          return;
        }
        const img = new Image();
        if (options?.crossOrigin !== undefined) img.crossOrigin = options.crossOrigin;
        const onAbort = () => {
          img.src = "";
          reject(new DOMException("Asset load aborted", "AbortError"));
        };
        signal.addEventListener("abort", onAbort, { once: true });
        img.onload = () => {
          signal.removeEventListener("abort", onAbort);
          if (options?.decode !== false && typeof img.decode === "function") {
            img
              .decode()
              .then(() => resolve(img))
              .catch(() => resolve(img));
          } else {
            resolve(img);
          }
        };
        img.onerror = () => {
          signal.removeEventListener("abort", onAbort);
          reject(new Error(`Failed to load image asset: ${url}`));
        };
        img.src = url;
      }),
  };
}

export function jsonAsset<T = unknown>(
  url: string,
  options?: AssetMetaOptions & { init?: RequestInit },
): AssetDescriptor<T> {
  return {
    kind: "json",
    group: options?.group,
    priority: options?.priority,
    load: async (signal) => {
      const response = await fetch(url, { ...options?.init, signal });
      if (!response.ok) {
        throw new Error(`Failed to load JSON asset ${url}: HTTP ${response.status}`);
      }
      return (await response.json()) as T;
    },
  };
}

export function textAsset(
  url: string,
  options?: AssetMetaOptions & { init?: RequestInit },
): AssetDescriptor<string> {
  return {
    kind: "text",
    group: options?.group,
    priority: options?.priority,
    load: async (signal) => {
      const response = await fetch(url, { ...options?.init, signal });
      if (!response.ok) {
        throw new Error(`Failed to load text asset ${url}: HTTP ${response.status}`);
      }
      return await response.text();
    },
  };
}

export function bufferAsset(
  url: string,
  options?: AssetMetaOptions & { init?: RequestInit },
): AssetDescriptor<ArrayBuffer> {
  return {
    kind: "buffer",
    group: options?.group,
    priority: options?.priority,
    load: async (signal) => {
      const response = await fetch(url, { ...options?.init, signal });
      if (!response.ok) {
        throw new Error(`Failed to load binary asset ${url}: HTTP ${response.status}`);
      }
      return await response.arrayBuffer();
    },
  };
}

export function fontAsset(
  descriptor: string,
  options?: AssetMetaOptions & { text?: string },
): AssetDescriptor<FontFace[]> {
  return {
    kind: "font",
    group: options?.group,
    priority: options?.priority,
    load: async () => {
      if (typeof document === "undefined" || !("fonts" in document)) return [];
      return await document.fonts.load(descriptor, options?.text);
    },
  };
}

export function customAsset<T>(
  load: (signal: AbortSignal) => Promise<T>,
  options?: AssetMetaOptions & { dispose?: (value: T) => void },
): AssetDescriptor<T> {
  return {
    kind: "custom",
    group: options?.group,
    priority: options?.priority,
    load,
    ...(options?.dispose ? { dispose: options.dispose } : {}),
  };
}

export type AssetProgress = {
  readonly total: number;
  readonly loaded: number;
  readonly loading: number;
  readonly failed: number;
  readonly progress: number;
  readonly ready: boolean;
  readonly errors: Readonly<Record<string, string>>;
};

export type AssetLoader<M extends AssetManifest> = {
  load: <K extends keyof M & string>(key: K) => Promise<AssetValueOf<M[K]>>;
  loadMany: <K extends keyof M & string>(keys: readonly K[]) => Promise<void>;
  loadGroup: (group: string) => Promise<void>;
  loadPriority: (priority: AssetPriority) => Promise<void>;
  loadAll: () => Promise<void>;
  preloadIdle: (keysOrGroup?: readonly (keyof M & string)[] | string) => () => void;
  get: <K extends keyof M & string>(key: K) => AssetValueOf<M[K]> | undefined;
  status: <K extends keyof M & string>(key: K) => AssetStatus;
  error: <K extends keyof M & string>(key: K) => string | undefined;
  progress: (keys?: readonly (keyof M & string)[]) => AssetProgress;
  subscribe: (listener: (progress: AssetProgress) => void) => () => void;
  evict: <K extends keyof M & string>(key: K) => void;
  dispose: () => void;
};

type IdleCallbackWindow = {
  requestIdleCallback?: (cb: (deadline: { timeRemaining: () => number }) => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

export function createAssetLoader<const M extends AssetManifest>(
  manifest: M,
  options?: { concurrency?: number },
): AssetLoader<M> {
  const concurrency = Math.max(1, options?.concurrency ?? 6);
  const allKeys = Object.keys(manifest) as (keyof M & string)[];

  const values = new Map<string, unknown>();
  const statuses = new Map<string, AssetStatus>();
  const errors = new Map<string, string>();
  const inflight = new Map<string, Promise<unknown>>();
  const listeners = new Set<(progress: AssetProgress) => void>();
  const idleCancels = new Set<() => void>();
  const controller = new AbortController();

  for (const key of allKeys) statuses.set(key, "idle");

  const computeProgress = (subset?: readonly (keyof M & string)[]): AssetProgress => {
    const keys = subset ?? allKeys;
    let loaded = 0;
    let loading = 0;
    let failed = 0;
    const errMap: Record<string, string> = {};
    for (const key of keys) {
      const st = statuses.get(key) ?? "idle";
      if (st === "loaded") loaded++;
      else if (st === "loading") loading++;
      else if (st === "error") {
        failed++;
        const msg = errors.get(key);
        if (msg) errMap[key] = msg;
      }
    }
    const total = keys.length;
    return {
      total,
      loaded,
      loading,
      failed,
      progress: total === 0 ? 1 : loaded / total,
      ready: total === 0 || loaded === total,
      errors: errMap,
    };
  };

  const notify = () => {
    const snap = computeProgress();
    for (const listener of listeners) listener(snap);
  };

  const load = <K extends keyof M & string>(key: K): Promise<AssetValueOf<M[K]>> => {
    if (!(key in manifest)) {
      return Promise.reject(new Error(`Unknown asset key: "${key}"`));
    }
    if (statuses.get(key) === "loaded") {
      return Promise.resolve(values.get(key) as AssetValueOf<M[K]>);
    }
    const existing = inflight.get(key);
    if (existing) return existing as Promise<AssetValueOf<M[K]>>;

    const desc = manifest[key]!;
    statuses.set(key, "loading");
    errors.delete(key);
    notify();

    const promise = desc
      .load(controller.signal)
      .then((value) => {
        inflight.delete(key);
        if (controller.signal.aborted) {
          desc.dispose?.(value);
          return value;
        }
        values.set(key, value);
        statuses.set(key, "loaded");
        notify();
        return value;
      })
      .catch((err: unknown) => {
        inflight.delete(key);
        if (!controller.signal.aborted) {
          statuses.set(key, "error");
          errors.set(key, err instanceof Error ? err.message : String(err));
          notify();
        }
        throw err;
      });

    inflight.set(key, promise);
    return promise as Promise<AssetValueOf<M[K]>>;
  };

  const loadMany = async <K extends keyof M & string>(keys: readonly K[]): Promise<void> => {
    const queue = [...new Set(keys)];
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      while (cursor < queue.length && !controller.signal.aborted) {
        const next = queue[cursor++]!;
        await load(next);
      }
    });
    await Promise.all(workers);
  };

  const keysForGroup = (group: string) =>
    allKeys.filter((key) => manifest[key]!.group === group);

  const keysForPriority = (priority: AssetPriority) =>
    allKeys.filter((key) => (manifest[key]!.priority ?? "normal") === priority);

  const preloadIdle = (keysOrGroup?: readonly (keyof M & string)[] | string): (() => void) => {
    const keys =
      keysOrGroup === undefined
        ? allKeys
        : typeof keysOrGroup === "string"
          ? keysForGroup(keysOrGroup)
          : keysOrGroup;
    const queue = keys.filter((key) => statuses.get(key) === "idle");
    let cancelled = false;
    let handle: number | ReturnType<typeof setTimeout> | null = null;
    const win = globalThis as unknown as IdleCallbackWindow;

    const schedule = () => {
      if (cancelled || controller.signal.aborted || queue.length === 0) return;
      const run = () => {
        handle = null;
        if (cancelled || controller.signal.aborted) return;
        const next = queue.shift();
        if (!next) return;
        void load(next)
          .catch(() => {})
          .finally(() => schedule());
      };
      if (typeof win.requestIdleCallback === "function") {
        handle = win.requestIdleCallback(run, { timeout: 2000 });
      } else {
        handle = setTimeout(run, 120);
      }
    };

    const cancel = () => {
      cancelled = true;
      if (handle !== null) {
        if (typeof win.cancelIdleCallback === "function" && typeof handle === "number") {
          win.cancelIdleCallback(handle);
        } else {
          clearTimeout(handle as ReturnType<typeof setTimeout>);
        }
        handle = null;
      }
      idleCancels.delete(cancel);
    };

    idleCancels.add(cancel);
    schedule();
    return cancel;
  };

  return {
    load,
    loadMany,
    loadGroup: (group) => loadMany(keysForGroup(group)),
    loadPriority: (priority) => loadMany(keysForPriority(priority)),
    loadAll: () => loadMany(allKeys),
    preloadIdle,
    get: <K extends keyof M & string>(key: K) => values.get(key) as AssetValueOf<M[K]> | undefined,
    status: (key) => statuses.get(key) ?? "idle",
    error: (key) => errors.get(key),
    progress: computeProgress,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    evict: (key) => {
      if (values.has(key)) {
        const val = values.get(key);
        manifest[key]?.dispose?.(val);
        values.delete(key);
      }
      statuses.set(key, "idle");
      errors.delete(key);
      notify();
    },
    dispose: () => {
      controller.abort();
      for (const cancel of Array.from(idleCancels)) cancel();
      idleCancels.clear();
      for (const [key, val] of values) {
        manifest[key]?.dispose?.(val);
      }
      values.clear();
      inflight.clear();
      listeners.clear();
    },
  };
}
