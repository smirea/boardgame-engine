import { prefersReducedMotion } from "./motion.ts";

export type FlyToOptions = {
  delay?: number;
  duration?: number;
  zIndex?: string;
  arcLift?: number;
};

// Lifts a clone of `from` in an arc onto `to`, compensating for CSS zoom and pulsing `to` on landing.
export function flyTo(
  from: HTMLElement,
  to: Element,
  options: FlyToOptions = {},
): Promise<void> {
  if (prefersReducedMotion()) return Promise.resolve();
  const delay = options.delay ?? 0;
  const duration = options.duration ?? 1100;
  const zIndex = options.zIndex ?? "var(--z-flight, 95)";
  const arcLift = options.arcLift ?? 70;

  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  const into = end.width > start.width * 1.5 && end.height > start.height * 1.5;
  const cssZoom = (from as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom;
  const zoom = from.offsetWidth ? start.width / from.offsetWidth : (cssZoom ?? 1);
  const fly = into
    ? Math.min(0.3, 48 / Math.max(1, start.width))
    : Math.min(end.width / Math.max(1, start.width), end.height / Math.max(1, start.height));
  const dx = end.left + end.width / 2 - (start.left + start.width / 2);
  const dy = end.top + end.height / 2 - (start.top + start.height / 2);
  const width = start.width / zoom;
  const height = start.height / zoom;

  const ghost = from.cloneNode(true) as HTMLElement;
  Object.assign(ghost.style, {
    position: "fixed",
    top: `${start.top + (start.height - height) / 2}px`,
    left: `${start.left + (start.width - width) / 2}px`,
    width: `${width}px`,
    height: `${height}px`,
    margin: "0",
    zIndex,
    pointerEvents: "none",
    transform: "none",
    transition: "none",
    fontSize: getComputedStyle(from).fontSize,
  });
  document.body.append(ghost);

  const at = (x: number, y: number, size: number, turn: number) =>
    `translate(${x}px, ${y}px) scale(${size * zoom}) rotate(${turn}deg)`;

  const flight = ghost.animate(
    [
      { transform: at(0, 0, 1, 0), opacity: 1, filter: "drop-shadow(0 0 0 rgb(0 0 0 / 0))" },
      {
        transform: at(0, -14, 1.06, -3),
        filter: "drop-shadow(0 0.8rem 1rem rgb(0 0 0 / 0.45))",
        offset: 0.2,
      },
      { transform: at(dx * 0.5, dy * 0.5 - arcLift, (1 + fly) * 0.55, 5), offset: 0.6 },
      {
        transform: at(dx, dy, fly, 0),
        opacity: into ? 0 : 1,
        filter: "drop-shadow(0 0 0 rgb(0 0 0 / 0))",
      },
    ],
    { duration, delay, easing: "cubic-bezier(0.5, 0, 0.25, 1)", fill: "both" },
  );

  return new Promise((resolve) => {
    const done = () => {
      ghost.remove();
      resolve();
    };
    flight.onfinish = () => {
      to.animate([{ scale: "1" }, { scale: into ? "1.03" : "1.15" }, { scale: "1" }], {
        duration: 380,
        easing: "cubic-bezier(0.3, 1.6, 0.5, 1)",
      });
      done();
    };
    flight.oncancel = done;
  });
}

export function destination(...names: string[]): Element | null {
  for (const name of names) {
    const found = document.querySelector(`[data-dest~="${CSS.escape(name)}"]`);
    if (found) return found;
  }
  return null;
}

export function computeFlipTransform(fromEl: Element, toEl: Element): string | null {
  const from = fromEl.getBoundingClientRect();
  const to = toEl.getBoundingClientRect();
  if (!from.width || !to.width) return null;
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  return `translate(${x}px, ${y}px) scale(${from.width / to.width})`;
}
