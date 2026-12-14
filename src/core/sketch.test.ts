import { describe, expect, test } from "bun:test";
import {
  decodeStrokes,
  encodeStrokes,
  eraseStrokesAlong,
  eraseStrokesAt,
  parseSketchMsg,
  SketchStore,
} from "./sketch.ts";
import type { SketchMsg, SketchScheduler, Stroke } from "./sketch.ts";

function fakeScheduler() {
  let time = 0;
  let seq = 0;
  const tasks = new Map<number, { at: number; fn: () => void }>();
  const scheduler: SketchScheduler = {
    now: () => time,
    setTimeout: (fn, ms) => {
      const id = ++seq;
      tasks.set(id, { at: time + ms, fn });
      return id;
    },
    clearTimeout: (handle) => {
      tasks.delete(handle as number);
    },
  };
  const advance = (ms: number) => {
    time += ms;
    for (const [id, task] of [...tasks].toSorted((a, b) => a[1].at - b[1].at)) {
      if (task.at <= time && tasks.has(id)) {
        tasks.delete(id);
        task.fn();
      }
    }
  };
  return { scheduler, advance };
}

describe("sketch drawing, erasing, encoding, and sync", () => {
  test("eraseStrokesAt splits a stroke crossing the eraser disc while preserving untouched stroke ids and references", () => {
    let id = 0;
    const untouched: Stroke = {
      id: "keep",
      points: [
        { x: 50, y: 50 },
        { x: 60, y: 50 },
      ],
    };
    const crossed: Stroke = {
      id: "cut",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
    };

    const result = eraseStrokesAt([untouched, crossed], { x: 5, y: 0 }, 1, () => `frag-${++id}`);
    expect(result.changed).toBe(true);
    expect(result.strokes[0]).toBe(untouched);
    expect(result.strokes.length).toBe(3);
    expect(result.strokes[1]!.points[0]).toEqual({ x: 0, y: 0 });
    expect(result.strokes[1]!.points.at(-1)!.x).toBeCloseTo(4, 5);
    expect(result.strokes[2]!.points[0]!.x).toBeCloseTo(6, 5);
    expect(result.strokes[2]!.points.at(-1)).toEqual({ x: 10, y: 0 });
  });

  test("eraseStrokesAlong catches strokes crossed during fast swipes between sample points", () => {
    let id = 0;
    const vertical: Stroke = {
      id: "v",
      points: [
        { x: 5, y: 0 },
        { x: 5, y: 10 },
      ],
    };
    const result = eraseStrokesAlong(
      [vertical],
      { x: 0, y: 5 },
      { x: 10, y: 5 },
      1,
      () => `frag-${++id}`,
    );
    expect(result.changed).toBe(true);
    expect(result.strokes.length).toBe(2);
  });

  test("encodeStrokes and decodeStrokes round-trip quantized delta polylines within precision tolerance", () => {
    const strokes: Stroke[] = [
      {
        id: "s1",
        points: [
          { x: 12.34, y: -4.56 },
          { x: 12.89, y: -4.12 },
          { x: 15.01, y: 0.77 },
        ],
      },
    ];
    const decoded = decodeStrokes(encodeStrokes(strokes, 100));
    expect(decoded).toEqual(strokes);
  });

  test("SketchStore flushes erase replacements before subsequent pen chunks and deduplicates repeated UI pings per player and primary target", () => {
    const sent: SketchMsg[] = [];
    const { scheduler, advance } = fakeScheduler();
    const store = new SketchStore({
      self: "p1",
      send: (msg) => sent.push(msg),
      scheduler,
      pingDurationMs: 1000,
    });

    store.redraw("p2", []);
    store.stroke("s1", { x: 1, y: 2 });
    store.stroke("s1", { x: 3, y: 4 });
    advance(150);

    expect(sent.map((m) => m.t)).toEqual(["strokes", "stroke"]);

    store.pingUi(["card:paris", "hand:p1"]);
    store.pingUi(["card:paris", "hand:p1"]);
    expect(store.uiPings.length).toBe(1);

    advance(1200);
    expect(store.uiPings.length).toBe(0);
    store.dispose();
  });

  test("Clearing my marks removes only my drawings and pings on both peers, even with a pending stroke", () => {
    const { scheduler, advance } = fakeScheduler();
    const alice: SketchStore = new SketchStore({
      self: "alice", scheduler, send: msg => bob.receive(parseSketchMsg(msg)),
    });
    const bob = new SketchStore({
      self: "bob", scheduler, send: msg => alice.receive(parseSketchMsg(msg)),
    });
    for (const store of [alice, bob]) {
      store.stroke("line", { x: 1, y: 2 });
      store.flush();
      store.ping({ x: 3, y: 4 });
      store.pingUi(["card:paris"]);
    }

    alice.stroke("line", { x: 2, y: 3 });
    alice.clearMine({ pings: true });
    advance(200);

    for (const store of [alice, bob]) {
      expect(Object.keys(store.drawings)).toEqual(["bob"]);
      expect(store.pings.map(p => p.player)).toEqual(["bob"]);
      expect(store.uiPings.map(p => p.player)).toEqual(["bob"]);
    }
    alice.dispose();
    bob.dispose();
  });

  test("parseSketchMsg rejects malformed frames at the wire boundary", () => {
    expect(() => parseSketchMsg({ t: "ping", id: "1", player: "p1", x: NaN, y: 0 })).toThrow(
      TypeError,
    );
    expect(() => parseSketchMsg({ t: "ui-ping", id: "1", player: "p1", targets: [] })).toThrow(
      TypeError,
    );
    expect(parseSketchMsg({ t: "ping", id: "1", player: "p1", x: 1, y: 2 })).toEqual({
      t: "ping",
      id: "1",
      player: "p1",
      x: 1,
      y: 2,
    });
  });
});
