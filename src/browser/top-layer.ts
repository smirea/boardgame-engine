export type TopLayerAlign = "left" | "right" | "center";
export type TopLayerPlacement = "bottom" | "top" | "left" | "right" | "beside";

export type TopLayerOptions = {
  align?: TopLayerAlign;
  placement?: TopLayerPlacement;
  gap?: number | (() => number);
  margin?: number | (() => number);
};

function rootFontPx(): number {
  if (typeof window === "undefined") return 16;
  const parsed = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 16;
}

function pxToRem(px: number): string {
  return `${(px / rootFontPx()).toFixed(4)}rem`;
}

function resolvePx(value: number | (() => number) | undefined, fallback: number): number {
  if (typeof value === "function") return value();
  return value ?? fallback;
}

function openPopover(node: HTMLElement): void {
  if ("showPopover" in node && typeof node.showPopover === "function") {
    try {
      if (!node.matches(":popover-open")) node.showPopover();
    } catch {
      // Fixed positioning at --z-tooltip still applies if popover is unsupported.
    }
  }
}

function closePopover(node: HTMLElement): void {
  if ("hidePopover" in node && typeof node.hidePopover === "function") {
    try {
      if (node.matches(":popover-open")) node.hidePopover();
    } catch {
      // Already closed or disconnected.
    }
  }
}

/**
 * Promotes a floating popover/tooltip into the browser's Top Layer (`popover="manual"`)
 * and anchors it to `getAnchor()` in viewport coordinates with edge flipping and clamping.
 */
export function anchoredTopLayer(
  getAnchor: () => HTMLElement | null | undefined,
  options: TopLayerOptions = {},
): (node: HTMLElement) => () => void {
  return (node) => {
    node.setAttribute("popover", "manual");
    node.setAttribute("data-top-layer", "anchored");
    openPopover(node);

    const align = options.align ?? "left";
    const preferred = options.placement ?? "bottom";

    const place = () => {
      const anchor = getAnchor();
      if (!anchor) return;
      const gap = resolvePx(options.gap, 8);
      const viewportMargin = resolvePx(options.margin, 12);
      const a = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const onLeft = a.left > vw - a.right;
      if (preferred === "beside") {
        node.style.setProperty("--anchor-bottom", pxToRem(a.bottom));
        node.style.setProperty(
          "--anchor-room",
          pxToRem(Math.max(a.left, vw - a.right) - gap - viewportMargin),
        );
      }
      const box = node.getBoundingClientRect();
      let left =
        align === "right"
          ? a.right - box.width
          : align === "center"
            ? a.left + a.width / 2 - box.width / 2
            : a.left;
      let top = preferred === "top" ? a.top - box.height - gap : a.bottom + gap;

      if (preferred === "beside") {
        left = onLeft ? a.left - box.width - gap : a.right + gap;
        top = Math.min(a.bottom - box.height, a.top + (a.height - box.height) / 2);
      } else if (preferred === "left" && a.left - box.width - gap >= viewportMargin) {
        left = a.left - box.width - gap;
        top = a.top + (a.height - box.height) / 2;
      } else if (preferred === "right" && a.right + box.width + gap <= vw - viewportMargin) {
        left = a.right + gap;
        top = a.top + (a.height - box.height) / 2;
      } else if (
        preferred !== "top" &&
        top + box.height > vh - viewportMargin &&
        a.top - box.height - gap >= viewportMargin
      ) {
        top = a.top - box.height - gap;
      } else if (
        preferred === "top" &&
        top < viewportMargin &&
        a.bottom + gap + box.height <= vh - viewportMargin
      ) {
        top = a.bottom + gap;
      }

      left = Math.max(viewportMargin, Math.min(vw - box.width - viewportMargin, left));
      top = Math.max(viewportMargin, Math.min(vh - box.height - viewportMargin, top));

      node.style.left = pxToRem(Math.round(left));
      node.style.top = pxToRem(Math.round(top));
    };

    const raf = requestAnimationFrame(place);
    place();
    const ro = new ResizeObserver(place);
    ro.observe(node);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      closePopover(node);
    };
  };
}

export function centeredTopLayer(): (node: HTMLElement) => () => void {
  return (node) => {
    node.setAttribute("popover", "manual");
    node.setAttribute("data-top-layer", "centered");
    openPopover(node);
    return () => closePopover(node);
  };
}

let activePopover: {
  dismiss: () => void;
  popover: HTMLElement | undefined;
  observer?: MutationObserver;
} | null = null;

export function hasActiveTopLayer(): boolean {
  return activePopover !== null;
}

function escapeTopLayer(event: KeyboardEvent): void {
  if (!activePopover || event.key !== "Escape" || event.defaultPrevented) return;
  const { popover, dismiss } = activePopover;
  if (
    popover &&
    (popover.closest("[inert]") ||
      (typeof popover.checkVisibility === "function" &&
        !popover.checkVisibility({ visibilityProperty: true })))
  ) {
    dismiss();
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) dismiss();
}

export function claimTopLayer(dismiss: () => void, popover?: HTMLElement): void {
  if (popover?.closest("[inert]")) {
    dismiss();
    return;
  }
  if (activePopover) {
    activePopover.observer?.disconnect();
    if (activePopover.dismiss !== dismiss) activePopover.dismiss();
  }
  const entry: {
    dismiss: () => void;
    popover: HTMLElement | undefined;
    observer?: MutationObserver;
  } = { dismiss, popover };
  activePopover = entry;
  if (popover && typeof MutationObserver !== "undefined") {
    // A manual popover stays in the Top Layer when a cover makes its ancestor inert.
    const observer = new MutationObserver(() => {
      if (popover.closest("[inert]")) dismiss();
    });
    for (let parent = popover.parentElement; parent; parent = parent.parentElement) {
      observer.observe(parent, { attributeFilter: ["inert"] });
    }
    entry.observer = observer;
  }
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", escapeTopLayer, true);
  }
}

export function releaseTopLayer(dismiss: () => void): void {
  if (activePopover?.dismiss !== dismiss) return;
  activePopover.observer?.disconnect();
  activePopover = null;
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", escapeTopLayer, true);
  }
}
