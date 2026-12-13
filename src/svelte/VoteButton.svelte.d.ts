import type { Component } from "svelte";
import type { HTMLButtonAttributes } from "svelte/elements";
import type { Voter } from "../core/table.ts";

export type VoteButtonProps = Omit<HTMLButtonAttributes, "disabled" | "onclick" | "children"> & {
  label: string;
  tally: string;
  voters: readonly Voter[];
  on: boolean;
  onclick: () => void;
  caption?: string;
  disabled?: boolean;
  surface?: "solid" | "outline";
  tone?: "good" | "danger";
  warn?: boolean;
  showCheck?: boolean;
  ping?: string;
  pingFallback?: string | readonly string[];
  feedbackName?: string;
  feedbackSource?: string;
  feedbackData?: () => unknown;
  testid?: string;
};

declare const VoteButton: Component<VoteButtonProps>;
export default VoteButton;
