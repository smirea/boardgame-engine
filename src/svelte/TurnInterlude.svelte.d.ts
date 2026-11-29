import type { Component, Snippet } from "svelte";

export type TurnInterludeProps = {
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
