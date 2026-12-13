import { focusedControl, isModalOpen, isTyping, isUnavailable } from "./keys.ts";
import type { Covers } from "./keys.ts";
import type { PingHit } from "./ui-ping.ts";

export type TabletopToolsLike = {
  readonly hasDrawings: boolean;
  holdPen: () => void;
  releasePen: () => void;
  toggleEraser: () => void;
  pingTarget: () => PingHit;
  ping: (hit?: PingHit) => void;
  letGo: () => void;
};

export type TabletopKeyConfig = {
  readonly tools?: TabletopToolsLike;
  readonly covers?: Covers;
  readonly spectator?: () => boolean;
  readonly modalSelector?: string;
  readonly ignoreAttributes?: readonly string[];
  /** LIFO escape callbacks: the first returning `true` consumes Escape. */
  readonly escapes?: readonly (() => boolean)[];
  readonly onCancel?: () => void;
  readonly onToggleHotkeys?: () => void;
  readonly onFitMap?: () => void;
  readonly onUndo?: () => boolean | void;
  readonly onAdvance?: () => boolean | void;
  /** Optional custom handler run after global guards (typing, modifiers, modal). Return `true` to consume. */
  readonly onKey?: (event: KeyboardEvent) => boolean | void;
};

export type TabletopKeyHandlers = {
  onkeydown: (event: KeyboardEvent) => void;
  onkeyup: (event: KeyboardEvent) => void;
  onblur: () => void;
};

// Standard tabletop keyboard router: Tab (ping map or UI), F (draw), E (erase), R (fit), Z (undo), Space (advance), ? (help), Esc.
// A key another handler already consumed is left alone. Space stays with a focused control that can use it,
// and advances from an unavailable one only when `onAdvance` takes the step.
export function createTabletopKeyHandler(config: TabletopKeyConfig): TabletopKeyHandlers {
  const isSpectator = () => config.spectator?.() ?? false;
  const ignoreAttrs = config.ignoreAttributes ?? ["data-feedback-engine"];

  function handleEscape(event: KeyboardEvent): boolean {
    if (config.escapes?.some((put) => put())) return true;
    if (!isTyping(event, ignoreAttrs) && config.covers?.closeTop()) return true;
    if (
      document.activeElement instanceof HTMLElement &&
      document.activeElement.classList.contains("focus-only")
    ) {
      document.activeElement.blur();
    }
    config.onCancel?.();
    return false;
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing) return;
    for (const attr of ignoreAttrs) {
      if (event.composedPath().some((node) => node instanceof Element && node.hasAttribute(attr))) {
        return;
      }
    }
    if (event.key === "Escape" && handleEscape(event)) return;
    if (isTyping(event, ignoreAttrs) || event.metaKey || event.ctrlKey || event.altKey) return;

    const spectator = isSpectator();
    const modal = isModalOpen(config.modalSelector);
    const { tools } = config;

    if (event.key === "?" && !spectator && config.onToggleHotkeys) {
      event.preventDefault();
      config.onToggleHotkeys();
      return;
    }

    if (event.key === "Tab" && !spectator && tools) {
      const hit = tools.pingTarget();
      if (hit.kind !== "none") {
        event.preventDefault();
        if (!event.repeat) tools.ping(hit);
      } else if (!modal) {
        event.preventDefault();
      }
      return;
    }

    const key = event.key.toLowerCase();
    if (key === "f" && !event.repeat && !spectator && !modal && tools) {
      tools.holdPen();
      return;
    }

    if (key === "r" && !event.repeat && config.onFitMap) {
      config.onFitMap();
      return;
    }

    if (key === "e" && !event.repeat && !spectator && !modal && tools && tools.hasDrawings) {
      tools.toggleEraser();
      return;
    }

    if (modal || event.repeat) return;

    const focused = event.composedPath()[0];
    const onFocusOnly =
      focused instanceof HTMLButtonElement && focused.classList.contains("focus-only");

    if (key === "z" && !spectator && config.onUndo) {
      if (onFocusOnly) focused.blur();
      if (config.onUndo() !== false) return;
    }

    if (key === " " && !spectator && config.onAdvance) {
      const control = onFocusOnly ? null : focusedControl(event);
      if (!control || isUnavailable(control)) {
        if (onFocusOnly) focused.blur();
        const advanced = config.onAdvance() !== false;
        if (advanced || !control) event.preventDefault();
        if (advanced) return;
      }
    }

    config.onKey?.(event);
  }

  function onkeyup(event: KeyboardEvent): void {
    if (event.key.toLowerCase() === "f" && !isTyping(event, ignoreAttrs)) {
      config.tools?.releasePen();
    }
  }

  function onblur(): void {
    config.tools?.letGo();
  }

  return { onkeydown, onkeyup, onblur };
}

export function bindTabletopKeys(
  config: TabletopKeyConfig & { trackPointer?: (event: PointerEvent) => void },
): () => void {
  if (typeof window === "undefined") return () => {};
  const handlers = createTabletopKeyHandler(config);
  window.addEventListener("keydown", handlers.onkeydown);
  window.addEventListener("keyup", handlers.onkeyup);
  window.addEventListener("blur", handlers.onblur);
  if (config.trackPointer) {
    window.addEventListener("pointermove", config.trackPointer, { passive: true });
  }
  return () => {
    window.removeEventListener("keydown", handlers.onkeydown);
    window.removeEventListener("keyup", handlers.onkeyup);
    window.removeEventListener("blur", handlers.onblur);
    if (config.trackPointer) {
      window.removeEventListener("pointermove", config.trackPointer);
    }
  };
}
