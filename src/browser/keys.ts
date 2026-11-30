import { DEFAULT_MODAL_SELECTOR, topModal } from "./ui-ping.ts";

const NON_TEXT_INPUT_TYPES = new Set([
  "range",
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "color",
  "file",
]);

export function isInAttribute(event: KeyboardEvent, attributeName: string): boolean {
  return event
    .composedPath()
    .some((node) => node instanceof Element && node.hasAttribute(attributeName));
}

// Walks `composedPath()` so Shadow DOM widgets (such as feedback editors) never trigger game hotkeys.
export function isTyping(
  event: KeyboardEvent,
  ignoreAttributes: readonly string[] = ["data-feedback-engine"],
): boolean {
  for (const attr of ignoreAttributes) {
    if (isInAttribute(event, attr)) return true;
  }
  const target = event.composedPath()[0];
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(target.type);
  return (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

export function isOnButton(event: KeyboardEvent): boolean {
  return event.composedPath()[0] instanceof HTMLButtonElement;
}

export function isModalOpen(selector = DEFAULT_MODAL_SELECTOR): boolean {
  return topModal(selector) !== null;
}

// LIFO Escape handler stack so only the topmost open cover/dialog responds to Escape.
export class Covers {
  readonly #open: (() => void)[] = [];

  get depth(): number {
    return this.#open.length;
  }

  add(close: () => void): () => void {
    this.#open.push(close);
    return () => {
      const at = this.#open.lastIndexOf(close);
      if (at >= 0) this.#open.splice(at, 1);
    };
  }

  closeTop(): boolean {
    const close = this.#open.at(-1);
    close?.();
    return close !== undefined;
  }
}

type ViewPart = { read: () => unknown; write: (value: never) => void };

// Registry for ephemeral panel view state (open tabs, half-filled forms) so debug/studio snapshots can restore them.
export class ViewState {
  readonly #parts = new Map<string, ViewPart>();
  #waiting = new Map<string, unknown>();

  register<T>(name: string, part: { read: () => T; write: (value: T) => void }): () => void {
    const entry = part as ViewPart;
    this.#parts.set(name, entry);
    if (this.#waiting.has(name)) {
      (entry.write as (value: unknown) => void)(this.#waiting.get(name));
      this.#waiting.delete(name);
    }
    return () => {
      if (this.#parts.get(name) === entry) this.#parts.delete(name);
    };
  }

  read(): Record<string, unknown> {
    return Object.fromEntries([...this.#parts].map(([name, part]) => [name, part.read()]));
  }

  write(values: Record<string, unknown>): void {
    this.#waiting = new Map(Object.entries(values));
    for (const [name, part] of this.#parts) {
      if (!this.#waiting.has(name)) continue;
      (part.write as (value: unknown) => void)(this.#waiting.get(name));
      this.#waiting.delete(name);
    }
  }
}
