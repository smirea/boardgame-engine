import { reconciler } from "../core/patch.ts";

// Measures HUD panels overlapping a board stage (settling after CSS/Web Animations) so fitBoard avoids covering board targets.
export function measurePanels(source) {
  let covered = $state.raw([]);
  let sides = $state.raw({ left: 0, right: 0 });
  const sameCovered = reconciler();
  const sameSides = reconciler();

  $effect(() => {
    void source.layout;
    const stage = source.stage;
    if (!stage) {
      covered = [];
      sides = { left: 0, right: 0 };
      return;
    }

    const leftColumn = source.leftColumn ?? null;
    const rightColumn = source.rightColumn ?? null;
    const columns = [leftColumn, rightColumn].filter((column) => column instanceof HTMLElement);
    const extras = [...(source.extraPanels ?? []), source.dock ?? null].filter(
      (el) => el instanceof HTMLElement,
    );
    const panels = [...columns.flatMap((column) => [...column.children]), ...extras];

    const extent = (element) => {
      const boxes = [element, ...element.children].map((child) => child.getBoundingClientRect());
      const left = Math.min(...boxes.map((box) => box.left));
      const top = Math.min(...boxes.map((box) => box.top));
      const right = Math.max(...boxes.map((box) => box.right));
      const bottom = Math.max(...boxes.map((box) => box.bottom));
      return { left, top, width: right - left, height: bottom - top };
    };

    const measure = () => {
      const origin = stage.getBoundingClientRect();
      const next = panels.map((panel) => {
        const box = extent(panel);
        return {
          x: box.left - origin.x,
          y: box.top - origin.y,
          width: box.width,
          height: box.height,
          firm:
            source.isFirm?.(panel) ??
            (panel.hasAttribute("data-panel-firm") || panel.classList.contains("actions-slot")),
        };
      });

      const reach = (column, side, top) =>
        column instanceof HTMLElement
          ? Math.max(
              0,
              ...[...column.children].map((child) => {
                const box = child.getBoundingClientRect();
                if (box.bottom <= top) return 0;
                return side === "left" ? box.right - origin.left : origin.right - box.left;
              }),
            )
          : 0;

      const dockTop = source.dock instanceof HTMLElement ? extent(source.dock).top : origin.bottom;
      const reached = {
        left: reach(leftColumn, "left", dockTop),
        right: reach(rightColumn, "right", dockTop),
      };

      covered = sameCovered(next);
      sides = sameSides(reached);
    };

    let gone = false;
    let landing = false;
    const settle = () => {
      measure();
      if (landing) return;
      const flying = panels
        .flatMap((panel) => panel.getAnimations())
        .filter(
          (animation) =>
            animation.playState !== "finished" &&
            Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)),
        );
      if (flying.length === 0) return;
      landing = true;
      void Promise.allSettled(flying.map((animation) => animation.finished)).then(() => {
        landing = false;
        if (!gone) requestAnimationFrame(() => !gone && settle());
      });
    };

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(settle);
    });
    for (const element of [stage, ...panels]) observer.observe(element);
    settle();

    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  });

  return {
    get covered() {
      return covered;
    },
    get sides() {
      return sides;
    },
  };
}
