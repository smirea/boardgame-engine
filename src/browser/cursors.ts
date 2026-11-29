import type { CursorPresence, CursorTool } from "../core/sketch.ts";

export type TrackedCursor = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly tool?: CursorTool;
  readonly space?: string;
  readonly resting: boolean;
  readonly updatedAt: number;
};

export type CursorTrackerOptions = {
  restAfterMs?: number;
};

// Coalesces high-frequency peer presence updates to once per animation frame and fades idle labels.
export class CursorTracker {
  readonly #restAfterMs: number;
  readonly #entries = new Map<
    string,
    { x: number; y: number; tool?: CursorTool; space?: string; resting: boolean; updatedAt: number }
  >();
  readonly #restTimers = new Map<string, ReturnType<typeof setTimeout>>();
  readonly #listeners = new Set<(cursors: Readonly<Record<string, TrackedCursor>>) => void>();
  #frame = 0;
  #snapshot: Readonly<Record<string, TrackedCursor>> = {};

  constructor(options?: CursorTrackerOptions) {
    this.#restAfterMs = options?.restAfterMs ?? 3000;
  }

  get cursors(): Readonly<Record<string, TrackedCursor>> {
    return this.#snapshot;
  }

  update(playerId: string, presence: CursorPresence): void {
    const prevTimer = this.#restTimers.get(playerId);
    if (prevTimer !== undefined) {
      clearTimeout(prevTimer);
      this.#restTimers.delete(playerId);
    }

    if (!presence) {
      if (this.#entries.delete(playerId)) this.#schedule();
      return;
    }

    const updatedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.#entries.set(playerId, {
      x: presence.x,
      y: presence.y,
      ...(presence.tool !== undefined ? { tool: presence.tool } : {}),
      ...(presence.space !== undefined ? { space: presence.space } : {}),
      resting: false,
      updatedAt,
    });

    const timer = setTimeout(() => {
      this.#restTimers.delete(playerId);
      const entry = this.#entries.get(playerId);
      if (entry && !entry.resting) {
        entry.resting = true;
        this.#schedule();
      }
    }, this.#restAfterMs);
    this.#restTimers.set(playerId, timer);

    this.#schedule();
  }

  retain(connectedIds: ReadonlySet<string>): void {
    let changed = false;
    for (const id of this.#entries.keys()) {
      if (!connectedIds.has(id)) {
        this.update(id, null);
        changed = true;
      }
    }
    if (changed) this.#schedule();
  }

  subscribe(listener: (cursors: Readonly<Record<string, TrackedCursor>>) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #schedule(): void {
    if (this.#frame) return;
    if (typeof requestAnimationFrame !== "function") {
      this.#flush();
      return;
    }
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.#flush();
    });
  }

  #flush(): void {
    const next: Record<string, TrackedCursor> = {};
    for (const [id, entry] of this.#entries) {
      next[id] = { id, ...entry };
    }
    this.#snapshot = next;
    for (const listener of this.#listeners) listener(next);
  }

  dispose(): void {
    if (this.#frame && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.#frame);
    }
    this.#frame = 0;
    for (const timer of this.#restTimers.values()) clearTimeout(timer);
    this.#restTimers.clear();
    this.#entries.clear();
    this.#listeners.clear();
  }
}
