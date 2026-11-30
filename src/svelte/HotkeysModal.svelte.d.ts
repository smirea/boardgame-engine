import type { Component } from "svelte";
import type { HotkeySection } from "./hotkeys.ts";

export type HotkeysModalProps = {
  title?: string;
  sections?: readonly HotkeySection[];
  onclose: () => void;
  testid?: string;
};

declare const HotkeysModal: Component<HotkeysModalProps>;
export default HotkeysModal;
