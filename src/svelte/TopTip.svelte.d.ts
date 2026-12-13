import type { Component, Snippet } from "svelte";
import type { HTMLAttributes } from "svelte/elements";

export type TopTipProps = Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> & {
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
  topLayer?: boolean;
  element?: HTMLElement | null;
  counter: Snippet;
  children: Snippet;
};

declare const TopTip: Component<TopTipProps, Record<string, never>, "open" | "element">;
export default TopTip;
