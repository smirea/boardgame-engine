import { reconciler } from "../core/patch.ts";

export type CoveredRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  firm: boolean;
};

export type PanelSides = {
  left: number;
  right: number;
};

export type PanelMeasureSource = {
  readonly stage: HTMLElement | null | undefined;
  readonly leftColumn?: HTMLElement | null | undefined;
  readonly rightColumn?: HTMLElement | null | undefined;
  readonly extraPanels?: readonly (HTMLElement | null | undefined)[];
  readonly dock?: HTMLElement | null | undefined;
  /** Read inside the effect so layout changes trigger re-measurement. */
  readonly layout?: unknown;
  /** Optional predicate flagging panels that the camera must always keep fully clear of. */
  readonly isFirm?: (element: Element) => boolean;
};

// Measures HUD panels overlapping a board stage (settling after CSS/Web Animations) so fitBoard avoids covering board targets.
export function measurePanels(source: PanelMeasureSource): {
  readonly covered: readonly CoveredRect[];
  readonly sides: Readonly<PanelSides>;
} {
  let covered = $state.raw<CoveredRect[]>([]);
  let sides = $state.raw<PanelSides>({ left: 0, right: 0 });
  const sameCovered = reconciler<CoveredRect[]>();
  const sameSides = reconciler<PanelSides>();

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
    const columns = [leftColumn, rightColumn].filter(
      (column): column is HTMLElement => column instanceof HTMLElement,
    );
    const extras = [
      ...(source.extraPanels ?? []),
      source.dock ?? null,
    ].filter((el): el is HTMLElement => el instanceof HTMLElement);
    const panels: Element[] = [...columns.flatMap((column) => [...column.children]), ...extras];

    const extent = (element: Element) => {
      const boxes = [element, ...element.children].map((child) => child.getBoundingClientRect());
      const left = Math.min(...boxes.map((box) => box.left));
      const top = Math.min(...boxes.map((box) => box.top));
      const right = Math.max(...boxes.map((box) => box.right));
      const bottom = Math.max(...boxes.map((box) => box.bottom));
      return { left, top, width: right - left, height: bottom - top };
    };

    const measure = () => {
      const origin = stage.getBoundingClientRect();
      const next: CoveredRect[] = panels.map((panel) => {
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

      const reach = (column: HTMLElement | null, side: "left" | "right", top: number) =>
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
      const reached: PanelSides = {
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
