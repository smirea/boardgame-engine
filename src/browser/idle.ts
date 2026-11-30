type IdleHost = {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

export function scheduleIdle(
  run: () => void,
  options?: { timeout?: number; fallbackDelayMs?: number },
): () => void {
  const host = globalThis as unknown as IdleHost;
  let active = true;
  const invoke = () => {
    if (!active) return;
    active = false;
    run();
  };
  if (typeof host.requestIdleCallback === "function") {
    const id = host.requestIdleCallback(invoke, { timeout: options?.timeout ?? 2000 });
    return () => {
      if (!active) return;
      active = false;
      host.cancelIdleCallback?.(id);
    };
  }
  const timer = setTimeout(invoke, options?.fallbackDelayMs ?? 120);
  return () => {
    if (!active) return;
    active = false;
    clearTimeout(timer);
  };
}
