import type { Component, Snippet } from "svelte";

export type TopTipProps = {
  name?: string;
  label: string;
  testid?: string;
  open?: boolean;
  onopen?: () => void;
  dest?: string;
  ping?: string;
  pingFallback?: string | readonly string[];
  feedbackName?: string;
  feedbackSource?: string;
  feedbackData?: () => unknown;
  title?: string;
  width?: string;
  align?: "left" | "right";
  frame?: boolean;
  element?: HTMLElement | null;
  counter: Snippet;
  children: Snippet;
};

declare const TopTip: Component<TopTipProps, Record<string, never>, "open" | "element">;
export default TopTip;
