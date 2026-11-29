import type { Component } from "svelte";

export type BeaconProps = {
  round?: boolean;
  turns?: number;
  gap?: string;
  width?: string;
  glow?: string;
  color?: string;
  hotColor?: string;
  edgeColor?: string;
  fillColor?: string;
  haloRgb?: string;
  tone?: "attention" | "danger" | "warn" | "muted" | "accent" | "info";
};

declare const Beacon: Component<BeaconProps>;
export default Beacon;
