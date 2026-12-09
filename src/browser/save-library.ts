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
  putSoon(input: { id: string; save: Save; name?: string }): void;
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

  let pending: { id: string; save: Save; name?: string; updatedAt: number } | null = null;
  let inFlight: { id: string; save: Save; name?: string; updatedAt: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let reconciled = false;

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
      pendingStorage.removeItem(pendingKey);
    }
  };

  const writeEntry = async (input: {
    id: string;
    save: Save;
    name?: string;
    updatedAt?: number;
  }): Promise<SavedGameSummary<Meta>> => {
    const validated = config.parseSave(input.save);
    const description = config.describe(validated);
    const existing = await backend.getSummary(input.id);
    const stamp = input.updatedAt ?? now();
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
    const tracked = { id: input.id, save: validated, name: resolvedName, updatedAt: summary.updatedAt };
    inFlight = tracked;
    try {
      await backend.putEntry(summary, validated);
      clearPendingSync(summary.id, summary.updatedAt);
      return summary;
    } finally {
      if (inFlight === tracked) inFlight = null;
    }
  };

  const reconcilePending = async (): Promise<void> => {
    if (reconciled) return;
    reconciled = true;
    if (!pendingStorage) return;
    let raw: string | null = null;
    try {
      raw = pendingStorage.getItem(pendingKey);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const snapshot = JSON.parse(raw) as Partial<PendingSnapshot>;
      if (typeof snapshot.id !== "string" || !snapshot.id || snapshot.save === undefined) {
        pendingStorage.removeItem(pendingKey);
        return;
      }
      const existing = await backend.getSummary(snapshot.id);
      const stamp = typeof snapshot.updatedAt === "number" ? snapshot.updatedAt : now();
      if (!existing || existing.updatedAt < stamp) {
        await writeEntry({
          id: snapshot.id,
          save: config.parseSave(snapshot.save),
          ...(typeof snapshot.name === "string" ? { name: snapshot.name } : {}),
          updatedAt: stamp,
        });
      }
    } catch (error) {
      console.warn("Dropped unreadable pending save snapshot:", error);
    } finally {
      try {
        pendingStorage.removeItem(pendingKey);
      } catch {
        // ignore
      }
    }
  };

  const flush = async (): Promise<void> => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const next = pending;
    pending = null;
    if (!next) return;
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
      await reconcilePending();
      await flush();
      const items = await backend.listSummaries();
      return items.toSorted((a, b) => b.updatedAt - a.updatedAt);
    },

    async get(id) {
      await reconcilePending();
      await flush();
      const [summary, rawSave] = await Promise.all([backend.getSummary(id), backend.getSave(id)]);
      if (!summary || rawSave === undefined) return null;
      try {
        return { summary, save: config.parseSave(rawSave) };
      } catch (error) {
        console.warn(`Saved game "${id}" is incompatible with this build:`, error);
        return null;
      }
    },

    async put(input) {
      await reconcilePending();
      if (pending?.id === input.id) {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        pending = null;
      }
      return writeEntry(input);
    },

    putSoon(input) {
      if (pending && pending.id !== input.id) void flush();
      pending = { ...input, updatedAt: now() };
      timer ??= setTimeout(() => void flush(), debounceMs);
    },

    flush,

    async rename(id, name) {
      await reconcilePending();
      await flush();
      const cleaned = name.trim();
      if (!cleaned) return null;
      const existing = await backend.getSummary(id);
      if (!existing) return null;
      const updated: SavedGameSummary<Meta> = {
        ...existing,
        name: cleaned,
        updatedAt: now(),
      };
      await backend.putSummary(updated);
      return updated;
    },

    async delete(id) {
      await reconcilePending();
      if (pending?.id === id) {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        pending = null;
      }
      clearPendingSync(id, Number.MAX_SAFE_INTEGER);
      await backend.deleteEntry(id);
    },

    async importJson(raw, name) {
      await reconcilePending();
      const parsedJson = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
      const save = config.parseSave(parsedJson);
      const id = createId();
      const summary = await writeEntry({
        id,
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
