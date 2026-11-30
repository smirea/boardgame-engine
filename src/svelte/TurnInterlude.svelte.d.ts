import type { Component, Snippet } from "svelte";
import type { HTMLAttributes } from "svelte/elements";

export type TurnInterludeProps = Omit<HTMLAttributes<HTMLDivElement>, "color" | "children"> & {
  name: string;
  color: string;
  mine?: boolean;
  kicker?: string;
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
