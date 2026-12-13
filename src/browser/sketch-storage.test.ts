import { describe, expect, test } from "bun:test";
import { cleanStoredDrawings, parseStoredDrawings } from "./sketch-storage.ts";

describe("sketch drawing storage helpers", () => {
  test("parseStoredDrawings keeps valid strokes and drops corrupted or empty entries", () => {
    const validStroke = {
      id: "s1",
      points: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ],
    };
    const parsed = parseStoredDrawings({
      p1: [validStroke],
      p2: [],
      p3: [{ id: 123, points: "bad" }],
    });
    expect(parsed).toEqual({ p1: [validStroke] });
    expect(parseStoredDrawings(null)).toEqual({});
    expect(parseStoredDrawings([])).toEqual({});
  });

  test("cleanStoredDrawings drops empty layers and clones stroke arrays", () => {
    const stroke = { id: "s1", points: [{ x: 0, y: 0 }] };
    const source = { p1: [stroke], p2: [] };
    const cleaned = cleanStoredDrawings(source);
    expect(cleaned).toEqual({ p1: [stroke] });
    expect(cleaned.p1).not.toBe(source.p1);
  });
});
