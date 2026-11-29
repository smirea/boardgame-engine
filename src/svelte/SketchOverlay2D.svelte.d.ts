import type { Component } from "svelte";
import type { DrawingLayer2D, MapPing2D, RemoteCursor2D } from "./types.ts";

export type SketchOverlay2DProps = {
  viewBox: string;
  drawings?: readonly DrawingLayer2D[];
  pings?: readonly MapPing2D[];
  cursors?: readonly RemoteCursor2D[];
  strokeWidth?: number;
  outlineWidth?: number;
  eraserPreview?: { x: number; y: number; radius: number } | null;
};

declare const SketchOverlay2D: Component<SketchOverlay2DProps>;
export default SketchOverlay2D;
