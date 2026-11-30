import type { Attachment } from "svelte/attachments";
import {
  feedback as rawFeedback,
  githubIcon,
  setupFeedbackEngine,
} from "@stefan.inc/feedback-engine/svelte";
import type {
  FeedbackEngine,
  FeedbackFile,
  FeedbackOptions,
  FeedbackReport,
  FeedbackRepresentable,
  Webhook,
  WebhookValues,
} from "@stefan.inc/feedback-engine/svelte";
import {
  connectPingFeedback,
  describePingElement,
  disconnectPingFeedback,
  isPingFeedbackConnected,
  markExplicitFeedback,
  readElementPingContext,
} from "../browser/ping-feedback.ts";
import type {
  ConnectPingFeedbackOptions,
  PingElementFeedbackDescription,
  PingTargetContext,
  PingTargetSpec,
} from "../browser/ping-feedback.ts";
import {
  buildPingFeedbackData,
  formatPingFeedbackName,
  parsePingTarget,
} from "../core/ping-feedback.ts";
import type { ParsedPingTarget, PingDomSnapshot } from "../core/ping-feedback.ts";
import { pingable } from "../svelte/pingable.ts";
import type { PingableAttachment, PingableFn } from "../svelte/pingable.ts";

export type TabletopFeedbackOptions = FeedbackOptions & {
  /**
   * Configure automatic mapping of pingable elements (`pingable()`, built-in tabletop components,
   * and `[data-ping*]` DOM elements) into Feedback captures. Pass `false` to disable.
   */
  ping?: ConnectPingFeedbackOptions | false;
};

type NamedFeedback = (name?: string, data?: () => unknown) => Attachment<Element>;

function wrapTagFn(fn: NamedFeedback, defaultData?: () => unknown): NamedFeedback {
  return (name, data) => (element) => {
    const unmark = markExplicitFeedback(element);
    const dataFn = data ?? defaultData;
    const ctx = readElementPingContext(element);
    const hasPing = Boolean(ctx.target || ctx.group.length > 0 || ctx.fallback.length > 0);
    const effectiveData = hasPing
      ? (): unknown => {
          const live = readElementPingContext(element);
          const base = dataFn?.();
          if (!live.target && live.group.length === 0 && live.fallback.length === 0) return base;
          return buildPingFeedbackData({
            target: live.target,
            group: live.group,
            fallback: live.fallback,
            data: base,
          });
        }
      : dataFn;
    const cleanup = fn(name, effectiveData)(element);
    return () => {
      if (typeof cleanup === "function") cleanup();
      unmark();
    };
  };
}

/**
 * Drop-in wrapper around `@stefan.inc/feedback-engine/svelte`'s `feedback` attachment that also
 * marks the element so automatic DOM ping observation never overwrites explicit Feedback tags, and
 * automatically includes `data-ping*` identity when present on the same element.
 */
export const feedback: NamedFeedback & {
  /** What `@stefan.inc/boardgame-engine/vite` rewrites `feedback(` into. */
  at(source: string, name: string, data?: () => unknown): NamedFeedback;
} = Object.assign(wrapTagFn(rawFeedback), {
  at: (source: string, name: string, data?: () => unknown) =>
    wrapTagFn(rawFeedback.at(source, name, data), data),
});

/**
 * Starts `@stefan.inc/feedback-engine` and automatically maps every pingable element
 * (`{@attach pingable(...)}`, `<DeckPile>`, `<HandFan>`, `<CardSpread>`, `<TopTip>`, `<VoteButton>`,
 * and raw `data-ping*` elements) into rich Feedback nodes.
 */
export function setupTabletopFeedback(options: TabletopFeedbackOptions = {}): FeedbackEngine {
  const { ping, ...feedbackOptions } = options;
  const engine = setupFeedbackEngine(feedbackOptions);
  const stopPing = ping === false ? () => {} : connectPingFeedback(rawFeedback, ping ?? {});

  return {
    context: (name, value) => engine.context(name, value),
    present: () => engine.present(),
    showPill: () => engine.showPill(),
    countdown: (seconds) => engine.countdown(seconds),
    capture: () => engine.capture(),
    get lastExport() {
      return engine.lastExport;
    },
    destroy() {
      stopPing();
      engine.destroy();
    },
  };
}

export {
  buildPingFeedbackData,
  connectPingFeedback,
  describePingElement,
  disconnectPingFeedback,
  formatPingFeedbackName,
  githubIcon,
  isPingFeedbackConnected,
  parsePingTarget,
  pingable,
  setupFeedbackEngine,
};
export type {
  ConnectPingFeedbackOptions,
  FeedbackEngine,
  FeedbackFile,
  FeedbackOptions,
  FeedbackReport,
  FeedbackRepresentable,
  ParsedPingTarget,
  PingableAttachment,
  PingableFn,
  PingDomSnapshot,
  PingElementFeedbackDescription,
  PingTargetContext,
  PingTargetSpec,
  Webhook,
  WebhookValues,
};
