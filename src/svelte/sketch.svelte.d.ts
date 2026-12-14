import type {
  MapPing,
  Point2D,
  SketchMsg,
  SketchStore,
  SketchStoreOptions,
  Stroke,
  UiPing,
} from "../core/sketch.ts";

export declare class SvelteSketch {
  drawings: Readonly<Record<string, readonly Stroke[]>>;
  pings: readonly MapPing[];
  uiPings: readonly UiPing[];
  readonly store: SketchStore;
  constructor(options: SketchStoreOptions);
  restore(drawings: Record<string, Stroke[]>): void;
  stroke(id: string, point: Point2D): void;
  redraw(player: string, strokes: Stroke[]): void;
  clearMine(options?: { pings?: boolean }): void;
  clearAll(): void;
  ping(point: Point2D): void;
  pingUi(targets: readonly string[]): void;
  receive(msg: SketchMsg): void;
  flush(): void;
  whole(): Extract<SketchMsg, { t: "strokes" }>[];
  dispose(): void;
}
