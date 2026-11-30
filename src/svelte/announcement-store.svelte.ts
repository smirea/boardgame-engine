export type Toast = {
  id: number;
  text: string;
  tone: string;
};

export type Banner = {
  id: number;
  title: string;
  text: string;
};

export function createAnnouncements(options?: { defaultToastMs?: number }) {
  const defaultToastMs = options?.defaultToastMs ?? 5200;
  let toasts = $state.raw<Toast[]>([]);
  let banner = $state.raw<Banner | null>(null);
  let nextId = 1;
  let held = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const after = (ms: number, run: () => void) => {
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

  function toast(text: string, tone = "", ms = defaultToastMs) {
    clearHeld();
    const id = nextId++;
    toasts = [...toasts, { id, text, tone }];
    after(ms, () => {
      toasts = toasts.filter((entry) => entry.id !== id);
    });
  }

  function raise(title: string, text: string, ms = 3200) {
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

  function restore(
    kept: readonly { text: string; tone: string }[],
    stamp: { title: string; text: string } | null,
  ) {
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
