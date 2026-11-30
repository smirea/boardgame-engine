import type { Component } from "svelte";
import type { ReplayCaptionStep } from "../core/replay.ts";

export type ReplayCaptionProps = {
  step: ReplayCaptionStep | null;
  color?: string | null;
  maxResults?: number;
};

declare const ReplayCaption: Component<ReplayCaptionProps>;
export default ReplayCaption;
