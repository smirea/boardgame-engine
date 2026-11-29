import type { Component } from "svelte";
import type { Voter } from "../core/table.ts";

export type VoteButtonProps = {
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
  testid?: string;
};

declare const VoteButton: Component<VoteButtonProps>;
export default VoteButton;
