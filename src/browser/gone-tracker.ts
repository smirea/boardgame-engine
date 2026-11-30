export type GonePlayerTrackerOptions = {
  graceMs?: number;
  now?: () => number;
  onTimeout: (playerId: string) => void;
};

// Tracks seated players who disconnected during a table-wide wait so an absent player never deadlocks a vote.
export class GonePlayerTracker {
  readonly #graceMs: number;
  readonly #now: () => number;
  readonly #onTimeout: (playerId: string) => void;
  readonly #goneSince = new Map<string, number>();
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: GonePlayerTrackerOptions) {
    this.#graceMs = options.graceMs ?? 20_000;
    this.#now = options.now ?? (() => Date.now());
    this.#onTimeout = options.onTimeout;
  }

  reconcile(input: {
    active: boolean;
    waiting?: boolean;
    selfId: string;
    seatedIds: readonly string[];
    connectedIds: ReadonlySet<string>;
  }): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    if (!input.active) {
      this.#goneSince.clear();
      return;
    }

    const seated = new Set(input.seatedIds);
    const now = this.#now();

    for (const id of this.#goneSince.keys()) {
      if (input.connectedIds.has(id) || !seated.has(id)) {
        this.#goneSince.delete(id);
      }
    }
    for (const id of seated) {
      if (!input.connectedIds.has(id) && !this.#goneSince.has(id)) {
        this.#goneSince.set(id, now);
      }
    }

    const others = [...seated].filter((id) => id !== input.selfId);
    // Do not evict anyone when no table-wide wait is active or the host cannot see any other player.
    if (
      input.waiting === false ||
      this.#goneSince.size === 0 ||
      others.every((id) => !input.connectedIds.has(id))
    ) {
      return;
    }

    const late: string[] = [];
    for (const [id, since] of this.#goneSince) {
      if (now - since >= this.#graceMs) late.push(id);
    }
    for (const id of late) {
      this.#goneSince.delete(id);
      this.#onTimeout(id);
    }

    let nextWait = Infinity;
    for (const since of this.#goneSince.values()) {
      nextWait = Math.min(nextWait, since + this.#graceMs - now);
    }
    if (Number.isFinite(nextWait)) {
      this.#timer = setTimeout(() => this.reconcile(input), Math.max(0, nextWait));
    }
  }

  dispose(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#goneSince.clear();
  }
}
