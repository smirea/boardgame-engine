/**
 * A stationary touch can inspect a control without activating it. Leave taps, scrolling,
 * pinch and mouse input to their normal owners. Return false if there's nothing to show.
 */
export function holdToInspect(inspect: (press: PointerEvent) => void | boolean) {
  return (node: HTMLElement) => {
    let cancel: (() => void) | undefined;

    function start(press: PointerEvent) {
      if (press.pointerType !== "touch" || !press.isPrimary || press.button !== 0 || press.defaultPrevented) return;
      const target = press.target;
      if (!(target instanceof Element) || target.closest("input, textarea, select, [contenteditable=true]")) return;
      const sheet = target.closest("[popover]");
      if (sheet && node.contains(sheet)) return;

      const controller = new AbortController();
      const options = { capture: true, signal: controller.signal };
      const stop = () => {
        clearTimeout(timer);
        controller.abort();
        cancel = undefined;
      };
      cancel = stop;
      const timer = setTimeout(() => {
        stop();
        if (!node.isConnected || !node.contains(target) || node.closest("[inert]")) return;
        if (inspect(press) === false) return;

        // A touch generates a click after pointerup, even if the inspection moved the target.
        // A fresh press or keyboard activation must always get through.
        const guard = new AbortController();
        const capture = { capture: true, signal: guard.signal };
        let expiry: ReturnType<typeof setTimeout> | undefined;
        const clear = () => {
          clearTimeout(expiry);
          guard.abort();
        };
        window.addEventListener("pointerdown", e => { if (e.isPrimary) clear(); }, capture);
        window.addEventListener("pointerup", e => {
          if (e.pointerId === press.pointerId) expiry = setTimeout(clear, 750);
        }, capture);
        window.addEventListener("pointercancel", clear, capture);
        // Capturing a button's blur on release would drop the guard just before its click.
        window.addEventListener("blur", clear, { signal: guard.signal });
        window.addEventListener("pagehide", clear, capture);
        window.addEventListener("click", (event) => {
          if (!event.detail) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          clear();
        }, capture);
      }, 360);

      window.addEventListener("pointermove", event => {
        if (event.pointerId === press.pointerId &&
            Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > 8) stop();
      }, options);
      window.addEventListener("pointerdown", stop, options);
      window.addEventListener("pointerup", stop, options);
      window.addEventListener("pointercancel", stop, options);
      window.addEventListener("blur", stop, { signal: controller.signal });
      window.addEventListener("pagehide", stop, options);
    }

    node.addEventListener("pointerdown", start);
    return () => {
      node.removeEventListener("pointerdown", start);
      cancel?.();
    };
  };
}

/**
 * One preview for mouse or pen movement and a stationary finger. Wait for
 * movement so animation under a resting cursor cannot open an inspection.
 * A held preview survives lift until the next press, Escape or mouse departure.
 */
export function hoverOrHold<T extends HTMLElement>(
  show: (node: T, held: boolean) => void | boolean,
  hide: (node: T) => void,
) {
  return (node: T) => {
    let active: AbortController | undefined;

    function close() {
      if (!active) return;
      active.abort();
      active = undefined;
      hide(node);
    }

    function open(held: boolean) {
      if (show(node, held) === false) return false;
      active?.abort();
      active = new AbortController();
      const { signal } = active;
      window.addEventListener("blur", close, { signal });
      if (held) {
        window.addEventListener("pointerdown", close, { signal, capture: true });
        window.addEventListener("pointermove", event => {
          if (event.pointerType !== "touch" && !event.composedPath().includes(node)) close();
        }, { signal, capture: true });
        window.addEventListener("keydown", event => {
          if (event.key === "Escape") close();
        }, { signal });
      }
      return true;
    }

    function move(event: PointerEvent) {
      if (!active && !event.buttons && event.pointerType !== "touch") open(false);
    }

    function leave(event: PointerEvent) {
      if (event.pointerType !== "touch") close();
    }

    const detach = holdToInspect(() => open(true))(node);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", leave);
    node.addEventListener("pointercancel", close);
    return () => {
      detach();
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerleave", leave);
      node.removeEventListener("pointercancel", close);
      close();
    };
  };
}
