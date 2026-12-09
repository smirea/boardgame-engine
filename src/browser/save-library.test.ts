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
