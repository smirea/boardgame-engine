export type LogEntryBase = {
  readonly seq: number;
  readonly t: string;
};

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export function nextLogSeq(log: readonly { readonly seq: number }[]): number {
  const last = log[log.length - 1];
  return last ? last.seq + 1 : 0;
}

export function appendLog<E extends LogEntryBase>(
  log: E[],
  entry: DistributiveOmit<E, "seq">,
  seq: number = nextLogSeq(log),
): E {
  const full = { ...entry, seq } as E;
  log.push(full);
  return full;
}

export function entriesSince<E extends { readonly seq: number }>(
  log: readonly E[],
  afterSeq: number,
): E[] {
  let start = log.length;
  while (start > 0 && log[start - 1]!.seq > afterSeq) {
    start--;
  }
  return log.slice(start);
}

// Tracks a game's monotonic log across transitions; returns null on first load, rewind/undo, or non-live seek.
export class LogWatch<E extends { readonly seq: number }> {
  #seen: number | null = null;

  get seen(): number | null {
    return this.#seen;
  }

  take(log: readonly E[] | null | undefined, live = true): E[] | null {
    const entries = log ?? [];
    const newest = entries.length > 0 ? entries[entries.length - 1]!.seq : -1;
    const before = this.#seen;
    this.#seen = newest;
    if (before === null || newest < before || !live || !log) return null;
    return entriesSince(entries, before);
  }

  reset(seq: number | null = null): void {
    this.#seen = seq;
  }
}
