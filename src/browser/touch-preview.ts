/**
 * Attach to a preview and its trigger(s). Touching a trigger once inspects it,
 * touching it again lets the usual click through. Controls inside the preview
 * stay single-tap and can call dismiss after acting. Mouse, pen and keyboard
 * keep their own hover/focus behavior.
 */
export function touchPreview(selector: string, change?: (trigger: HTMLElement | null, dismiss: () => void) => void) {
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
      change?.(null, close);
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

    function cancel() {
      touch = false;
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
      change?.(target, close);
    }

    region.addEventListener("pointerdown", down, true);
    region.addEventListener("pointercancel", cancel, true);
    region.addEventListener("click", click, true);
    return () => {
      close();
      region.removeEventListener("pointerdown", down, true);
      region.removeEventListener("pointercancel", cancel, true);
      region.removeEventListener("click", click, true);
    };
  };
}

/** Hover and keyboard focus share one preview. Pass a trigger selector to also
 * preview on the first tap, or null to keep all actions immediately tappable. */
export function previewRegion(
  selector: string | null,
  change: (region: HTMLElement | null, inspecting: boolean) => void,
) {
  return (region: HTMLElement) => {
    let hovered = false;
    let focused = false;
    let inspecting = false;
    let visible = false;
    const update = () => {
      const open = hovered || focused || inspecting;
      if (!open && !visible) return;
      visible = open;
      change(open ? region : null, inspecting);
    };
    const hover = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      hovered = event.type === "pointerenter";
      update();
    };
    const focus = (event: FocusEvent) => {
      const into = event.relatedTarget;
      if (event.type === "focusout" && into instanceof Node && region.contains(into)) return;
      focused =
        event.type === "focusin" &&
        event.target instanceof Element &&
        event.target.matches(":focus-visible");
      update();
    };
    const release = selector
      ? touchPreview(selector, (node) => {
          inspecting = !!node;
          update();
        })(region)
      : undefined;
    region.addEventListener("pointerenter", hover);
    region.addEventListener("pointerleave", hover);
    region.addEventListener("focusin", focus);
    region.addEventListener("focusout", focus);
    return () => {
      hovered = focused = false;
      release?.();
      update();
      region.removeEventListener("pointerenter", hover);
      region.removeEventListener("pointerleave", hover);
      region.removeEventListener("focusin", focus);
      region.removeEventListener("focusout", focus);
    };
  };
}
