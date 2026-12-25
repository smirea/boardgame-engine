import type { Component, Snippet } from "svelte";
import type { HTMLAttributes } from "svelte/elements";

export type TurnInterludeProps = Omit<HTMLAttributes<HTMLDivElement>, "color" | "children"> & {
  name: string;
  color: string;
  mine?: boolean;
  kicker?: string;
  /** Selector for the corner seat element this card grows out of and returns into. */
  originSelector?: string;
  holdMs?: number;
  growMs?: number;
  shrinkMs?: number;
  onstart?: () => void;
  ondone: () => void;
  children?: Snippet;
};

declare const TurnInterlude: Component<TurnInterludeProps>;
export default TurnInterlude;
