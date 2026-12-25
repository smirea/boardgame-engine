import { distanceToSegment } from "./geometry.ts";
import type { Point2D } from "./geometry.ts";

export type { Point2D };

export type Stroke = {
  id: string;
  points: Point2D[];
};

export type CursorTool = "pen" | "eraser";

export type CursorPresence = (Point2D & { tool?: CursorTool; space?: string }) | null;

export type MapPing = {
  id: string;
  player: string;
  x: number;
  y: number;
  createdAt: number;
  duration: number;
};

export type UiPing = {
  id: string;
  player: string;
  targets: string[];
  createdAt: number;
  duration: number;
};

// Shared renderer-agnostic overlay view types consumed by 2D SVG (`./svelte`) and 3D (`./threlte`) layers.
export type DrawingLayer = {
  id: string;
  color: string;
  strokes: readonly Stroke[];
};

export type MapPingView = {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string | null;
  createdAt: number;
  duration: number;
};

export type UiPingView = {
  id: string;
  targets: string[];
  color: string;
  name: string | null;
  createdAt: number;
  duration: number;
};

export type RemoteCursorView = {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string;
  tool?: CursorTool;
  resting?: boolean;
};

export type SketchMsg =
  | { t: "stroke"; player: string; id: string; points: Point2D[] }
  | { t: "strokes"; player: string; strokes: Stroke[]; clearPings?: true }
  | { t: "draw-clear" }
  | { t: "draw-ask" }
  | { t: "ping"; id: string; player: string; x: number; y: number }
  | { t: "ui-ping"; id: string; player: string; targets: string[] };

export const PING_DURATION_MS = 10_000;
export const DEFAULT_PEN_FLUSH_MS = 33;
export const DEFAULT_ERASE_FLUSH_MS = 100;

const EPS = 1e-6;

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function strokeLength(points: readonly Point2D[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += dist(points[i - 1]!, points[i]!);
  return sum;
}

function appendUnique(points: Point2D[], point: Point2D): void {
  const last = points[points.length - 1];
  if (!last || dist(last, point) > 1e-4) points.push(point);
}

function subtractDiscFromSegment(
  a: Point2D,
  b: Point2D,
  center: Point2D,
  radius: number,
): { kept: [Point2D, Point2D][]; clipped: boolean } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fx = a.x - center.x;
  const fy = a.y - center.y;
  const aa = dx * dx + dy * dy;
  const r2 = radius * radius;

  if (aa < 1e-10) {
    const inside = fx * fx + fy * fy <= r2;
    return inside ? { kept: [], clipped: true } : { kept: [[a, b]], clipped: false };
  }

  const bb = 2 * (fx * dx + fy * dy);
  const cc = fx * fx + fy * fy - r2;
  const disc = bb * bb - 4 * aa * cc;

  if (disc <= 0) return { kept: [[a, b]], clipped: false };

  const sqrtD = Math.sqrt(disc);
  const t1 = (-bb - sqrtD) / (2 * aa);
  const t2 = (-bb + sqrtD) / (2 * aa);

  if (t2 <= EPS || t1 >= 1 - EPS) return { kept: [[a, b]], clipped: false };

  const at = (t: number): Point2D => ({ x: a.x + dx * t, y: a.y + dy * t });
  const kept: [Point2D, Point2D][] = [];
  if (t1 > EPS) kept.push([a, at(t1)]);
  if (t2 < 1 - EPS) kept.push([at(t2), b]);
  return { kept, clipped: true };
}

// Erases parts of strokes inside `(center, radius)`, keeping untouched stroke references and IDs intact.
export function eraseStrokesAt(
  strokes: readonly Stroke[],
  center: Point2D,
  radius: number,
  nextId: () => string,
  options?: { minFragmentLength?: number },
): { strokes: Stroke[]; changed: boolean } {
  const minFragmentLength = options?.minFragmentLength ?? 0.15;
  let changed = false;
  const out: Stroke[] = [];

  for (const stroke of strokes) {
    if (stroke.points.length === 0) {
      changed = true;
      continue;
    }
    if (stroke.points.length === 1) {
      if (dist(stroke.points[0]!, center) <= radius) {
        changed = true;
      } else {
        out.push(stroke);
      }
      continue;
    }

    let strokeChanged = false;
    const pieces: Point2D[][] = [];
    let current: Point2D[] = [];

    for (let i = 1; i < stroke.points.length; i++) {
      const a = stroke.points[i - 1]!;
      const b = stroke.points[i]!;
      const { kept, clipped } = subtractDiscFromSegment(a, b, center, radius);
      if (!clipped) {
        appendUnique(current, a);
        appendUnique(current, b);
        continue;
      }
      strokeChanged = true;
      if (kept.length === 0) {
        if (current.length >= 2) pieces.push(current);
        current = [];
      } else if (kept.length === 1) {
        const [s, e] = kept[0]!;
        const continuesFromA = dist(s, a) <= 1e-3;
        if (continuesFromA) {
          appendUnique(current, s);
          appendUnique(current, e);
          if (current.length >= 2) pieces.push(current);
          current = [];
        } else {
          if (current.length >= 2) pieces.push(current);
          current = [s, e];
        }
      } else {
        const [firstStart, firstEnd] = kept[0]!;
        const [secondStart, secondEnd] = kept[1]!;
        appendUnique(current, firstStart);
        appendUnique(current, firstEnd);
        if (current.length >= 2) pieces.push(current);
        current = [secondStart, secondEnd];
      }
    }
    if (current.length >= 2) pieces.push(current);

    if (!strokeChanged) {
      out.push(stroke);
      continue;
    }

    changed = true;
    for (const piece of pieces) {
      if (strokeLength(piece) >= minFragmentLength) {
        out.push({ id: nextId(), points: piece });
      }
    }
  }

  return { strokes: changed ? out : [...strokes], changed };
}

export function eraseStrokesAlong(
  strokes: readonly Stroke[],
  from: Point2D | null,
  to: Point2D,
  radius: number,
  nextId: () => string,
  options?: { minFragmentLength?: number },
): { strokes: Stroke[]; changed: boolean } {
  if (!from) return eraseStrokesAt(strokes, to, radius, nextId, options);
  const span = dist(from, to);
  const step = Math.max(0.25, radius * 0.45);
  const count = Math.max(1, Math.ceil(span / step));
  let current: readonly Stroke[] = strokes;
  let anyChanged = false;
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const center = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    const result = eraseStrokesAt(current, center, radius, nextId, options);
    if (result.changed) {
      anyChanged = true;
      current = result.strokes;
    }
  }
  return { strokes: anyChanged ? [...current] : [...strokes], changed: anyChanged };
}

// Ramer-Douglas-Peucker polyline simplification for compact stroke storage.
export function simplifyStroke(points: readonly Point2D[], tolerance: number): Point2D[] {
  if (points.length <= 2 || tolerance <= 0) return [...points];
  let maxDist = 0;
  let splitIndex = 0;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegment(points[i]!, first, last);
    if (d > maxDist) {
      maxDist = d;
      splitIndex = i;
    }
  }
  if (maxDist <= tolerance) return [first, last];
  const left = simplifyStroke(points.slice(0, splitIndex + 1), tolerance);
  const right = simplifyStroke(points.slice(splitIndex), tolerance);
  return [...left.slice(0, -1), ...right];
}

export type EncodedStroke = {
  id: string;
  /** Quantized integer delta sequence: `[x0, y0, dx1, dy1, dx2, dy2, ...]`. */
  d: number[];
};

export type EncodedStrokeSet = {
  scale: number;
  strokes: EncodedStroke[];
};

export function encodeStrokes(strokes: readonly Stroke[], scale = 100): EncodedStrokeSet {
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new RangeError(`encodeStrokes scale must be positive, got ${scale}`);
  }
  return {
    scale,
    strokes: strokes.map((stroke) => {
      const deltas: number[] = [];
      let prevX = 0;
      let prevY = 0;
      for (let i = 0; i < stroke.points.length; i++) {
        const qx = Math.round(stroke.points[i]!.x * scale);
        const qy = Math.round(stroke.points[i]!.y * scale);
        if (i === 0) {
          deltas.push(qx, qy);
        } else {
          deltas.push(qx - prevX, qy - prevY);
        }
        prevX = qx;
        prevY = qy;
      }
      return { id: stroke.id, d: deltas };
    }),
  };
}

export function decodeStrokes(encoded: EncodedStrokeSet): Stroke[] {
  const { scale } = encoded;
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new RangeError(`decodeStrokes scale must be positive, got ${scale}`);
  }
  return encoded.strokes.map((entry) => {
    const points: Point2D[] = [];
    let x = 0;
    let y = 0;
    for (let i = 0; i + 1 < entry.d.length; i += 2) {
      if (i === 0) {
        x = entry.d[0]!;
        y = entry.d[1]!;
      } else {
        x += entry.d[i]!;
        y += entry.d[i + 1]!;
      }
      points.push({ x: x / scale, y: y / scale });
    }
    return { id: entry.id, points };
  });
}

const isObj = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const isPoint2D = (value: unknown): value is Point2D =>
  isObj(value) &&
  typeof value["x"] === "number" &&
  Number.isFinite(value["x"]) &&
  typeof value["y"] === "number" &&
  Number.isFinite(value["y"]);

const isPoints = (value: unknown): value is Point2D[] =>
  Array.isArray(value) && value.every(isPoint2D);

const isStroke = (value: unknown): value is Stroke =>
  isObj(value) && typeof value["id"] === "string" && isPoints(value["points"]);

const isPingTargets = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= 8 &&
  value.every((entry) => typeof entry === "string" && entry.length > 0 && entry.length <= 256);

export function isSketchMsg(raw: unknown): raw is SketchMsg {
  if (!isObj(raw)) return false;
  switch (raw["t"]) {
    case "draw-ask":
    case "draw-clear":
      return true;
    case "stroke":
      return (
        typeof raw["player"] === "string" &&
        typeof raw["id"] === "string" &&
        isPoints(raw["points"])
      );
    case "strokes":
      return (
        typeof raw["player"] === "string" &&
        Array.isArray(raw["strokes"]) &&
        raw["strokes"].every(isStroke) &&
        (raw["clearPings"] === undefined || raw["clearPings"] === true)
      );
    case "ping":
      return (
        typeof raw["id"] === "string" && typeof raw["player"] === "string" && isPoint2D(raw)
      );
    case "ui-ping":
      return (
        typeof raw["id"] === "string" &&
        typeof raw["player"] === "string" &&
        isPingTargets(raw["targets"])
      );
    default:
      return false;
  }
}

export function parseSketchMsg(raw: unknown): SketchMsg {
  if (!isSketchMsg(raw)) {
    throw new TypeError(`malformed sketch message`);
  }
  return raw;
}

export function parseCursorPresence(raw: unknown): CursorPresence {
  if (raw === null) return null;
  if (!isPoint2D(raw)) throw new TypeError("malformed cursor presence");
  const { x, y, tool, space } = raw as { x: number; y: number; tool?: unknown; space?: unknown };
  if (tool !== undefined && tool !== "pen" && tool !== "eraser") {
    throw new TypeError("malformed cursor presence tool");
  }
  if (space !== undefined && typeof space !== "string") {
    throw new TypeError("malformed cursor presence space");
  }
  return {
    x,
    y,
    ...(tool !== undefined ? { tool } : {}),
    ...(space !== undefined ? { space } : {}),
  };
}

export type SketchSnapshot = {
  readonly drawings: Readonly<Record<string, readonly Stroke[]>>;
  readonly pings: readonly MapPing[];
  readonly uiPings: readonly UiPing[];
};

export type SketchScheduler = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

type GlobalTimers = {
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
  performance?: { now: () => number };
};

function defaultScheduler(): SketchScheduler {
  const g = globalThis as unknown as GlobalTimers;
  return {
    now: () => (g.performance ? g.performance.now() : Date.now()),
    setTimeout: (fn, ms) => {
      if (!g.setTimeout) throw new Error("SketchStore requires a setTimeout implementation");
      return g.setTimeout(fn, ms);
    },
    clearTimeout: (handle) => {
      g.clearTimeout?.(handle);
    },
  };
}

export type SketchStoreOptions = {
  self: string;
  send: (msg: SketchMsg) => void;
  onDrawingsChange?: () => void;
  pingDurationMs?: number;
  penIntervalMs?: number;
  eraseIntervalMs?: number;
  scheduler?: SketchScheduler;
};

// Framework-free live map drawing & pinging store with batched wire sync and TTL ping expiry.
export class SketchStore {
  #drawings: Record<string, Stroke[]> = {};
  #pings: MapPing[] = [];
  #uiPings: UiPing[] = [];

  readonly #self: string;
  readonly #send: (msg: SketchMsg) => void;
  readonly #onDrawingsChange: (() => void) | undefined;
  readonly #pingDurationMs: number;
  readonly #penIntervalMs: number;
  readonly #eraseIntervalMs: number;
  readonly #scheduler: SketchScheduler;

  readonly #pen = new Map<string, Point2D[]>();
  readonly #erased = new Set<string>();
  readonly #listeners = new Set<(snapshot: SketchSnapshot) => void>();
  #timer: unknown = null;
  #lastSent = -Infinity;
  #pingSeq = 0;
  readonly #pingTimers = new Map<string, unknown>();

  constructor(options: SketchStoreOptions) {
    this.#self = options.self;
    this.#send = options.send;
    this.#onDrawingsChange = options.onDrawingsChange;
    this.#pingDurationMs = options.pingDurationMs ?? PING_DURATION_MS;
    this.#penIntervalMs = options.penIntervalMs ?? DEFAULT_PEN_FLUSH_MS;
    this.#eraseIntervalMs = options.eraseIntervalMs ?? DEFAULT_ERASE_FLUSH_MS;
    this.#scheduler = options.scheduler ?? defaultScheduler();
  }

  get drawings(): Readonly<Record<string, readonly Stroke[]>> {
    return this.#drawings;
  }

  get pings(): readonly MapPing[] {
    return this.#pings;
  }

  get uiPings(): readonly UiPing[] {
    return this.#uiPings;
  }

  snapshot(): SketchSnapshot {
    return {
      drawings: this.#drawings,
      pings: this.#pings,
      uiPings: this.#uiPings,
    };
  }

  subscribe(listener: (snapshot: SketchSnapshot) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #notify(): void {
    const snap = this.snapshot();
    for (const listener of this.#listeners) listener(snap);
  }

  #set(player: string, strokes: Stroke[]): void {
    const { [player]: _gone, ...rest } = this.#drawings;
    this.#drawings = strokes.length > 0 ? { ...rest, [player]: strokes } : rest;
    this.#onDrawingsChange?.();
    this.#notify();
  }

  restore(drawings: Record<string, Stroke[]>): void {
    this.#drawings = { ...drawings };
    this.#notify();
  }

  #extend(player: string, id: string, points: readonly Point2D[]): void {
    const strokes = this.#drawings[player] ?? [];
    const index = strokes.findIndex((stroke) => stroke.id === id);
    const next = strokes.slice();
    if (index < 0) next.push({ id, points: [...points] });
    else next[index] = { id, points: [...strokes[index]!.points, ...points] };
    this.#set(player, next);
  }

  #schedule(interval: number): void {
    if (this.#timer !== null) return;
    const wait = Math.max(0, this.#lastSent + interval - this.#scheduler.now());
    this.#timer = this.#scheduler.setTimeout(() => this.flush(), wait);
  }

  flush(): void {
    if (this.#timer !== null) this.#scheduler.clearTimeout(this.#timer);
    this.#timer = null;
    this.#lastSent = this.#scheduler.now();
    // Send full erase replacements before incremental pen chunks drawn afterwards.
    for (const player of this.#erased) {
      this.#send({ t: "strokes", player, strokes: this.#drawings[player] ?? [] });
    }
    this.#erased.clear();
    for (const [id, points] of this.#pen) {
      this.#send({ t: "stroke", player: this.#self, id, points });
    }
    this.#pen.clear();
  }

  stroke(id: string, point: Point2D): void {
    this.#extend(this.#self, id, [point]);
    this.#pen.set(id, [...(this.#pen.get(id) ?? []), point]);
    this.#schedule(this.#penIntervalMs);
  }

  redraw(player: string, strokes: Stroke[]): void {
    this.#set(player, strokes);
    this.#erased.add(player);
    this.#schedule(this.#eraseIntervalMs);
  }

  clearMine(options?: { pings?: boolean }): void {
    this.#pen.clear();
    if (!this.#drawings[this.#self] && !options?.pings) return;
    this.#erased.delete(this.#self);
    const message: SketchMsg = {
      t: "strokes",
      player: this.#self,
      strokes: [],
      ...(options?.pings && { clearPings: true }),
    };
    this.receive(message);
    this.#send(message);
    this.flush();
  }

  clearAll(): void {
    this.#pen.clear();
    this.#erased.clear();
    this.#drawings = {};
    this.#onDrawingsChange?.();
    this.#notify();
    this.#send({ t: "draw-clear" });
  }

  ping(point: Point2D): void {
    const msg: Extract<SketchMsg, { t: "ping" }> = {
      t: "ping",
      id: `${this.#self}-${Date.now()}-${++this.#pingSeq}`,
      player: this.#self,
      x: point.x,
      y: point.y,
    };
    this.receive(msg);
    this.#send(msg);
  }

  pingUi(targets: readonly string[]): void {
    if (targets.length === 0) return;
    const msg: Extract<SketchMsg, { t: "ui-ping" }> = {
      t: "ui-ping",
      id: `${this.#self}-${Date.now()}-${++this.#pingSeq}`,
      player: this.#self,
      targets: targets.slice(0, 8),
    };
    this.receive(msg);
    this.#send(msg);
  }

  #cancelPing(id: string): void {
    const timer = this.#pingTimers.get(id);
    if (timer !== undefined) this.#scheduler.clearTimeout(timer);
    this.#pingTimers.delete(id);
  }

  receive(msg: SketchMsg): void {
    if (msg.t === "stroke") {
      this.#extend(msg.player, msg.id, msg.points);
    } else if (msg.t === "strokes") {
      if (msg.clearPings) {
        const keep = (ping: MapPing | UiPing) => {
          if (ping.player !== msg.player) return true;
          this.#cancelPing(ping.id);
          return false;
        };
        this.#pings = this.#pings.filter(keep);
        this.#uiPings = this.#uiPings.filter(keep);
      }
      this.#set(msg.player, msg.strokes);
    } else if (msg.t === "draw-clear") {
      this.#pen.clear();
      this.#erased.clear();
      this.#drawings = {};
      this.#onDrawingsChange?.();
      this.#notify();
    } else if (msg.t === "ui-ping") {
      const primary = msg.targets[0];
      const kept: UiPing[] = [];
      for (const entry of this.#uiPings) {
        if (entry.player === msg.player && entry.targets[0] === primary) {
          this.#cancelPing(entry.id);
        } else {
          kept.push(entry);
        }
      }
      const ping: UiPing = {
        id: msg.id,
        player: msg.player,
        targets: [...msg.targets],
        createdAt: this.#scheduler.now(),
        duration: this.#pingDurationMs,
      };
      this.#uiPings = [...kept, ping];
      this.#notify();
      const timer = this.#scheduler.setTimeout(() => {
        this.#pingTimers.delete(ping.id);
        this.#uiPings = this.#uiPings.filter((entry) => entry.id !== ping.id);
        this.#notify();
      }, this.#pingDurationMs + 80);
      this.#pingTimers.set(ping.id, timer);
    } else if (msg.t === "ping") {
      const ping: MapPing = {
        id: msg.id,
        player: msg.player,
        x: msg.x,
        y: msg.y,
        createdAt: this.#scheduler.now(),
        duration: this.#pingDurationMs,
      };
      this.#pings = [...this.#pings, ping];
      this.#notify();
      const timer = this.#scheduler.setTimeout(() => {
        this.#pingTimers.delete(ping.id);
        this.#pings = this.#pings.filter((entry) => entry.id !== ping.id);
        this.#notify();
      }, this.#pingDurationMs + 80);
      this.#pingTimers.set(ping.id, timer);
    }
  }

  whole(): Extract<SketchMsg, { t: "strokes" }>[] {
    this.flush();
    return Object.entries(this.#drawings).map(([player, strokes]) => ({
      t: "strokes",
      player,
      strokes,
    }));
  }

  dispose(): void {
    if (this.#timer !== null) this.#scheduler.clearTimeout(this.#timer);
    this.#timer = null;
    for (const timer of this.#pingTimers.values()) this.#scheduler.clearTimeout(timer);
    this.#pingTimers.clear();
    this.#listeners.clear();
  }
}
