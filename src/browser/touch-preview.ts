/**
 * Attach to a preview and its trigger(s). Touching a trigger once inspects it,
 * touching it again lets the usual click through. Controls inside the preview
 * stay single-tap. Mouse, pen and keyboard keep their own hover/focus behavior.
 */
export function touchPreview(selector: string, change?: (trigger: HTMLElement | null) => void) {
  return (region: HTMLElement) => {
    let active: HTMLElement | null = null;
    let touch = false;

    function close() {
      if (!active) return;
      active.removeAttribute("data-touch-preview");
      active = null;
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("blur", close);
      change?.(null);
    }

    function outside(event: Event) {
      if (!event.composedPath().includes(region)) close();
    }

    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    }

    // Some browsers still send a MouseEvent for a touch click. Wait for the
    // click itself so scrolling a list neither opens nor activates a preview.
    function down(event: PointerEvent) {
      touch = event.pointerType === "touch" && event.isPrimary;
      if (event.pointerType !== "touch") close();
    }

    function click(event: MouseEvent) {
      if (!touch || !event.detail) return;
      touch = false;
      const target =
        event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null;
      if (!target || !region.contains(target)) return;
      const again = target === active;
      close();
      if (again) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      active = target;
      active.setAttribute("data-touch-preview", "");
      document.addEventListener("pointerdown", outside, true);
      document.addEventListener("focusin", outside, true);
      document.addEventListener("keydown", escape, true);
      window.addEventListener("blur", close);
      change?.(target);
    }

    region.addEventListener("pointerdown", down, true);
    region.addEventListener("click", click, true);
    return () => {
      close();
      region.removeEventListener("pointerdown", down, true);
      region.removeEventListener("click", click, true);
    };
  };
}
