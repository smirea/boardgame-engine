import type { Component } from "svelte";
import type { BeaconPreset, BeaconShape, BeaconTarget, BeaconTreatment } from "./beacon.ts";

export type BeaconProps = Omit<BeaconTreatment, "shape"> & {
  /** A shared situation by name, or a game's own. Other props change single parts of it. */
  preset?: BeaconPreset | BeaconTreatment | undefined;
  shape?: BeaconShape | "bar";
  /** Draw one outline around these elements instead of the parent. */
  targets?: readonly BeaconTarget[];
  /** Full cycles before the motion ends. It loops without this. */
  turns?: number;
  /** Draws only this part of the outline, from 0 to 1. */
  progress?: number;
  /** Known square size in px, which saves measuring. Only for a custom shape. */
  fixedSize?: number;
};

declare const Beacon: Component<BeaconProps>;
export default Beacon;
