export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Marks the root element with `data-window-inactive` while unfocused or hidden so CSS ambient animations pause.
export function bindWindowActivity(
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null,
): () => void {
  if (typeof window === "undefined" || typeof document === "undefined" || !root) {
    return () => {};
  }
  const sync = () => {
    const inactive = document.hidden || !document.hasFocus();
    if (inactive) root.setAttribute("data-window-inactive", "");
    else root.removeAttribute("data-window-inactive");
  };
  sync();
  window.addEventListener("focus", sync);
  window.addEventListener("blur", sync);
  document.addEventListener("visibilitychange", sync);
  return () => {
    window.removeEventListener("focus", sync);
    window.removeEventListener("blur", sync);
    document.removeEventListener("visibilitychange", sync);
    root.removeAttribute("data-window-inactive");
  };
}
