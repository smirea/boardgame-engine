import { untrack } from "svelte";
import { targetsAt } from "../browser/ui-ping.ts";
import type { PingHit, UiPingDomOptions } from "../browser/ui-ping.ts";
import { eraseStrokesAlong } from "../core/sketch.ts";
import type { CursorPresence, CursorTool, Point2D, Stroke } from "../core/sketch.ts";

export type MapToolsSink = {
  readonly selfId: string;
  readonly drawings: Readonly<Record<string, readonly Stroke[]>>;
  pointer: (presence: CursorPresence) => void;
  stroke: (id: string, point: Point2D) => void;
  redraw: (player: string, strokes: Stroke[]) => void;
  clearMyDrawings: () => void;
  ping: (point: Point2D) => void;
  pingUi: (targets: readonly string[]) => void;
};

export type MapToolsOptions = {
  sink: () => MapToolsSink;
  enabled: () => boolean;
  pointerToBoard: (client?: { x: number; y: number } | null) => Point2D | null;
  penStep?: number;
  minEraseFragment?: number;
  pingDom?: UiPingDomOptions;
};

// Turns pointer input over a 2D or 3D board into live strokes, erases, presence tools, and map/UI pings.
export class MapTools {
  penHeld = $state(false);
  #eraserOn = $state(false);
  readonly #sinkNow: () => MapToolsSink;
  readonly #enabled: () => boolean;
  readonly #pointerToBoard: (client?: { x: number; y: number } | null) => Point2D | null;
  readonly #penStep: number;
  readonly #minEraseFragment: number | undefined;
  readonly #pingDom: UiPingDomOptions | undefined;

  #lastPoint: Point2D | null = null;
  #client: { x: number; y: number } | null = null;
  #stroke: { id: string; last: Point2D } | null = null;
  #strokeSeq = 0;
  #erasedAt: Point2D | null = null;

  readonly hasDrawings = $derived.by(() =>
    Object.values(this.#sink.drawings).some((strokes) => strokes.length > 0),
  );

  readonly hasOwnDrawings = $derived(
    (this.#sink.drawings[this.#sink.selfId]?.length ?? 0) > 0,
  );

  readonly tool = $derived.by((): CursorTool | null =>
    !this.#enabled()
      ? null
      : this.penHeld
        ? "pen"
        : this.#eraserOn && this.hasDrawings
          ? "eraser"
          : null,
  );

  constructor(options: MapToolsOptions) {
    this.#sinkNow = options.sink;
    this.#enabled = options.enabled;
    this.#pointerToBoard = options.pointerToBoard;
    this.#penStep = options.penStep ?? 0.35;
    this.#minEraseFragment = options.minEraseFragment;
    this.#pingDom = options.pingDom;

    $effect(() => {
      if (!this.hasDrawings) this.#eraserOn = false;
    });

    $effect(() => {
      const activeTool = this.tool;
      untrack(() => {
        const point = this.where();
        if (point) this.#sink.pointer(activeTool ? { ...point, tool: activeTool } : point);
      });
    });
  }

  get #sink(): MapToolsSink {
    return this.#sinkNow();
  }

  where(): Point2D | null {
    return this.#pointerToBoard() ?? this.#lastPoint;
  }

  #nextId = (): string => `${Date.now()}-${++this.#strokeSeq}`;

  pointer(point: Point2D | null): void {
    this.#lastPoint = point;
    const activeTool = this.tool;
    this.#sink.pointer(point && activeTool ? { ...point, tool: activeTool } : point);
  }

  holdPen(): void {
    this.#eraserOn = false;
    this.penHeld = true;
    this.#stroke = null;
  }

  releasePen(): void {
    this.drawEnd();
    this.penHeld = false;
  }

  toggleEraser(): void {
    this.#eraserOn = !this.#eraserOn;
  }

  dropEraser(): boolean {
    const held = this.#eraserOn;
    this.#eraserOn = false;
    return held;
  }

  drawStart = (point: Point2D): void => {
    if (!this.penHeld || !this.#enabled()) return;
    this.#stroke = { id: this.#nextId(), last: point };
    this.#sink.stroke(this.#stroke.id, point);
  };

  drawMove = (point: Point2D): void => {
    const current = this.#stroke;
    if (!this.penHeld || !current || !this.#enabled()) return;
    if (Math.hypot(point.x - current.last.x, point.y - current.last.y) < this.#penStep) return;
    current.last = point;
    this.#sink.stroke(current.id, point);
  };

  drawEnd = (): void => {
    this.#stroke = null;
  };

  #erase(point: Point2D, radius: number): void {
    if (!this.#enabled()) return;
    const opts =
      this.#minEraseFragment !== undefined
        ? { minFragmentLength: this.#minEraseFragment }
        : undefined;
    for (const [owner, strokes] of Object.entries(this.#sink.drawings)) {
      const result = eraseStrokesAlong(strokes, this.#erasedAt, point, radius, this.#nextId, opts);
      if (result.changed) this.#sink.redraw(owner, result.strokes);
    }
    this.#erasedAt = point;
  }

  eraseStart = (point: Point2D, radius: number): void => {
    this.#erasedAt = null;
    this.#erase(point, radius);
  };

  eraseMove = (point: Point2D, radius: number): void => {
    this.#erase(point, radius);
  };

  eraseEnd = (): void => {
    this.#erasedAt = null;
  };

  clear = (): void => {
    this.#stroke = null;
    this.#erasedAt = null;
    this.#sink.clearMyDrawings();
  };

  trackPointer = (event: PointerEvent): void => {
    this.#client = { x: event.clientX, y: event.clientY };
  };

  pingTarget(): PingHit {
    if (!this.#enabled()) return { kind: "none" };
    if (this.#client) return targetsAt(this.#client.x, this.#client.y, this.#pingDom);
    return this.where() ? { kind: "board" } : { kind: "none" };
  }

  ping(hit = this.pingTarget()): void {
    if (hit.kind === "ui") {
      this.#sink.pingUi(hit.targets);
      return;
    }
    if (hit.kind === "board") {
      const point = this.#pointerToBoard(this.#client) ?? this.#lastPoint;
      if (point) this.#sink.ping(point);
    }
  }

  letGo(): void {
    this.drawEnd();
    this.eraseEnd();
    this.penHeld = false;
    this.#client = null;
  }
}
