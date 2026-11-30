import type { Component } from "svelte";
import type { Point2D } from "../core/sketch.ts";

export type Ring3DProps = {
  at: Point2D;
  color: string;
  elevation?: number;
  innerRadius?: number;
  outerRadius?: number;
  duration?: number;
};

declare const Ring3D: Component<Ring3DProps>;
export default Ring3D;
