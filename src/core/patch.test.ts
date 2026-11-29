import { describe, expect, test } from "bun:test";
import { applyPatches, diff, frozen, jsonEqual, reconcile, reconciler } from "./patch.ts";

describe("patch and reconcile", () => {
  test("diff and applyPatches round-trip nested objects, deletions, front-shifts, and truncations while preserving untouched references", () => {
    const untouched = frozen({ label: "keep-me", nested: [1, 2, 3] });
    const before = frozen({
      untouched,
      queue: ["a", "b", "c", "d"],
      hand: ["blue", "green", "red", "yellow"],
      meta: { turn: 1, stale: true as boolean | undefined },
    });
    const after = {
      untouched: { label: "keep-me", nested: [1, 2, 3] },
      queue: ["c", "d", "e"],
      hand: ["blue", "red"],
      meta: { turn: 2 },
    };

    const patches = diff(before, after);
    const patched = applyPatches(before, patches);

    expect(jsonEqual(patched, after)).toBe(true);
    expect(patched.untouched).toBe(before.untouched);
  });

  test("reconcile preserves identical references for unchanged subtrees across rebuilt views", () => {
    const keep = reconciler<{ cities: { id: string; cubes: number }[]; active: string }>();
    const first = keep({
      cities: [
        { id: "paris", cubes: 2 },
        { id: "tokyo", cubes: 1 },
      ],
      active: "seat-1",
    });
    const second = keep({
      cities: [
        { id: "paris", cubes: 2 },
        { id: "tokyo", cubes: 3 },
      ],
      active: "seat-1",
    });

    expect(second.cities[0]).toBe(first.cities[0]);
    expect(second.cities[1]).not.toBe(first.cities[1]);
    expect(reconcile(second, structuredClone(second))).toBe(second);
  });
});
