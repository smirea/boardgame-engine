import { prefersReducedMotion } from "../browser/motion.ts";

// Token-cancelled sequential async cue runner so undo, reconnect, or replay seek aborts stale animations cleanly.
export class CueSequencer {
  #pending = $state(0);
  #token = 0;
  #chain = Promise.resolve();
  #reduceMotion;
  #onCancel;

  constructor(options) {
    this.#reduceMotion = options?.reduceMotion ?? prefersReducedMotion;
    this.#onCancel = options?.onCancel;
  }

  get playing() {
    return this.#pending > 0;
  }

  get token() {
    return this.#token;
  }

  enqueue(cues, view, play) {
    const runToken = this.#token;
    this.#pending += 1;
    const ctx = {
      alive: () => runToken === this.#token,
      reduceMotion: this.#reduceMotion,
      pause: (ms) => {
        const wait = this.#reduceMotion() ? 0 : ms;
        return new Promise((resolve) => setTimeout(() => resolve(runToken === this.#token), wait));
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

  cancel() {
    this.#token += 1;
    this.#pending = 0;
    this.#chain = Promise.resolve();
    this.#onCancel?.();
  }
}
