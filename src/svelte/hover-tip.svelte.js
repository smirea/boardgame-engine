import { createAttachmentKey } from "svelte/attachments";
import { touchPreview } from "../browser/touch-preview.ts";
import { keepViewState } from "./context.ts";

// Tooltip the pointer can cross into, with a leave grace window and arrow-key section navigation (since Tab pings).
export class HoverTip {
  open = $state(null);
  section = $state(null);
  #closeDelayMs;
  #closing;

  constructor(name, options) {
    this.#closeDelayMs = options?.closeDelayMs ?? 160;
    if (name) {
      keepViewState(
        name,
        () => ({ open: this.open, section: this.section }),
        (value) => {
          clearTimeout(this.#closing);
          this.open = value.open;
          this.section = value.section;
        },
      );
    }
  }

  show = (which) => {
    clearTimeout(this.#closing);
    if (this.open !== which) this.section = null;
    this.open = which;
  };

  close = () => {
    clearTimeout(this.#closing);
    this.open = null;
    this.section = null;
  };

  trigger = (which) => ({
    "data-tip-trigger": which,
    "aria-expanded": this.open === which,
    onpointerenter: (event) => {
      if (event.pointerType !== "touch") this.show(which);
    },
    onfocus: () => this.show(which),
  });

  region = {
    [createAttachmentKey()]: touchPreview("[data-tip-trigger]", (node) => {
      if (node) this.show(node.dataset.tipTrigger);
      else this.close();
    }),
    onpointerenter: () => {
      clearTimeout(this.#closing);
    },
    onpointerleave: (event) => {
      if (event.pointerType === "touch") return;
      clearTimeout(this.#closing);
      this.#closing = setTimeout(this.close, this.#closeDelayMs);
    },
    onfocusout: (event) => {
      if (event.currentTarget.querySelector("[data-touch-preview]")) return;
      const into = event.relatedTarget;
      if (!(into instanceof Node && event.currentTarget.contains(into))) this.close();
    },
    onkeydown: (event) => {
      if (event.key === "Escape" && this.open) {
        this.close();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const sections = [...event.currentTarget.querySelectorAll("[data-section]")];
      if (!sections.length) return;
      event.preventDefault();
      const at = sections.indexOf(document.activeElement);
      const next = event.key === "ArrowDown" ? at + 1 : at < 0 ? sections.length - 1 : at - 1;
      sections[Math.max(0, Math.min(sections.length - 1, next))].focus();
    },
  };

  sectionOf = (key, label) => ({
    role: "button",
    tabindex: 0,
    "aria-label": label,
    "aria-expanded": this.section === key,
    "data-section": key,
    onpointerenter: (event) => {
      if (event.pointerType !== "touch") this.section = key;
    },
    onfocus: () => {
      this.section = key;
    },
    onclick: () => {
      this.section = key;
    },
  });
}
