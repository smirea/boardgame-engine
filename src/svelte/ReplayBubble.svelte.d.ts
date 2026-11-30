import type { Component } from "svelte";
import type { SaidNote } from "../core/replay.ts";

export type ReplayBubbleProps = {
  note: SaidNote;
  folded?: boolean;
  above?: boolean;
  right?: boolean;
  color: string;
  onopen?: () => void;
};

declare const ReplayBubble: Component<ReplayBubbleProps>;
export default ReplayBubble;
