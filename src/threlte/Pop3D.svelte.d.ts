import type { Component, Snippet } from "svelte";

export type Pop3DProps = {
  position: [number, number, number];
  delay?: number;
  stiffness?: number;
  damping?: number;
  children: Snippet;
};

declare const Pop3D: Component<Pop3DProps>;
export default Pop3D;
