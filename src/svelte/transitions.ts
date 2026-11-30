import { cubicOut } from "svelte/easing";
import type { TransitionConfig } from "svelte/transition";

export function dealCard(
  _node: Element,
  options?: { delay?: number; duration?: number },
): TransitionConfig {
  return {
    delay: options?.delay ?? 0,
    duration: options?.duration ?? 320,
    easing: cubicOut,
    css: (t, u) => `opacity: ${t}; transform: translateY(${u * 0.6}rem) scale(${0.94 + 0.06 * t})`,
  };
}
