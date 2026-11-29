import type { Component } from "svelte";
import type { MapPing3DView } from "./types.ts";

export type MapPing3DProps = {
  ping: MapPing3DView;
  elevation?: number;
  waveMs?: number;
  fadeMs?: number;
};

declare const MapPing3D: Component<MapPing3DProps>;
export default MapPing3D;
