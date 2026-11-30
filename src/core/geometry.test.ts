import { describe, expect, test } from "bun:test";
import {
  crossesLineSegment,
  layoutMapLabels,
  layoutMapNotes,
  polylineCrossingsCount,
  polylinesCross,
  samplePolyline,
  segmentsCross,
} from "./geometry.ts";

describe("board geometry and layout", () => {
  test("segmentsCross excludes shared endpoints while crossesLineSegment counts a vertex pass once", () => {
    expect(
      segmentsCross({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }),
    ).toBe(false);
    expect(
      segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }),
    ).toBe(true);

    // Horizontal line passing straight through the interior vertex (5, 5) of a V-shaped boundary.
    const boundary = [
      { x: 5, y: 0 },
      { x: 5, y: 5 },
      { x: 5, y: 10 },
    ];
    const course = [
      { x: 0, y: 5 },
      { x: 10, y: 5 },
    ];
    expect(polylineCrossingsCount(course, [boundary])).toBe(1);
    expect(crossesLineSegment({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: -2 }, { x: 5, y: 2 })).toBe(
      true,
    );
    expect(
      polylinesCross(
        [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
        ],
        [
          { x: 10, y: -10 },
          { x: 10, y: 10 },
        ],
      ),
    ).toBe(true);
  });

  test("samplePolyline parameterizes unequal legs by arc length and computes heading", () => {
    const sampled = samplePolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 30 },
    ]);
    expect(sampled.total).toBe(40);
    // Halfway by total length (20 units) is 10 units along the second leg: (10, 10).
    const mid = sampled.at(0.5);
    expect(mid.x).toBeCloseTo(10, 6);
    expect(mid.y).toBeCloseTo(10, 6);
    expect(mid.heading).toBeCloseTo(-Math.PI / 2, 6);
  });

  test("layoutMapLabels separates crowded city labels without colliding with discs", () => {
    const placements = layoutMapLabels([
      { id: "a", width: 12, at: { x: 0, y: 0 } },
      { id: "b", width: 12, at: { x: 4, y: 0 } },
      { id: "c", width: 12, at: { x: 2, y: 4 } },
    ]);
    expect(placements.size).toBe(3);
    const a = placements.get("a")!;
    const b = placements.get("b")!;
    const c = placements.get("c")!;
    // All three placements must land in distinct positions relative to the cluster.
    const worldA = { x: a.x, y: a.y };
    const worldB = { x: 4 + b.x, y: b.y };
    const worldC = { x: 2 + c.x, y: 4 + c.y };
    expect(Math.hypot(worldA.x - worldB.x, worldA.y - worldB.y)).toBeGreaterThan(2);
    expect(Math.hypot(worldA.x - worldC.x, worldA.y - worldC.y)).toBeGreaterThan(2);
    expect(Math.hypot(worldB.x - worldC.x, worldB.y - worldC.y)).toBeGreaterThan(2);
  });

  test("layoutMapNotes avoids taken obstacles and respects visibility predicate", () => {
    const placed = layoutMapNotes(
      [
        {
          id: "note-1",
          at: { x: 0, y: 0 },
          width: 6,
          height: 3,
          mustBeVisible: true,
        },
      ],
      [{ x: 0, y: 4.5, width: 8, height: 4 }],
      { isVisible: (point) => point.y <= 0 },
    );
    const spot = placed.get("note-1")!;
    expect(spot.y).toBeLessThan(0);
  });
});
