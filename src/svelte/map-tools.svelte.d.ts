import type { PingHit, UiPingDomOptions } from "../browser/ui-ping.ts";
import type { CursorPresence, CursorTool, Point2D, Stroke } from "../core/sketch.ts";

export type MapToolsSink = {
  readonly selfId: string;
  readonly hasOwnPings?: boolean;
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

export declare class MapTools {
  penHeld: boolean;
  readonly hasDrawings: boolean;
  readonly canErase: boolean;
  readonly hasOwnDrawings: boolean;
  readonly tool: CursorTool | null;
  constructor(options: MapToolsOptions);
  where(): Point2D | null;
  pointer(point: Point2D | null): void;
  holdPen(): void;
  releasePen(): void;
  toggleEraser(): void;
  dropEraser(): boolean;
  drawStart: (point: Point2D) => void;
  drawMove: (point: Point2D) => void;
  drawEnd: () => void;
  eraseStart: (point: Point2D, radius: number) => void;
  eraseMove: (point: Point2D, radius: number) => void;
  eraseEnd: () => void;
  clear: () => void;
  trackPointer: (event: PointerEvent) => void;
  pingTarget(): PingHit;
  ping(hit?: PingHit): void;
  letGo(): void;
}
