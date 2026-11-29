import type { CursorTool, Stroke } from "../core/sketch.ts";

export type DrawingLayer3D = {
  id: string;
  color: string;
  strokes: readonly Stroke[];
};

export type MapPing3DView = {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string | null;
  createdAt: number;
  duration: number;
};

export type RemoteCursor3DView = {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string;
  tool?: CursorTool;
};
