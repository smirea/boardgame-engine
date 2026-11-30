import type { UiPingView } from "../core/sketch.ts";

export type { UiPingView };

export type PingHit =
  | { kind: "ui"; targets: string[] }
  | { kind: "board" }
  | { kind: "none" };

export type UiPingDomOptions = {
  boardSelector?: string;
  ignoreBoardSelector?: string;
  modalSelector?: string;
  alwaysReachableSelector?: string;
  maxTargets?: number;
};

export const DEFAULT_MODAL_SELECTOR = '[aria-modal="true"], [data-table-modal]';
const DEFAULT_BOARD_SELECTOR = "[data-board], .board";
const DEFAULT_IGNORE_BOARD_SELECTOR = "[data-no-board-ping], .ring";
const DEFAULT_REACHABLE_SELECTOR = "header.bar, [data-ping-always-reachable]";

export type PingAttributes = {
  "data-ping"?: string;
  "data-ping-group"?: string;
  "data-ping-fallback"?: string;
};

// Spreadable HTML data attributes marking any control or container as a Tab-ping target.
export function pingAttrs(
  target?: string | null,
  options?: {
    group?: string | readonly string[];
    fallback?: string | readonly string[];
  },
): PingAttributes {
  const out: PingAttributes = {};
  if (target) out["data-ping"] = target;
  if (options?.group) {
    const joined =
      typeof options.group === "string"
        ? options.group
        : options.group.filter(Boolean).join(" ");
    if (joined) out["data-ping-group"] = joined;
  }
  if (options?.fallback) {
    const joined =
      typeof options.fallback === "string"
        ? options.fallback
        : options.fallback.filter(Boolean).join(" ");
    if (joined) out["data-ping-fallback"] = joined;
  }
  return out;
}

export function topModal(selector = DEFAULT_MODAL_SELECTOR): Element | null {
  const modals = document.querySelectorAll(selector);
  for (let index = modals.length - 1; index >= 0; index--) {
    const node = modals[index]!;
    const style = getComputedStyle(node);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.pointerEvents === "none"
    ) {
      continue;
    }
    const rect = node.getBoundingClientRect();
    if (rect.width >= 1 && rect.height >= 1) return node;
  }
  return null;
}

function splitTokens(raw: string | undefined): string[] {
  return raw ? raw.split(/\s+/).filter(Boolean) : [];
}

// Classifies what lies under the pointer for a Tab ping: semantic UI target(s), unobstructed board, or none.
export function targetsAt(x: number, y: number, options?: UiPingDomOptions): PingHit {
  const hit = document.elementFromPoint(x, y);
  if (!(hit instanceof Element)) return { kind: "none" };
  const maxTargets = options?.maxTargets ?? 8;
  const targets: string[] = [];
  const seen = new Set<string>();
  const add = (value: string) => {
    if (value && !seen.has(value)) {
      seen.add(value);
      targets.push(value);
    }
  };

  for (let node: Element | null = hit; node && node !== document.body; node = node.parentElement) {
    if (!(node instanceof HTMLElement)) continue;
    const exact = node.dataset["ping"];
    if (exact) add(exact);
    for (const token of splitTokens(node.dataset["pingGroup"])) add(token);
    if (targets.length > 0) {
      for (const token of splitTokens(node.dataset["pingFallback"])) add(token);
    }
  }

  if (targets.length > 0) return { kind: "ui", targets: targets.slice(0, maxTargets) };

  const boardSel = options?.boardSelector ?? DEFAULT_BOARD_SELECTOR;
  const ignoreSel = options?.ignoreBoardSelector ?? DEFAULT_IGNORE_BOARD_SELECTOR;
  const modalSel = options?.modalSelector ?? DEFAULT_MODAL_SELECTOR;
  if (hit.closest(boardSel) && !hit.closest(ignoreSel) && !topModal(modalSel)) {
    return { kind: "board" };
  }
  return { kind: "none" };
}

function isVisible(element: HTMLElement): boolean {
  if (!element.isConnected) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return false;
  const style = getComputedStyle(element);
  return (
    style.visibility !== "hidden" &&
    style.display !== "none" &&
    Number.parseFloat(style.opacity) > 0.01
  );
}

function isReachable(
  element: HTMLElement,
  modal: Element | null,
  alwaysReachableSelector: string,
): boolean {
  if (!isVisible(element)) return false;
  if (!modal) return true;
  return modal.contains(element) || Boolean(element.closest(alwaysReachableSelector));
}

export function resolvePingElement(
  targets: readonly string[],
  modal: Element | null,
  options?: Pick<UiPingDomOptions, "alwaysReachableSelector">,
): { element: HTMLElement; target: string } | null {
  const alwaysReachable = options?.alwaysReachableSelector ?? DEFAULT_REACHABLE_SELECTOR;
  for (const target of targets) {
    const escaped = CSS.escape(target);
    for (const node of document.querySelectorAll<HTMLElement>(`[data-ping="${escaped}"]`)) {
      if (isReachable(node, modal, alwaysReachable)) return { element: node, target };
    }
    for (const node of document.querySelectorAll<HTMLElement>(`[data-ping-group~="${escaped}"]`)) {
      if (isReachable(node, modal, alwaysReachable)) return { element: node, target };
    }
  }
  return null;
}

export function scrollClip(element: HTMLElement): DOMRect | null {
  let clip: DOMRect | null = null;
  for (
    let parent = element.parentElement;
    parent && parent !== document.body && parent !== document.documentElement;
    parent = parent.parentElement
  ) {
    const style = getComputedStyle(parent);
    if (
      /(auto|scroll)/.test(style.overflowY) &&
      parent.scrollHeight > parent.clientHeight + 2
    ) {
      const box = parent.getBoundingClientRect();
      if (!clip) {
        clip = box;
      } else {
        const left = Math.max(clip.left, box.left);
        const top = Math.max(clip.top, box.top);
        const right = Math.min(clip.right, box.right);
        const bottom = Math.min(clip.bottom, box.bottom);
        clip = new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
      }
    }
  }
  return clip;
}
