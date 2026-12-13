import { SvelteMap } from "svelte/reactivity";

/** Reactive tracker and Svelte attachment for recoverable image/media load failures. */
export class ImageRecovery {
  #failed = new SvelteMap();
  #version = $state(0);

  get version() {
    return this.#version;
  }

  get failed() {
    return this.#failed.size > 0;
  }

  get count() {
    return this.#failed.size;
  }

  get items() {
    return [...this.#failed.entries()].map(([key, label]) => ({ key, label }));
  }

  fail(key, label = key) {
    this.#failed.set(key, label);
  }

  clear(key) {
    this.#failed.delete(key);
  }

  reset() {
    this.#failed.clear();
  }

  retry() {
    this.#failed.clear();
    this.#version += 1;
  }

  watch(key, options = {}) {
    const label = options.label ?? key;
    const timeoutMs = options.timeoutMs;
    const retryVersion = this.#version;
    return (img) => {
      void retryVersion;
      let disposed = false;
      let timer;

      const clearTimer = () => {
        if (timer !== undefined) {
          clearTimeout(timer);
          timer = undefined;
        }
      };
      const markOk = () => {
        if (disposed) return;
        clearTimer();
        this.clear(key);
        options.onload?.();
      };
      const markBad = () => {
        if (disposed) return;
        clearTimer();
        this.fail(key, label);
        options.onerror?.();
      };

      const check = () => {
        if (img.complete) {
          if (img.naturalWidth > 0) markOk();
          else markBad();
        }
      };

      if (timeoutMs && timeoutMs > 0) {
        timer = setTimeout(() => {
          if (!img.complete || img.naturalWidth === 0) markBad();
        }, timeoutMs);
      }

      img.addEventListener("load", markOk);
      img.addEventListener("error", markBad);
      check();

      return () => {
        disposed = true;
        clearTimer();
        img.removeEventListener("load", markOk);
        img.removeEventListener("error", markBad);
        this.clear(key);
      };
    };
  }
}
