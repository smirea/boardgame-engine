import type { Component } from "svelte";
import type { RemoteCursorView } from "../core/sketch.ts";

export type RemoteCursor3DProps = {
  cursor: RemoteCursorView;
  tipY?: number;
  restAfterMs?: number;
};

declare const RemoteCursor3D: Component<RemoteCursor3DProps>;
export default RemoteCursor3D;
