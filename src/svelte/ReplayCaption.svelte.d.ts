import type { Component } from "svelte";
import type { HTMLAttributes } from "svelte/elements";
import type { ReplayCaptionStep } from "../core/replay.ts";

export type ReplayCaptionProps = Omit<HTMLAttributes<HTMLDivElement>, "color" | "children"> & {
  step: ReplayCaptionStep | null;
  color?: string | null;
  maxResults?: number;
};

declare const ReplayCaption: Component<ReplayCaptionProps>;
export default ReplayCaption;
