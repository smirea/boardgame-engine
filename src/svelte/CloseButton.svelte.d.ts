import type { Component } from "svelte";
import type { HTMLButtonAttributes } from "svelte/elements";

export type CloseButtonProps = Omit<HTMLButtonAttributes, "onclick" | "children"> & {
  label: string;
  onclick: () => void;
  testid?: string;
};

declare const CloseButton: Component<CloseButtonProps>;
export default CloseButton;
