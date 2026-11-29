import { useScheduler } from "@threlte/core";
import type { WebGLRenderer } from "three";

const DEFAULT_REST_AFTER_FRAMES = 30;

// Stops Threlte's animation loop after quiet frames and when hidden; wakes immediately on `invalidate()`.
export function restWhenStill(
  renderer: WebGLRenderer,
  restAfterFrames = DEFAULT_REST_AFTER_FRAMES,
): () => void {
  const context = useScheduler();
  let running = false;
  let quiet = 0;

  const rest = () => {
    running = false;
    renderer.setAnimationLoop(null);
  };

  const frame = (time: number) => {
    context.scheduler.run(time);
    quiet = context.shouldRender() ? 0 : quiet + 1;
    context.resetFrameInvalidation();
    if (quiet >= restAfterFrames) rest();
  };

  const wake = () => {
    if (running || document.hidden) return;
    running = true;
    quiet = 0;
    renderer.setAnimationLoop(frame);
  };

  const invalidate = context.invalidate;
  context.invalidate = () => {
    invalidate();
    wake();
  };

  const onVisibility = () => {
    if (document.hidden) rest();
    else context.invalidate();
  };

  document.addEventListener("visibilitychange", onVisibility);
  wake();

  return () => {
    document.removeEventListener("visibilitychange", onVisibility);
    context.invalidate = invalidate;
    rest();
  };
}
