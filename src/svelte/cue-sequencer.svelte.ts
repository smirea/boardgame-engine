import { prefersReducedMotion } from "../browser/motion.ts";

export type CueRunContext = {
  readonly alive: () => boolean;
  readonly reduceMotion: () => boolean;
  readonly pause: (ms: number) => Promise<boolean>;
};

// Token-cancelled sequential async cue runner so undo, reconnect, or replay seek aborts stale animations cleanly.
export class CueSequencer<Cue, View = undefined> {
  #pending = $state(0);
  #token = 0;
  #chain: Promise<void> = Promise.resolve();
  readonly #reduceMotion: () => boolean;
  readonly #onCancel: (() => void) | undefined;

  constructor(options?: { reduceMotion?: () => boolean; onCancel?: () => void }) {
    this.#reduceMotion = options?.reduceMotion ?? prefersReducedMotion;
    this.#onCancel = options?.onCancel;
  }

  get playing(): boolean {
    return this.#pending > 0;
  }

  get token(): number {
    return this.#token;
  }

  enqueue(
    cues: readonly Cue[],
    view: View,
    play: (cues: readonly Cue[], view: View, ctx: CueRunContext) => Promise<void>,
  ): void {
    const runToken = this.#token;
    this.#pending += 1;
    const ctx: CueRunContext = {
      alive: () => runToken === this.#token,
      reduceMotion: this.#reduceMotion,
      pause: (ms) => {
        const wait = this.#reduceMotion() ? 0 : ms;
        return new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(runToken === this.#token), wait),
        );
      },
    };
    this.#chain = this.#chain
      .then(() => (runToken === this.#token ? play(cues, view, ctx) : undefined))
      .catch((error) => console.error("Animation cue sequence failed:", error))
      .finally(() => {
        if (runToken !== this.#token) return;
        this.#pending = Math.max(0, this.#pending - 1);
      });
  }

  cancel(): void {
    this.#token += 1;
    this.#pending = 0;
    this.#chain = Promise.resolve();
    this.#onCancel?.();
  }
}
