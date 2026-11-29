import { keepViewState } from "./context.ts";

// Tooltip the pointer can cross into, with a leave grace window and arrow-key section navigation (since Tab pings).
export class HoverTip<T extends string = string> {
  open = $state<T | null>(null);
  section = $state<string | null>(null);
  readonly #closeDelayMs: number;
  #closing: ReturnType<typeof setTimeout> | undefined;

  constructor(name?: string, options?: { closeDelayMs?: number }) {
    this.#closeDelayMs = options?.closeDelayMs ?? 160;
    if (name) {
      keepViewState(
        name,
        () => ({ open: this.open, section: this.section }),
        (value: { open: T | null; section: string | null }) => {
          clearTimeout(this.#closing);
          this.open = value.open;
          this.section = value.section;
        },
      );
    }
  }

  show = (which: T): void => {
    clearTimeout(this.#closing);
    if (this.open !== which) this.section = null;
    this.open = which;
  };

  close = (): void => {
    clearTimeout(this.#closing);
    this.open = null;
    this.section = null;
  };

  region = {
    onpointerenter: (): void => {
      clearTimeout(this.#closing);
    },
    onpointerleave: (): void => {
      clearTimeout(this.#closing);
      this.#closing = setTimeout(this.close, this.#closeDelayMs);
    },
    onfocusout: (event: FocusEvent): void => {
      const into = event.relatedTarget;
      if (!(into instanceof Node && (event.currentTarget as Element).contains(into))) this.close();
    },
    onkeydown: (event: KeyboardEvent): void => {
      if (event.key === "Escape" && this.open) {
        this.close();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const sections = [
        ...(event.currentTarget as Element).querySelectorAll<HTMLElement>("[data-section]"),
      ];
      if (!sections.length) return;
      event.preventDefault();
      const at = sections.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "ArrowDown" ? at + 1 : at < 0 ? sections.length - 1 : at - 1;
      sections[Math.max(0, Math.min(sections.length - 1, next))]!.focus();
    },
  };

  sectionOf = (key: string, label: string) => ({
    role: "button" as const,
    tabindex: 0,
    "aria-label": label,
    "aria-expanded": this.section === key,
    "data-section": key,
    onpointerenter: () => {
      this.section = key;
    },
    onfocus: () => {
      this.section = key;
    },
    onclick: () => {
      this.section = key;
    },
  });
}
