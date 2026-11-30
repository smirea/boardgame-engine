import type { Component } from "svelte";
import type { HTMLAttributes } from "svelte/elements";
import type { HotkeySection } from "./hotkeys.ts";

export type HotkeysModalProps = Omit<HTMLAttributes<HTMLElement>, "title" | "children"> & {
  title?: string;
  sections?: readonly HotkeySection[];
  onclose: () => void;
  testid?: string;
};

declare const HotkeysModal: Component<HotkeysModalProps>;
export default HotkeysModal;
