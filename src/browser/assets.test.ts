import { describe, expect, test } from "bun:test";
import { createAssetLoader, customAsset } from "./assets.ts";

describe("asset loader", () => {
  test("createAssetLoader deduplicates concurrent loads, retries after failure, and enforces concurrency limits", async () => {
    let callsA = 0;
    let callsB = 0;
    let active = 0;
    let maxActive = 0;

    const track = async <T>(value: T): Promise<T> => {
      active++;
      maxActive = Math.max(maxActive, active);
      await Promise.resolve();
      active--;
      return value;
    };

    const loader = createAssetLoader(
      {
        a: customAsset(async () => {
          callsA++;
          return track("alpha");
        }),
        b: customAsset(async () => {
          callsB++;
          if (callsB === 1) throw new Error("transient");
          return track("beta");
        }),
        c: customAsset(async () => track("gamma")),
        d: customAsset(async () => track("delta")),
      },
      { concurrency: 2 },
    );

    const [a1, a2] = await Promise.all([loader.load("a"), loader.load("a")]);
    expect(a1).toBe("alpha");
    expect(a2).toBe("alpha");
    expect(callsA).toBe(1);

    await expect(loader.load("b")).rejects.toThrow("transient");
    expect(loader.status("b")).toBe("error");
    expect(await loader.load("b")).toBe("beta");
    expect(loader.status("b")).toBe("loaded");

    await loader.loadMany(["c", "d"]);
    expect(maxActive).toBeLessThanOrEqual(2);
    expect(loader.progress().ready).toBe(true);
    loader.dispose();
  });
});
