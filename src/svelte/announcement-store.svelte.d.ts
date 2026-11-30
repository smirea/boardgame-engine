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

export declare function createAnnouncements(options?: { defaultToastMs?: number }): {
  readonly toasts: Toast[];
  readonly banner: Banner | null;
  toast: (text: string, tone?: string, ms?: number) => void;
  raise: (title: string, text: string, ms?: number) => void;
  clear: () => void;
  clearHeld: () => void;
  restore: (
    kept: readonly { text: string; tone: string }[],
    stamp: { title: string; text: string } | null,
  ) => void;
};
