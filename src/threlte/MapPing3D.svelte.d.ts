import type { Component } from "svelte";
import type { MapPingView } from "../core/sketch.ts";

export type MapPing3DProps = {
  ping: MapPingView;
  elevation?: number;
  waveMs?: number;
  fadeMs?: number;
};

declare const MapPing3D: Component<MapPing3DProps>;
export default MapPing3D;
