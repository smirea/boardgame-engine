import type { Component, Snippet } from "svelte";

export type ScrimKind = "cover" | "table" | "reveal" | "beside" | "open" | "high" | "top";

export type ScrimProps = {
  label: string;
  kind?: ScrimKind;
  modal?: boolean;
  aside?: boolean;
  onclose?: () => void;
  clickaway?: boolean;
  rise?: boolean;
  drops?: boolean;
  element?: HTMLElement | null;
  children: Snippet;
};

declare const Scrim: Component<ScrimProps, Record<string, never>, "element">;
export default Scrim;
