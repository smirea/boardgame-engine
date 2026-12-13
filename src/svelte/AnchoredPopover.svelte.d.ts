import type { Component, Snippet } from "svelte";
import type { HTMLAttributes } from "svelte/elements";
import type { TopLayerAlign, TopLayerPlacement } from "../browser/top-layer.ts";

export type AnchoredPopoverProps = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  trigger?: Snippet;
  anchor?: HTMLElement | null;
  children: Snippet;
  open?: boolean;
  pinned?: boolean;
  interactive?: boolean;
  retainOnActivation?: boolean;
  focusable?: boolean;
  exclusive?: boolean;
  delay?: number;
  closeDelay?: number;
  align?: TopLayerAlign;
  placement?: TopLayerPlacement;
  gap?: number | (() => number);
  margin?: number | (() => number);
  disabled?: boolean;
  role?: "tooltip" | "status" | "dialog";
  anchorClass?: string;
  ondismiss?: () => void;
};

declare const AnchoredPopover: Component<AnchoredPopoverProps, Record<string, never>, "open">;
export default AnchoredPopover;
