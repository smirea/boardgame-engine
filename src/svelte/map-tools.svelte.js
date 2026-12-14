import { untrack } from "svelte";
import { targetsAt } from "../browser/ui-ping.ts";
import { eraseStrokesAlong } from "../core/sketch.ts";

// Turns pointer input over a 2D or 3D board into live strokes, erases, presence tools, and map/UI pings.
export class MapTools {
  penHeld = $state(false);
  #eraserOn = $state(false);
  #sinkNow;
  #enabled;
  #pointerToBoard;
  #penStep;
  #minEraseFragment;
  #pingDom;

  #lastPoint = null;
  #client = null;
  #stroke = null;
  #strokeSeq = 0;
  #erasedAt = null;

  hasDrawings = $derived.by(() =>
    Object.values(this.#sink.drawings).some((strokes) => strokes.length > 0),
  );

  hasOwnDrawings = $derived((this.#sink.drawings[this.#sink.selfId]?.length ?? 0) > 0);

  canErase = $derived(this.hasDrawings || !!this.#sink.hasOwnPings);

  tool = $derived.by(() =>
    !this.#enabled()
      ? null
      : this.penHeld
        ? "pen"
        : this.#eraserOn && this.canErase
          ? "eraser"
          : null,
  );

  constructor(options) {
    this.#sinkNow = options.sink;
    this.#enabled = options.enabled;
    this.#pointerToBoard = options.pointerToBoard;
    this.#penStep = options.penStep ?? 0.35;
    this.#minEraseFragment = options.minEraseFragment;
    this.#pingDom = options.pingDom;

    $effect(() => {
      if (!this.canErase) this.#eraserOn = false;
    });

    $effect(() => {
      const activeTool = this.tool;
      untrack(() => {
        const point = this.where();
        if (point) this.#sink.pointer(activeTool ? { ...point, tool: activeTool } : point);
      });
    });
  }

  get #sink() {
    return this.#sinkNow();
  }

  where() {
    return this.#pointerToBoard() ?? this.#lastPoint;
  }

  #nextId = () => `${Date.now()}-${++this.#strokeSeq}`;

  pointer(point) {
    this.#lastPoint = point;
    const activeTool = this.tool;
    this.#sink.pointer(point && activeTool ? { ...point, tool: activeTool } : point);
  }

  holdPen() {
    this.#eraserOn = false;
    this.penHeld = true;
    this.#stroke = null;
  }

  releasePen() {
    this.drawEnd();
    this.penHeld = false;
  }

  toggleEraser() {
    this.#eraserOn = !this.#eraserOn;
  }

  dropEraser() {
    const held = this.#eraserOn;
    this.#eraserOn = false;
    return held;
  }

  drawStart = (point) => {
    if (!this.penHeld || !this.#enabled()) return;
    this.#stroke = { id: this.#nextId(), last: point };
    this.#sink.stroke(this.#stroke.id, point);
  };

  drawMove = (point) => {
    const current = this.#stroke;
    if (!this.penHeld || !current || !this.#enabled()) return;
    if (Math.hypot(point.x - current.last.x, point.y - current.last.y) < this.#penStep) return;
    current.last = point;
    this.#sink.stroke(current.id, point);
  };

  drawEnd = () => {
    this.#stroke = null;
  };

  #erase(point, radius) {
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

  eraseStart = (point, radius) => {
    this.#erasedAt = null;
    this.#erase(point, radius);
  };

  eraseMove = (point, radius) => {
    this.#erase(point, radius);
  };

  eraseEnd = () => {
    this.#erasedAt = null;
  };

  clear = () => {
    this.#stroke = null;
    this.#erasedAt = null;
    this.#sink.clearMyDrawings();
  };

  trackPointer = (event) => {
    this.#client = { x: event.clientX, y: event.clientY };
  };

  pingTarget() {
    if (!this.#enabled()) return { kind: "none" };
    if (this.#client) return targetsAt(this.#client.x, this.#client.y, this.#pingDom);
    return this.where() ? { kind: "board" } : { kind: "none" };
  }

  ping(hit = this.pingTarget()) {
    if (hit.kind === "ui") {
      this.#sink.pingUi(hit.targets);
      return;
    }
    if (hit.kind === "board") {
      const point = this.#pointerToBoard(this.#client) ?? this.#lastPoint;
      if (point) this.#sink.ping(point);
    }
  }

  letGo() {
    this.drawEnd();
    this.eraseEnd();
    this.penHeld = false;
    this.#client = null;
  }
}
