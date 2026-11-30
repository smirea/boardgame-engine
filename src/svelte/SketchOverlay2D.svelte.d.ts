import type { Component } from "svelte";
import type { DrawingLayer, MapPingView, RemoteCursorView } from "../core/sketch.ts";

export type SketchOverlay2DProps = {
  viewBox: string;
  drawings?: readonly DrawingLayer[];
  pings?: readonly MapPingView[];
  cursors?: readonly RemoteCursorView[];
  strokeWidth?: number;
  outlineWidth?: number;
  eraserPreview?: { x: number; y: number; radius: number } | null;
};

declare const SketchOverlay2D: Component<SketchOverlay2DProps>;
export default SketchOverlay2D;
