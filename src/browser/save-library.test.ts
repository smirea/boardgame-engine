import { describe, expect, test } from "bun:test";
import { createMemorySaveBackend, createSaveLibrary } from "./save-library.ts";
import type { SaveLibraryStorageLike } from "./save-library.ts";

type FakeSave = { v: number; turn: number; players: string[] };

const parseFakeSave = (raw: unknown): FakeSave => {
  const value = raw as Partial<FakeSave> | null;
  if (!value || value.v !== 1 || typeof value.turn !== "number" || !Array.isArray(value.players)) {
    throw new Error("invalid save");
  }
  return { v: 1, turn: value.turn, players: value.players.map(String) };
};

function memoryStorage(): SaveLibraryStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

const turn = (n: number) => ({ id: "c", save: { v: 1, turn: n, players: ["Bo"] } });

function recoveryLibrary(backend: ReturnType<typeof createMemorySaveBackend<FakeSave>>, pendingStorage: SaveLibraryStorageLike) {
  return createSaveLibrary<FakeSave>({
    dbName: "recovery",
    backend,
    pendingStorage,
    debounceMs: 60_000,
    now: () => 50,
    parseSave: parseFakeSave,
    describe: (save) => ({ subtitle: String(save.turn), players: save.players }),
  });
}

describe("save library", () => {
  test("saves preserve createdAt and custom names across updates and list newest-updated first", async () => {
    let clock = 1000;
    const library = createSaveLibrary<FakeSave>({
      dbName: "test-saves",
      backend: createMemorySaveBackend(),
      pendingStorage: null,
      parseSave: parseFakeSave,
      describe: (save) => ({
        defaultName: `Turn ${save.turn}`,
        subtitle: `Turn ${save.turn}`,
        players: save.players,
      }),
      now: () => (clock += 100),
    });

    const first = await library.put({
      id: "camp-1",
      name: "Friday Crew",
      save: { v: 1, turn: 1, players: ["Ada", "Bo"] },
    });
    await library.put({
      id: "camp-2",
      name: "Solo Run",
      save: { v: 1, turn: 3, players: ["Ada"] },
    });
    const updated = await library.put({
      id: "camp-1",
      save: { v: 1, turn: 2, players: ["Ada", "Bo", "Cy"] },
    });

    expect(updated.createdAt).toBe(first.createdAt);
    expect(updated.name).toBe("Friday Crew");
    expect(updated.players).toEqual(["Ada", "Bo", "Cy"]);

    const listed = await library.list();
    expect(listed.map((entry) => entry.id)).toEqual(["camp-1", "camp-2"]);

    const renamed = await library.rename("camp-1", "Saturday Crew");
    expect(renamed?.name).toBe("Saturday Crew");
    expect((await library.get("camp-1"))?.save.turn).toBe(2);

    await library.delete("camp-2");
    expect((await library.list()).map((entry) => entry.id)).toEqual(["camp-1"]);
    library.dispose();
  });

  test("importJson validates raw JSON and assigns a fresh save id", async () => {
    const library = createSaveLibrary<FakeSave>({
      dbName: "test-import",
      backend: createMemorySaveBackend(),
      pendingStorage: null,
      parseSave: parseFakeSave,
      describe: (save) => ({ subtitle: `Turn ${save.turn}`, players: save.players }),
      createId: () => "imported-1",
    });

    const imported = await library.importJson(
      JSON.stringify({ v: 1, turn: 7, players: ["Stefan"] }),
      "Recovered",
    );
    expect(imported.summary.id).toBe("imported-1");
    expect(imported.summary.name).toBe("Recovered");
    expect((await library.get("imported-1"))?.save.turn).toBe(7);

    await expect(library.importJson('{"v":999}')).rejects.toThrow("invalid save");
    library.dispose();
  });

  test("a failed recovery keeps even a same-tick snapshot until all readers can open the new turn", async () => {
    let offline = false;
    const backend = createMemorySaveBackend<FakeSave>();
    const storage = memoryStorage();
    const open = () => recoveryLibrary({
      ...backend,
      async putEntry(summary, save) {
        if (offline) throw new Error("Storage unavailable");
        await backend.putEntry(summary, save);
      },
    }, storage);
    const library = open();
    await library.put(turn(4));
    offline = true;
    library.putSoon(turn(5), { stash: true });
    await library.flush();
    const reopened = open();
    try {
      const readers = await Promise.allSettled([library.get("c"), reopened.list(), reopened.get("c")]);
      expect(readers.every(result => result.status === "rejected")).toBe(true);
      offline = false;
      expect((await reopened.get("c"))?.save.turn).toBe(5);
      expect((await library.get("c"))?.save.turn).toBe(5);
    } finally {
      library.dispose();
      reopened.dispose();
    }
  });

  test("a new turn queued during a save survives both the earlier write and reopening the library", async () => {
    const backend = createMemorySaveBackend<FakeSave>();
    const pendingStorage = memoryStorage();
    const open = () => recoveryLibrary(backend, pendingStorage);
    const library = open();
    const first = library.put(turn(1));
    library.putSoon(turn(2), { stash: true });
    await Promise.all([first, library.flush()]);
    library.dispose();
    const reopened = open();
    try {
      expect((await reopened.get("c"))?.save.turn).toBe(2);
      const previous = reopened.put(turn(3));
      reopened.putSoon(turn(4), { stash: true });
      await previous;
      expect((await reopened.get("c"))?.save.turn).toBe(4);
    } finally {
      reopened.dispose();
    }
  });

  test("renaming a campaign cannot supersede a later stashed turn", async () => {
    const backend = createMemorySaveBackend<FakeSave>();
    const stored = memoryStorage();
    const save = recoveryLibrary(backend, stored);
    await save.put(turn(1));
    const read = backend.getSummary;
    const entered = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    backend.getSummary = async (id) => {
      const result = await read(id);
      entered.resolve();
      await resume.promise;
      return result;
    };
    const rename = save.rename("c", "Crew");
    await entered.promise;
    save.putSoon(turn(2), { stash: true });
    resume.resolve();
    await rename;
    const reopened = recoveryLibrary(backend, stored);
    try {
      const result = await reopened.get("c");
      expect(result?.summary.name).toBe("Crew");
      expect(result?.save.turn).toBe(2);
    } finally {
      save.dispose();
      reopened.dispose();
    }
  });

  test("deleting a campaign cancels its queued save even while another campaign is writing", async () => {
    const library = recoveryLibrary(createMemorySaveBackend(), memoryStorage());
    const writing = library.put({ ...turn(1), id: "other" });
    library.putSoon(turn(2));
    const deleting = library.delete("c");
    await Promise.all([writing, deleting, library.flush()]);
    expect(await library.get("c")).toBeNull();
    expect((await library.get("other"))?.save.turn).toBe(1);
    library.dispose();
  });

  test("a tab reopened before the clock catches up keeps its first new turn", async () => {
    const backend = createMemorySaveBackend<FakeSave>();
    const stored = memoryStorage();
    const original = recoveryLibrary(backend, stored);
    await original.put(turn(1));
    await original.put(turn(2));
    original.dispose();
    const next = recoveryLibrary(backend, stored);
    next.putSoon(turn(3), { stash: true });
    const reopened = recoveryLibrary(backend, stored);
    try {
      expect((await reopened.get("c"))?.save.turn).toBe(3);
    } finally {
      next.dispose();
      reopened.dispose();
    }
  });

  test("reconciles a pending reload snapshot stashed synchronously when dispose interrupts a debounced write", async () => {
    const backend = createMemorySaveBackend<FakeSave>();
    const pendingStorage = memoryStorage();
    let clock = 5000;

    const first = createSaveLibrary<FakeSave>({
      dbName: "test-reload",
      backend,
      pendingStorage,
      debounceMs: 60_000,
      parseSave: parseFakeSave,
      describe: (save) => ({ subtitle: `Turn ${save.turn}`, players: save.players }),
      now: () => (clock += 100),
    });

    await first.put({ id: "c1", name: "Crew", save: { v: 1, turn: 1, players: ["Ada"] } });
    first.putSoon({ id: "c1", save: { v: 1, turn: 9, players: ["Ada", "Bo"] } });
    // Simulate sudden unload stashing pending snapshot synchronously before timer fires.
    first.dispose();

    const reopened = createSaveLibrary<FakeSave>({
      dbName: "test-reload",
      backend,
      pendingStorage,
      parseSave: parseFakeSave,
      describe: (save) => ({ subtitle: `Turn ${save.turn}`, players: save.players }),
      now: () => (clock += 100),
    });

    const recovered = await reopened.get("c1");
    expect(recovered?.save.turn).toBe(9);
    expect(recovered?.summary.players).toEqual(["Ada", "Bo"]);
    reopened.dispose();
  });
});
