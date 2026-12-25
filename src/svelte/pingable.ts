import type { Attachment } from "svelte/attachments";
import {
  attachDomPingFeedback,
  markExplicitFeedback,
  registerPingTarget,
} from "../browser/ping-feedback.ts";
import type { PingTargetSpec } from "../browser/ping-feedback.ts";

export type PingableFn = {
  (target: string | null | undefined, data?: () => unknown): Attachment<Element>;
  (target: string | null | undefined, name: string, data?: () => unknown): Attachment<Element>;
  (spec: PingTargetSpec | null | undefined): Attachment<Element>;
};

export type PingableAttachment = PingableFn & {
  /** What `@stefan.inc/boardgame-engine/vite` rewrites `pingable(` into so production builds keep `file:line`. */
  at(source: string, fallbackName?: string): PingableFn;
};

function createPingable(defaults?: { source?: string; fallbackName?: string }): PingableFn {
  return (
    first: string | PingTargetSpec | null | undefined,
    second?: string | (() => unknown),
    third?: () => unknown,
  ): Attachment<Element> => {
    if (!first) return () => {};

    let spec: PingTargetSpec;
    if (typeof first === "string") {
      if (typeof second === "string") {
        spec = {
          target: first,
          name: second,
          data: third,
          source: defaults?.source,
        };
      } else {
        spec = {
          target: first,
          data: second,
          source: defaults?.source,
        };
      }
    } else {
      spec =
        defaults?.source && !first.source ? { ...first, source: defaults.source } : first;
    }

    return (element) => registerPingTarget(element, spec, { fallbackName: defaults?.fallbackName });
  };
}

/**
 * Marks a Svelte element as a Tab-ping target (`data-ping` / `data-ping-group` / `data-ping-fallback`)
 * and automatically registers it as a rich component node with `@stefan.inc/feedback-engine` when connected.
 */
export const pingable: PingableAttachment = Object.assign(createPingable(), {
  at: (source: string, fallbackName?: string) => createPingable({ source, fallbackName }),
});

/**
 * Attaches automatic Feedback Engine mapping to an element that already sets `data-ping*`
 * attributes in markup. Injected automatically by `@stefan.inc/boardgame-engine/vite`.
 */
export function __bgePingFeedback(source?: string, fallbackName?: string): Attachment<Element> {
  return (element) => attachDomPingFeedback(element, { source, fallbackName });
}

/**
 * Marks an element that carries both `data-ping*` and an explicit `{@attach feedback(...)}` tag
 * so automatic DOM observation does not overwrite the explicit Feedback tag.
 */
export function __bgeExplicitFeedback(): Attachment<Element> {
  return (element) => markExplicitFeedback(element);
}

/** Internal helper: a built-in component's ping data, plus whatever its caller's `feedbackData()` adds. */
export function withFeedbackData(base: object, feedbackData: (() => unknown) | undefined): object {
  const extra = feedbackData?.();
  if (extra && typeof extra === "object" && !Array.isArray(extra)) {
    return { ...base, ...(extra as Record<string, unknown>) };
  }
  return extra !== undefined ? { ...base, value: extra } : base;
}

/** Internal helper for built-in tabletop components so they report caller `feedbackSource` or a distinct component fallback. */
export function pingableFromComponent(
  defaultSource: string,
  spec: PingTargetSpec | null | undefined,
): Attachment<Element> {
  if (!spec) return () => {};
  return (element) => registerPingTarget(element, spec, { defaultSource });
}
