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
