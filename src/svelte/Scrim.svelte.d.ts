import type { Component, Snippet } from "svelte";

export type ScrimKind =
  | "cover"
  | "table"
  | "reveal"
  | "elevated"
  | "beside"
  | "open"
  | "high"
  | "top";

export type ScrimProps = {
  label: string;
  kind?: ScrimKind;
  modal?: boolean;
  aside?: boolean;
  asideMode?: "hide" | "dock-right";
  onclose?: () => void;
  clickaway?: boolean;
  rise?: boolean;
  drops?: boolean;
  restoreFocus?: boolean;
  focusSelector?: string;
  element?: HTMLElement | null;
  children: Snippet;
};

declare const Scrim: Component<ScrimProps, Record<string, never>, "element">;
export default Scrim;
