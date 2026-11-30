import type { Component } from "svelte";
import type { Point2D } from "../core/sketch.ts";

export type Pulse3DProps = {
  at: Point2D;
  color: string;
  size?: number;
  duration?: number;
  delay?: number;
  elevation?: number;
};

declare const Pulse3D: Component<Pulse3DProps>;
export default Pulse3D;
