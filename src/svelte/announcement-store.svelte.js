export function createAnnouncements(options) {
  const defaultToastMs = options?.defaultToastMs ?? 5200;
  let toasts = $state.raw([]);
  let banner = $state.raw(null);
  let nextId = 1;
  let held = false;
  const timers = new Set();

  const after = (ms, run) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
    }, ms);
    timers.add(timer);
  };

  function clearHeld() {
    if (!held) return;
    held = false;
    toasts = [];
    banner = null;
  }

  function toast(text, tone = "", ms = defaultToastMs) {
    clearHeld();
    const id = nextId++;
    toasts = [...toasts, { id, text, tone }];
    after(ms, () => {
      toasts = toasts.filter((entry) => entry.id !== id);
    });
  }

  function raise(title, text, ms = 3200) {
    clearHeld();
    const id = nextId++;
    banner = { id, title, text };
    after(ms, () => {
      if (banner?.id === id) banner = null;
    });
  }

  function clear() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    held = false;
    toasts = [];
    banner = null;
  }

  function restore(kept, stamp) {
    clear();
    held = kept.length > 0 || stamp !== null;
    toasts = kept.map((entry) => ({ id: nextId++, ...entry }));
    banner = stamp ? { id: nextId++, ...stamp } : null;
  }

  return {
    get toasts() {
      return toasts;
    },
    get banner() {
      return banner;
    },
    toast,
    raise,
    clear,
    clearHeld,
    restore,
  };
}
