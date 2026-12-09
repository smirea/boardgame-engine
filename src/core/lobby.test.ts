import { describe, expect, test } from "bun:test";
import {
  buildLobbyRoomInfo,
  capLobbyDrawings,
  parseLobbyCanvasState,
  parseLobbyRoomInfo,
} from "./lobby.ts";
import type { Stroke } from "./sketch.ts";

describe("lobby room metadata and canvas protocol", () => {
  test("parseLobbyRoomInfo rejects malformed entries and preserves valid listings with player names", () => {
    expect(parseLobbyRoomInfo(null)).toBeNull();
    expect(parseLobbyRoomInfo({ title: "", hostName: "Ada", players: [] })).toBeNull();
    expect(parseLobbyRoomInfo({ title: "Crew", hostName: "Ada", players: [123] })).toBeNull();

    const valid = parseLobbyRoomInfo({
      title: " Friday Crew ",
      hostName: " Ada ",
      players: ["Ada", "Bo", " "],
      maxPlayers: 4,
      status: "March · Turn 2",
      saveId: "save-1",
    });
    expect(valid).toEqual({
      title: "Friday Crew",
      hostName: "Ada",
      players: ["Ada", "Bo"],
      maxPlayers: 4,
      status: "March · Turn 2",
      saveId: "save-1",
    });
  });

  test("buildLobbyRoomInfo keeps published JSON within the signaling attachment size budget", () => {
    const info = buildLobbyRoomInfo({
      title: "A".repeat(120),
      hostName: "Stefan",
      players: ["Stefan", "Ada"],
      meta: { huge: "x".repeat(3000) },
    });
    expect(JSON.stringify(info).length).toBeLessThanOrEqual(1800);
    expect(info.players).toEqual(["Stefan", "Ada"]);
  });

  test("capLobbyDrawings bounds strokes per player, total strokes, and points per stroke while preserving endpoints", () => {
    const longPoints = Array.from({ length: 100 }, (_, i) => ({ x: i, y: i * 2 }));
    const makeStrokes = (prefix: string, count: number): Stroke[] =>
      Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}`, points: longPoints }));

    const capped = capLobbyDrawings(
      { alice: makeStrokes("a", 8), bob: makeStrokes("b", 8) },
      { maxStrokesPerPlayer: 6, maxTotalStrokes: 8, maxPointsPerStroke: 10 },
    );

    const total = Object.values(capped).reduce((sum, list) => sum + list.length, 0);
    expect(total).toBe(8);
    expect(capped["alice"]?.[0]?.points.length).toBe(10);
    expect(capped["alice"]?.[0]?.points[0]).toEqual({ x: 0, y: 0 });
    expect(capped["alice"]?.[0]?.points.at(-1)).toEqual({ x: 99, y: 198 });
  });

  test("parseLobbyCanvasState validates drawing payloads and rejects non-finite points", () => {
    const good = parseLobbyCanvasState({
      drawings: { alice: [{ id: "s1", points: [{ x: 1, y: 2 }] }] },
    });
    expect(good.drawings["alice"]?.[0]?.points).toEqual([{ x: 1, y: 2 }]);
    expect(() =>
      parseLobbyCanvasState({
        drawings: { alice: [{ id: "s1", points: [{ x: Number.NaN, y: 2 }] }] },
      }),
    ).toThrow();
  });
});
