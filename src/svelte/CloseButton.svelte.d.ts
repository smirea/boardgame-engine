import type { Component } from "svelte";

export type CloseButtonProps = {
  label: string;
  onclick: () => void;
  testid?: string;
};

declare const CloseButton: Component<CloseButtonProps>;
export default CloseButton;
