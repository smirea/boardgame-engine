import type { Component } from "svelte";
import type { DrawingLayer3D } from "./types.ts";

export type Drawings3DProps = {
  drawings: readonly DrawingLayer3D[];
  y?: number;
  radius?: number;
  outlineRadius?: number;
  radialSegments?: number;
  outlineColor?: string;
};

declare const Drawings3D: Component<Drawings3DProps>;
export default Drawings3D;
