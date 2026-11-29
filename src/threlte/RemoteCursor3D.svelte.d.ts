import type { Component } from "svelte";
import type { RemoteCursor3DView } from "./types.ts";

export type RemoteCursor3DProps = {
  cursor: RemoteCursor3DView;
  tipY?: number;
  restAfterMs?: number;
};

declare const RemoteCursor3D: Component<RemoteCursor3DProps>;
export default RemoteCursor3D;
