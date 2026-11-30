export type ReplayLibraryConfig<
  RecordType,
  State,
  Summary extends Record<KeyPath, string>,
  KeyPath extends string = "id",
> = {
  dbName: string;
  keyPath?: KeyPath;
  debugId?: string | null;
  keyOf: (record: RecordType) => string;
  stepCountOf: (record: RecordType) => number;
  summarize: (
    record: RecordType,
    state: State,
    previous: Summary | undefined,
  ) => Summary | null;
  summaryStepsOf: (summary: Summary) => number;
  debounceMs?: number;
};

export type ReplayLibrary<
  RecordType,
  State,
  Summary extends Record<KeyPath, string>,
  KeyPath extends string = "id",
> = {
  keep: (record: RecordType, state: State) => Promise<void>;
  keepSoon: (record: RecordType, state: State) => void;
  flush: () => Promise<void>;
  list: () => Promise<Summary[]>;
  get: (id: string) => Promise<RecordType>;
  delete: (id: string) => Promise<void>;
};

const SUMMARIES_STORE = "games";
const RECORDS_STORE = "records";

// Persists full game recordings in IndexedDB (which outgrow localStorage), isolated per `debugId`.
export function createReplayLibrary<
  RecordType,
  State,
  Summary extends Record<KeyPath, string>,
  KeyPath extends string = "id",
>(
  config: ReplayLibraryConfig<RecordType, State, Summary, KeyPath>,
): ReplayLibrary<RecordType, State, Summary, KeyPath> {
  const keyPath = (config.keyPath ?? "id") as KeyPath;
  const debounceMs = config.debounceMs ?? 1000;
  const fullDbName = config.debugId ? `${config.dbName}-DEBUG_ID=${config.debugId}` : config.dbName;

  const openDb = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(fullDbName, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(SUMMARIES_STORE)) {
          request.result.createObjectStore(SUMMARIES_STORE, { keyPath });
        }
        if (!request.result.objectStoreNames.contains(RECORDS_STORE)) {
          request.result.createObjectStore(RECORDS_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("The replay database could not be opened"));
    });

  async function run<T>(
    mode: IDBTransactionMode,
    work: (transaction: IDBTransaction) => IDBRequest<T> | void,
  ): Promise<T> {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction([SUMMARIES_STORE, RECORDS_STORE], mode);
      const request = work(transaction);
      transaction.oncomplete = () => {
        db.close();
        resolve(request ? request.result : (undefined as T));
      };
      transaction.onerror = transaction.onabort = () => {
        db.close();
        reject(transaction.error ?? new Error("The replay database refused the change"));
      };
    });
  }

  const keep = async (record: RecordType, state: State): Promise<void> => {
    const id = config.keyOf(record);
    const previous = await run<Summary | undefined>("readonly", (tx) =>
      tx.objectStore(SUMMARIES_STORE).get(id),
    );
    if (previous && config.summaryStepsOf(previous) > config.stepCountOf(record)) return;
    const summary = config.summarize(record, state, previous);
    if (!summary) return;
    const key = summary[keyPath];
    await run<void>("readwrite", (tx) => {
      tx.objectStore(SUMMARIES_STORE).put(summary);
      tx.objectStore(RECORDS_STORE).put(record, key);
    });
  };

  let pending: { record: RecordType; state: State } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = async (): Promise<void> => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const next = pending;
    pending = null;
    if (next) {
      await keep(next.record, next.state).catch((error) => {
        console.warn("The replay recording could not be saved:", error);
      });
    }
  };

  const keepSoon = (record: RecordType, state: State): void => {
    if (pending && pending.record !== record) void flush();
    pending = { record, state };
    timer ??= setTimeout(() => void flush(), debounceMs);
  };

  return {
    keep,
    keepSoon,
    flush,
    list: () =>
      run<Summary[]>("readonly", (tx) => tx.objectStore(SUMMARIES_STORE).getAll()),
    get: async (id) => {
      const record = await run<RecordType | undefined>("readonly", (tx) =>
        tx.objectStore(RECORDS_STORE).get(id),
      );
      if (!record) throw new Error(`Replay recording "${id}" not found`);
      return record;
    },
    delete: (id) =>
      run<void>("readwrite", (tx) => {
        tx.objectStore(SUMMARIES_STORE).delete(id);
        tx.objectStore(RECORDS_STORE).delete(id);
      }),
  };
}
