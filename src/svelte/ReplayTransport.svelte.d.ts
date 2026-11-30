import type { Component } from "svelte";
import type { HTMLAttributes } from "svelte/elements";
import type { ReplayMarker } from "../core/replay.ts";

export type ReplayMarkerShape = "diamond" | "star" | "circle" | "flag";

export type ReplayTransportProps = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  frame: number;
  total: number;
  turn: number;
  clock?: string;
  markers?: readonly ReplayMarker[];
  markerDescriptions?: Readonly<Record<string, string>>;
  markerColors?: Readonly<Record<string, string>>;
  markerShapes?: Readonly<Record<string, ReplayMarkerShape>>;
  turnKind?: string;
  playing: boolean;
  speed: number;
  bubbles?: boolean;
  panel?: boolean;
  follow?: string | null;
  keysOpen?: boolean;
  shortcuts?: readonly [string, string][];
  onseek: (frame: number) => void;
  onplay: () => void;
  onspeed: () => void;
  onturn: (direction: -1 | 1) => void;
  onbubbles?: () => void;
  onpanel?: () => void;
  onkeys?: () => void;
  onunfollow?: () => void;
};

declare const ReplayTransport: Component<ReplayTransportProps>;
export default ReplayTransport;
