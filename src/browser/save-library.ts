export type SavedGameSummary<Meta = Record<string, unknown>> = {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly players: readonly string[];
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly meta?: Meta;
};

export type SavedGameEntry<Save, Meta = Record<string, unknown>> = {
  readonly summary: SavedGameSummary<Meta>;
  readonly save: Save;
};

export type SaveDescription<Meta = Record<string, unknown>> = {
  readonly defaultName?: string;
  readonly subtitle: string;
  readonly players: readonly string[];
  readonly meta?: Meta;
};

export type SaveLibraryBackend<Save, Meta = Record<string, unknown>> = {
  listSummaries(): Promise<SavedGameSummary<Meta>[]>;
  getSummary(id: string): Promise<SavedGameSummary<Meta> | null>;
  getSave(id: string): Promise<unknown>;
  putEntry(summary: SavedGameSummary<Meta>, save: Save): Promise<void>;
  putSummary(summary: SavedGameSummary<Meta>): Promise<void>;
  deleteEntry(id: string): Promise<void>;
};

export type SaveLibraryStorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type SaveLibraryConfig<Save, Meta = Record<string, unknown>> = {
  dbName: string;
  debugId?: string | null;
  parseSave: (raw: unknown) => Save;
  describe: (save: Save) => SaveDescription<Meta>;
  debounceMs?: number;
  backend?: SaveLibraryBackend<Save, Meta>;
  pendingStorage?: SaveLibraryStorageLike | null;
  now?: () => number;
  createId?: () => string;
};

export type SaveLibrary<Save, Meta = Record<string, unknown>> = {
  list(): Promise<SavedGameSummary<Meta>[]>;
  get(id: string): Promise<SavedGameEntry<Save, Meta> | null>;
  put(input: { id: string; save: Save; name?: string }): Promise<SavedGameSummary<Meta>>;
  putSoon(input: { id: string; save: Save; name?: string }, options?: { stash?: boolean }): void;
  flush(): Promise<void>;
  rename(id: string, name: string): Promise<SavedGameSummary<Meta> | null>;
  delete(id: string): Promise<void>;
  importJson(raw: unknown, name?: string): Promise<SavedGameEntry<Save, Meta>>;
  dispose(): void;
};

const SUMMARIES_STORE = "summaries";
const SAVES_STORE = "saves";

type PendingSnapshot = {
  id: string;
  name?: string;
  save: unknown;
  updatedAt: number;
};

/** In-memory backend for unit tests and non-browser environments. */
export function createMemorySaveBackend<
  Save,
  Meta = Record<string, unknown>,
>(): SaveLibraryBackend<Save, Meta> {
  const summaries = new Map<string, SavedGameSummary<Meta>>();
  const saves = new Map<string, Save>();
  return {
    async listSummaries() {
      return [...summaries.values()].map((entry) => structuredClone(entry));
    },
    async getSummary(id) {
      const entry = summaries.get(id);
      return entry ? structuredClone(entry) : null;
    },
    async getSave(id) {
      const raw = saves.get(id);
      return raw === undefined ? undefined : structuredClone(raw);
    },
    async putEntry(summary, save) {
      summaries.set(summary.id, structuredClone(summary));
      saves.set(summary.id, structuredClone(save));
    },
    async putSummary(summary) {
      summaries.set(summary.id, structuredClone(summary));
    },
    async deleteEntry(id) {
      summaries.delete(id);
      saves.delete(id);
    },
  };
}

function createIndexedDbSaveBackend<Save, Meta = Record<string, unknown>>(
  fullDbName: string,
): SaveLibraryBackend<Save, Meta> {
  const openDb = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(fullDbName, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(SUMMARIES_STORE)) {
          request.result.createObjectStore(SUMMARIES_STORE, { keyPath: "id" });
        }
        if (!request.result.objectStoreNames.contains(SAVES_STORE)) {
          request.result.createObjectStore(SAVES_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("The saved games database could not be opened"));
    });

  async function run<T>(
    mode: IDBTransactionMode,
    work: (transaction: IDBTransaction) => IDBRequest<T> | void,
  ): Promise<T> {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction([SUMMARIES_STORE, SAVES_STORE], mode);
      const request = work(transaction);
      transaction.oncomplete = () => {
        db.close();
        resolve(request ? request.result : (undefined as T));
      };
      transaction.onerror = transaction.onabort = () => {
        db.close();
        reject(transaction.error ?? new Error("The saved games database refused the change"));
      };
    });
  }

  return {
    listSummaries: () =>
      run<SavedGameSummary<Meta>[]>("readonly", (tx) => tx.objectStore(SUMMARIES_STORE).getAll()),
    getSummary: async (id) => {
      const found = await run<SavedGameSummary<Meta> | undefined>("readonly", (tx) =>
        tx.objectStore(SUMMARIES_STORE).get(id),
      );
      return found ?? null;
    },
    getSave: (id) =>
      run<unknown>("readonly", (tx) => tx.objectStore(SAVES_STORE).get(id)),
    putEntry: (summary, save) =>
      run<void>("readwrite", (tx) => {
        tx.objectStore(SUMMARIES_STORE).put(summary);
        tx.objectStore(SAVES_STORE).put(save, summary.id);
      }),
    putSummary: (summary) =>
      run<void>("readwrite", (tx) => {
        tx.objectStore(SUMMARIES_STORE).put(summary);
      }),
    deleteEntry: (id) =>
      run<void>("readwrite", (tx) => {
        tx.objectStore(SUMMARIES_STORE).delete(id);
        tx.objectStore(SAVES_STORE).delete(id);
      }),
  };
}

/**
 * Browser-local library of saved games/campaigns in IndexedDB, isolated per `debugId`.
 * Every player (host, peer, or solo) writes games they participate in here so anyone can resume or re-host later
 * with zero server-side persistence.
 */
export function createSaveLibrary<Save, Meta = Record<string, unknown>>(
  config: SaveLibraryConfig<Save, Meta>,
): SaveLibrary<Save, Meta> {
  const debounceMs = config.debounceMs ?? 500;
  const fullDbName = config.debugId ? `${config.dbName}-DEBUG_ID=${config.debugId}` : config.dbName;
  const pendingKey = `${fullDbName}:pending`;
  const backend = config.backend ?? createIndexedDbSaveBackend<Save, Meta>(fullDbName);
  const now = config.now ?? (() => Date.now());
  const createId = config.createId ?? (() => crypto.randomUUID());
  const pendingStorage: SaveLibraryStorageLike | null =
    config.pendingStorage !== undefined
      ? config.pendingStorage
      : typeof sessionStorage !== "undefined"
        ? sessionStorage
        : null;

  type Write = { id: string; save: Save; name?: string; updatedAt: number };
  let pending: Write | null = null;
  let inFlight: Write | null = null;
  let writeTail = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let recovery: Promise<void> | undefined;
  const stampKey = `${fullDbName}:last-write`;
  let lastStamp = -Infinity;
  const observe = (stamp: number) => {
    if (!Number.isFinite(stamp) || stamp <= lastStamp) return;
    lastStamp = stamp;
    try {
      pendingStorage?.setItem(stampKey, String(stamp));
    } catch {
      // Database writes still work when the tab cannot keep a recovery copy.
    }
  };

  // A fresh instance can receive a synchronous pagehide save before its first database read.
  const nextStamp = () => {
    try {
      const stored = pendingStorage?.getItem(stampKey);
      if (stored && Number.isSafeInteger(Number(stored))) lastStamp = Math.max(lastStamp, Number(stored));
    } catch {
      // Keep ordering writes in memory when session storage is unavailable.
    }
    observe(Math.max(lastStamp + 1, now()));
    return lastStamp;
  };

  const stashPendingSync = () => {
    const latest = pending ?? inFlight;
    if (!latest || !pendingStorage) return;
    try {
      const payload: PendingSnapshot = {
        id: latest.id,
        ...(latest.name !== undefined ? { name: latest.name } : {}),
        save: latest.save,
        updatedAt: latest.updatedAt,
      };
      pendingStorage.setItem(pendingKey, JSON.stringify(payload));
    } catch {
      // sessionStorage full or unavailable: best-effort safety net only.
    }
  };

  const clearPendingSync = (id: string, updatedAt: number) => {
    if (!pendingStorage) return;
    try {
      const raw = pendingStorage.getItem(pendingKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PendingSnapshot>;
      if (parsed.id === id && (parsed.updatedAt ?? 0) <= updatedAt) {
        pendingStorage.removeItem(pendingKey);
      }
    } catch {
      // An unavailable storage area must not turn a committed database write into a failure.
    }
  };

  const commit = async (input: Write, restoring: boolean): Promise<SavedGameSummary<Meta>> => {
    const stamp = input.updatedAt;
    const existing = await backend.getSummary(input.id);
    if (existing) observe(existing.updatedAt);
    if (restoring && existing && existing.updatedAt >= stamp) {
      clearPendingSync(input.id, stamp);
      return existing;
    }
    const validated = restoring ? input.save : config.parseSave(input.save);
    const description = config.describe(validated);
    const explicitName = input.name?.trim();
    const resolvedName =
      explicitName || existing?.name || description.defaultName?.trim() || "Saved game";
    const summary: SavedGameSummary<Meta> = {
      id: input.id,
      name: resolvedName,
      subtitle: description.subtitle,
      players: [...description.players],
      createdAt: existing?.createdAt ?? stamp,
      updatedAt: Math.max(existing?.updatedAt ?? 0, stamp),
      ...(description.meta !== undefined ? { meta: description.meta } : {}),
    };
    await backend.putEntry(summary, validated);
    clearPendingSync(summary.id, stamp);
    return summary;
  };

  // Reserve the order before any database read. A pagehide flush may arrive in the same tick.
  const enqueue = <T>(action: () => Promise<T>, ready?: Promise<void>) => {
    const result = Promise.all([writeTail, ready]).then(action);
    writeTail = result.then(() => {}, () => {});
    return result;
  };

  const writeEntry = (input: Write, options: { ready?: Promise<void>; restoring?: boolean } = {}) => {
    inFlight = input;
    return enqueue(() => commit(input, !!options.restoring), options.ready).finally(() => {
      if (inFlight === input) inFlight = null;
    });
  };

  const restoreSnapshot = async (): Promise<void> => {
    if (!pendingStorage) return;
    let raw: string | null;
    try {
      raw = pendingStorage.getItem(pendingKey);
    } catch {
      return;
    }
    if (!raw) return;
    let snapshot: PendingSnapshot;
    let save: Save;
    try {
      snapshot = JSON.parse(raw) as PendingSnapshot;
      if (typeof snapshot.id !== "string" || !snapshot.id || snapshot.save === undefined) {
        throw new Error("Invalid pending save snapshot");
      }
      save = config.parseSave(snapshot.save);
    } catch (error) {
      console.warn("Dropped unreadable pending save snapshot:", error);
      try {
        pendingStorage.removeItem(pendingKey);
      } catch {
        // The browser may have disabled session storage.
      }
      return;
    }
    const stamp = Number.isFinite(snapshot.updatedAt) ? snapshot.updatedAt : nextStamp();
    observe(stamp);
    await writeEntry({
      id: snapshot.id,
      save,
      ...(typeof snapshot.name === "string" ? { name: snapshot.name } : {}),
      updatedAt: stamp,
    }, { restoring: true });
  };

  // Every reader must wait for recovery. Never let a transient database failure expose an older turn.
  const reconcilePending = () =>
    (recovery ??= restoreSnapshot().finally(() => { recovery = undefined; }));

  const flush = async (): Promise<void> => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const next = pending;
    pending = null;
    if (!next) return writeTail;
    await writeEntry(next).catch((error) => {
      console.warn("Could not save game to browser library:", error);
    });
  };

  const onPageHide = () => {
    stashPendingSync();
    void flush();
  };
  if (typeof addEventListener === "function") {
    addEventListener("pagehide", onPageHide);
  }

  return {
    async list() {
      await flush();
      await reconcilePending();
      const items = await backend.listSummaries();
      for (const item of items) observe(item.updatedAt);
      return items.toSorted((a, b) => b.updatedAt - a.updatedAt);
    },

    async get(id) {
      await flush();
      await reconcilePending();
      const [summary, rawSave] = await Promise.all([backend.getSummary(id), backend.getSave(id)]);
      if (summary) observe(summary.updatedAt);
      if (!summary || rawSave === undefined) return null;
      try {
        return { summary, save: config.parseSave(rawSave) };
      } catch (error) {
        console.warn(`Saved game "${id}" is incompatible with this build:`, error);
        return null;
      }
    },

    async put(input) {
      const ready = reconcilePending();
      if (pending?.id === input.id) {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        pending = null;
      }
      return writeEntry({ ...input, updatedAt: nextStamp() }, { ready });
    },

    putSoon(input, options) {
      if (pending && pending.id !== input.id) void flush();
      pending = { ...input, updatedAt: nextStamp() };
      if (options?.stash) stashPendingSync();
      timer ??= setTimeout(() => void flush(), debounceMs);
    },

    flush,

    async rename(id, name) {
      void flush();
      const ready = reconcilePending();
      const stamp = nextStamp();
      return enqueue(async () => {
        const cleaned = name.trim();
        if (!cleaned) return null;
        const existing = await backend.getSummary(id);
        if (!existing) return null;
        observe(existing.updatedAt);
        const updated = { ...existing, name: cleaned, updatedAt: Math.max(stamp, existing.updatedAt) };
        await backend.putSummary(updated);
        return updated;
      }, ready);
    },

    async delete(id) {
      if (pending?.id === id) {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        pending = null;
      }
      const ready = reconcilePending();
      const stamp = nextStamp();
      return enqueue(async () => {
        await backend.deleteEntry(id);
        clearPendingSync(id, stamp);
      }, ready);
    },

    async importJson(raw, name) {
      await reconcilePending();
      const parsedJson = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
      const save = config.parseSave(parsedJson);
      const id = createId();
      const summary = await writeEntry({
        id,
        updatedAt: nextStamp(),
        save,
        ...(name !== undefined ? { name } : {}),
      });
      return { summary, save };
    },

    dispose() {
      stashPendingSync();
      void flush();
      if (typeof removeEventListener === "function") {
        removeEventListener("pagehide", onPageHide);
      }
    },
  };
}
