import type { CursorTool, Stroke } from "../core/sketch.ts";

export type DrawingLayer2D = {
  id: string;
  color: string;
  strokes: readonly Stroke[];
};

export type MapPing2D = {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string | null;
  createdAt: number;
  duration: number;
};

export type RemoteCursor2D = {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string;
  tool?: CursorTool;
  resting?: boolean;
};
