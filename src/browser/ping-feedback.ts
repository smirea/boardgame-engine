import {
  buildPingFeedbackData,
  formatPingFeedbackName,
  normalizePingTokens,
  parsePingTarget,
} from "../core/ping-feedback.ts";
import type { ParsedPingTarget, PingDomSnapshot } from "../core/ping-feedback.ts";

export type FeedbackTagCleanup = void | (() => void);
export type FeedbackElementAttachment = (element: Element) => FeedbackTagCleanup;
export type FeedbackTagFn = (name?: string, data?: () => unknown) => FeedbackElementAttachment;

/** Structural match for `@stefan.inc/feedback-engine/svelte`'s `feedback` export. */
export type FeedbackTagger = FeedbackTagFn & {
  at?: (source: string, name: string, data?: () => unknown) => FeedbackTagFn;
};

export type PingTargetSpec = {
  /** Primary semantic target ID (`data-ping`), e.g. `"card:cairo-01"` or `"deck:player"`. */
  target?: string | null | undefined;
  /** Group target IDs (`data-ping-group`). */
  group?: string | readonly string[] | null | undefined;
  /** Fallback target IDs (`data-ping-fallback`). */
  fallback?: string | readonly string[] | null | undefined;
  /** Human-readable Feedback component name (auto-derived from ping targets when omitted). */
  name?: string | null | undefined;
  /** Optional `file:line` source location (filled by Vite preprocessor or Svelte dev metadata). */
  source?: string | undefined;
  /** Lazy domain data getter evaluated only when Feedback captures the screen. */
  data?: (() => unknown) | undefined;
  /** Set to `false` to keep `data-ping*` attributes without registering a Feedback node. */
  feedback?: boolean | undefined;
};

export type PingTargetContext = {
  target?: string;
  group: readonly string[];
  fallback: readonly string[];
};

export type ConnectPingFeedbackOptions = {
  /**
   * Automatically observe and tag raw `[data-ping]`, `[data-ping-group]`, and `[data-ping-fallback]`
   * elements in the DOM that were not mounted via `pingable()` or the Vite preprocessor.
   * Default: `true`.
   */
  observeDom?: boolean;
  /** Root container for DOM observation (defaults to `document.body`). */
  root?: ParentNode;
  /** Include `[data-ping-fallback]`-only containers when observing raw DOM elements. Default: `true`. */
  includeFallbacks?: boolean;
  /** Custom component name resolver for pingable elements. Return `undefined` for default naming. */
  nameOf?: (
    parsed: ParsedPingTarget,
    element: Element,
    context: PingTargetContext,
  ) => string | undefined;
  /** Custom lazy data resolver evaluated at Feedback capture time for any pingable element. */
  dataOf?: (
    parsed: ParsedPingTarget,
    element: Element,
    context: PingTargetContext,
  ) => unknown;
};

export type PingElementFeedbackDescription = {
  name: string;
  source?: string;
  data: Record<string, unknown>;
};

type SvelteElementWithMeta = Element & {
  __svelte_meta?: { loc?: { file?: string; line?: number } };
};

type RegisteredEntry =
  | {
      mode: "spec";
      spec: PingTargetSpec;
      fallbackName?: string | undefined;
      defaultSource?: string | undefined;
      cleanupTag: (() => void) | null;
    }
  | {
      mode: "dom";
      source?: string | undefined;
      fallbackName?: string | undefined;
      cleanupTag: (() => void) | null;
    };

type ActiveBridge = {
  tagger: FeedbackTagger;
  options: ConnectPingFeedbackOptions;
  domTags: Map<Element, () => void>;
  observer: MutationObserver | null;
};

const FEEDBACK_HOST_SELECTOR = "[data-feedback-engine]";
const NO_FEEDBACK_ATTR = "data-ping-no-feedback";
const SOURCE_ATTR = "data-feedback-source";
const PING_SELECTOR_ALL = "[data-ping], [data-ping-group], [data-ping-fallback]";
const PING_SELECTOR_PRIMARY = "[data-ping], [data-ping-group]";

const IGNORED_DATA_ATTRS = new Set([
  "ping",
  "pingGroup",
  "pingFallback",
  "pingId",
  "pingTarget",
  "pingAlwaysReachable",
  "pingNoFeedback",
  "testid",
  "feedbackSource",
  "feedbackEngine",
  "noBoardPing",
  "hoverMenu",
  "tableModal",
  "board",
  "windowInactive",
]);

const registered = new Map<Element, RegisteredEntry>();
const explicitFeedbackCounts = new WeakMap<Element, number>();
let activeBridge: ActiveBridge | null = null;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function kebabToCamel(name: string): string {
  return name.replace(/-([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

export function readElementSource(element: Element): string | undefined {
  const loc = (element as SvelteElementWithMeta).__svelte_meta?.loc;
  if (loc?.file && typeof loc.line === "number") {
    return `${loc.file}:${loc.line}`;
  }
  return element.getAttribute(SOURCE_ATTR) ?? undefined;
}

function readAccessibleLabel(element: Element): string | undefined {
  const direct = element.getAttribute("aria-label")?.trim();
  if (direct) return direct;
  const labelledBy = element.getAttribute("aria-labelledby")?.trim();
  if (!labelledBy) return undefined;
  const doc = element.ownerDocument;
  const parts = labelledBy
    .split(/\s+/)
    .map((id) => doc.getElementById(id)?.textContent?.replace(/\s+/g, " ").trim())
    .filter((text): text is string => Boolean(text));
  return parts.length > 0 ? parts.join(" ") : undefined;
}

export function readPingDomSnapshot(element: Element): PingDomSnapshot {
  const snapshot: PingDomSnapshot = {};
  const label = readAccessibleLabel(element);
  if (label) snapshot.label = label;

  const role = element.getAttribute("role")?.trim();
  if (role) snapshot.role = role;

  const testid = element.getAttribute("data-testid")?.trim();
  if (testid) snapshot.testid = testid;

  const state: Record<string, boolean | string> = {};
  if (
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true"
  ) {
    state["disabled"] = true;
  }
  const expanded = element.getAttribute("aria-expanded");
  if (expanded === "true") state["expanded"] = true;
  const pressed = element.getAttribute("aria-pressed");
  if (pressed === "true" || pressed === "mixed") {
    state["pressed"] = pressed === "true" ? true : pressed;
  }
  const selected = element.getAttribute("aria-selected");
  if (selected === "true") state["selected"] = true;
  const checked = element.getAttribute("aria-checked");
  if (checked === "true" || checked === "mixed") {
    state["checked"] = checked === "true" ? true : checked;
  }
  if (element.hasAttribute("open")) state["open"] = true;
  if (Object.keys(state).length > 0) snapshot.state = state;

  const attributes: Record<string, string> = {};
  for (const attr of element.attributes) {
    if (!attr.name.startsWith("data-")) continue;
    const key = kebabToCamel(attr.name.slice(5));
    if (!key || IGNORED_DATA_ATTRS.has(key) || /^svelte[A-Z0-9]/.test(key)) continue;
    const value = attr.value.trim();
    if (value) attributes[key] = value;
  }
  if (Object.keys(attributes).length > 0) snapshot.attributes = attributes;

  return snapshot;
}

function readDomPingContext(element: Element): PingTargetContext {
  const target = element.getAttribute("data-ping")?.trim() || undefined;
  const group = normalizePingTokens(element.getAttribute("data-ping-group"));
  const fallback = normalizePingTokens(element.getAttribute("data-ping-fallback"));
  return target ? { target, group, fallback } : { group, fallback };
}

function contextFromSpec(spec: PingTargetSpec): PingTargetContext {
  const target = spec.target?.trim() || undefined;
  const group = normalizePingTokens(spec.group);
  const fallback = normalizePingTokens(spec.fallback);
  return target ? { target, group, fallback } : { group, fallback };
}

function hasAnyPingTarget(ctx: PingTargetContext, includeFallbacks = true): boolean {
  return Boolean(ctx.target || ctx.group.length > 0 || (includeFallbacks && ctx.fallback.length > 0));
}

function primaryParsedOf(ctx: PingTargetContext): ParsedPingTarget | null {
  const token = ctx.target ?? ctx.group[0] ?? ctx.fallback[0];
  return parsePingTarget(token);
}

function isSkippedDomElement(element: Element): boolean {
  if (element.hasAttribute(NO_FEEDBACK_ATTR)) return true;
  if (element.getAttribute("aria-hidden") === "true") return true;
  if (element.closest(FEEDBACK_HOST_SELECTOR)) return true;
  return false;
}

function hasExplicitFeedback(element: Element): boolean {
  return (explicitFeedbackCounts.get(element) ?? 0) > 0;
}

function resolveFeedbackName(
  element: Element,
  ctx: PingTargetContext,
  explicitName: string | null | undefined,
  fallbackName: string | undefined,
  bridge: ActiveBridge | null,
): string {
  const trimmed = explicitName?.trim();
  if (trimmed) return trimmed;
  const parsed = primaryParsedOf(ctx);
  if (parsed && bridge?.options.nameOf) {
    const custom = bridge.options.nameOf(parsed, element, ctx)?.trim();
    if (custom) return custom;
  }
  const derived = formatPingFeedbackName({
    target: ctx.target,
    group: ctx.group,
    fallback: ctx.fallback,
  });
  if (derived !== "Ping Target") return derived;
  return fallbackName?.trim() || derived;
}

function buildLazyData(
  element: Element,
  ctx: PingTargetContext,
  elementDataFn: (() => unknown) | undefined,
  bridge: ActiveBridge | null,
): Record<string, unknown> {
  const parsed = primaryParsedOf(ctx);
  const resolverData = parsed && bridge?.options.dataOf ? bridge.options.dataOf(parsed, element, ctx) : undefined;
  const elementData = elementDataFn ? elementDataFn() : undefined;

  let mergedData: unknown;
  if (resolverData !== undefined && elementData !== undefined) {
    if (isPlainObject(resolverData) && isPlainObject(elementData)) {
      mergedData = { ...resolverData, ...elementData };
    } else {
      mergedData = elementData;
    }
  } else {
    mergedData = elementData !== undefined ? elementData : resolverData;
  }

  return buildPingFeedbackData({
    target: ctx.target,
    group: ctx.group,
    fallback: ctx.fallback,
    data: mergedData,
    dom: mergedData === undefined ? readPingDomSnapshot(element) : undefined,
  });
}

function attachToFeedbackEngine(
  tagger: FeedbackTagger,
  element: Element,
  name: string,
  source: string | undefined,
  data: () => unknown,
): () => void {
  const factory = source && typeof tagger.at === "function" ? tagger.at(source, name) : tagger;
  const cleanup = factory(name, data)(element);
  return typeof cleanup === "function" ? cleanup : () => {};
}

function detachEntryTag(entry: RegisteredEntry): void {
  if (entry.cleanupTag) {
    entry.cleanupTag();
    entry.cleanupTag = null;
  }
}

function syncRegisteredElement(element: Element, entry: RegisteredEntry, bridge: ActiveBridge | null): void {
  detachEntryTag(entry);
  if (!bridge) return;
  if (entry.mode === "spec") {
    if (entry.spec.feedback === false || isSkippedDomElement(element)) return;
    const ctx = contextFromSpec(entry.spec);
    if (!hasAnyPingTarget(ctx, true)) return;
    const name = resolveFeedbackName(element, ctx, entry.spec.name, entry.fallbackName, bridge);
    const source = entry.spec.source ?? readElementSource(element) ?? entry.defaultSource;
    entry.cleanupTag = attachToFeedbackEngine(bridge.tagger, element, name, source, () =>
      buildLazyData(element, ctx, entry.spec.data, bridge),
    );
    return;
  }

  if (hasExplicitFeedback(element) || isSkippedDomElement(element)) return;
  const ctx = readDomPingContext(element);
  if (!hasAnyPingTarget(ctx, bridge.options.includeFallbacks ?? true)) return;
  const name = resolveFeedbackName(element, ctx, undefined, entry.fallbackName, bridge);
  const source = entry.source ?? readElementSource(element);
  entry.cleanupTag = attachToFeedbackEngine(bridge.tagger, element, name, source, () =>
    buildLazyData(element, readDomPingContext(element), undefined, bridge),
  );
}

function detachDomTag(bridge: ActiveBridge, element: Element): void {
  const cleanup = bridge.domTags.get(element);
  if (cleanup) {
    bridge.domTags.delete(element);
    cleanup();
  }
}

function syncObservedDomElement(bridge: ActiveBridge, element: Element): void {
  if (registered.has(element)) {
    detachDomTag(bridge, element);
    const entry = registered.get(element)!;
    if (entry.mode === "dom") syncRegisteredElement(element, entry, bridge);
    return;
  }
  if (bridge.options.observeDom === false) {
    detachDomTag(bridge, element);
    return;
  }
  if (!element.isConnected || hasExplicitFeedback(element) || isSkippedDomElement(element)) {
    detachDomTag(bridge, element);
    return;
  }
  const includeFallbacks = bridge.options.includeFallbacks ?? true;
  const ctx = readDomPingContext(element);
  if (!hasAnyPingTarget(ctx, includeFallbacks)) {
    detachDomTag(bridge, element);
    return;
  }
  detachDomTag(bridge, element);
  const name = resolveFeedbackName(element, ctx, undefined, undefined, bridge);
  const source = readElementSource(element);
  const cleanup = attachToFeedbackEngine(bridge.tagger, element, name, source, () =>
    buildLazyData(element, readDomPingContext(element), undefined, bridge),
  );
  bridge.domTags.set(element, cleanup);
}

function scanSubtree(bridge: ActiveBridge, root: ParentNode): void {
  const selector =
    bridge.options.includeFallbacks === false ? PING_SELECTOR_PRIMARY : PING_SELECTOR_ALL;
  if (root instanceof Element && root.matches(selector)) {
    syncObservedDomElement(bridge, root);
  }
  for (const node of root.querySelectorAll(selector)) {
    syncObservedDomElement(bridge, node);
  }
}

function detachSubtree(bridge: ActiveBridge, root: Node): void {
  if (!(root instanceof Element)) return;
  detachDomTag(bridge, root);
  for (const [el] of bridge.domTags) {
    if (!el.isConnected || root.contains(el)) {
      detachDomTag(bridge, el);
    }
  }
}

function applyManagedAttribute(
  element: Element,
  attr: string,
  nextValue: string | undefined,
): () => void {
  const hadPrev = element.hasAttribute(attr);
  const prevValue = hadPrev ? element.getAttribute(attr) : null;
  if (nextValue) {
    element.setAttribute(attr, nextValue);
  } else {
    element.removeAttribute(attr);
  }
  return () => {
    if (hadPrev && prevValue !== null) {
      element.setAttribute(attr, prevValue);
    } else {
      element.removeAttribute(attr);
    }
  };
}

/**
 * Marks an element as already carrying an explicit `@stefan.inc/feedback-engine` tag so automatic
 * DOM ping observation never overwrites it.
 */
export function markExplicitFeedback(element: Element): () => void {
  const count = (explicitFeedbackCounts.get(element) ?? 0) + 1;
  explicitFeedbackCounts.set(element, count);
  if (activeBridge) {
    detachDomTag(activeBridge, element);
    const entry = registered.get(element);
    if (entry?.mode === "dom") detachEntryTag(entry);
  }
  return () => {
    const remaining = (explicitFeedbackCounts.get(element) ?? 1) - 1;
    if (remaining <= 0) {
      explicitFeedbackCounts.delete(element);
      if (activeBridge && element.isConnected) {
        syncObservedDomElement(activeBridge, element);
      }
    } else {
      explicitFeedbackCounts.set(element, remaining);
    }
  };
}

/**
 * Applies `data-ping`, `data-ping-group`, and `data-ping-fallback` to `element` and registers its
 * rich metadata so Feedback Engine captures it automatically whenever connected.
 */
export function registerPingTarget(
  element: Element,
  spec: PingTargetSpec,
  options?: { fallbackName?: string | undefined; defaultSource?: string | undefined },
): () => void {
  const ctx = contextFromSpec(spec);
  const restoreTarget =
    spec.target !== undefined
      ? applyManagedAttribute(element, "data-ping", ctx.target)
      : undefined;
  const restoreGroup =
    spec.group !== undefined
      ? applyManagedAttribute(
          element,
          "data-ping-group",
          ctx.group.length > 0 ? ctx.group.join(" ") : undefined,
        )
      : undefined;
  const restoreFallback =
    spec.fallback !== undefined
      ? applyManagedAttribute(
          element,
          "data-ping-fallback",
          ctx.fallback.length > 0 ? ctx.fallback.join(" ") : undefined,
        )
      : undefined;

  const previous = registered.get(element);
  if (previous) detachEntryTag(previous);
  if (activeBridge) detachDomTag(activeBridge, element);

  const entry: RegisteredEntry = {
    mode: "spec",
    spec,
    fallbackName: options?.fallbackName,
    defaultSource: options?.defaultSource,
    cleanupTag: null,
  };
  registered.set(element, entry);
  syncRegisteredElement(element, entry, activeBridge);

  return () => {
    if (registered.get(element) === entry) {
      detachEntryTag(entry);
      registered.delete(element);
    }
    restoreFallback?.();
    restoreGroup?.();
    restoreTarget?.();
  };
}

/**
 * Registers an element that already carries `data-ping*` attributes (e.g. via `pingAttrs()` or
 * raw markup) with compile-time `file:line` source information for automatic Feedback Engine mapping.
 */
export function attachDomPingFeedback(
  element: Element,
  options?: { source?: string | undefined; fallbackName?: string | undefined },
): () => void {
  const previous = registered.get(element);
  if (previous) detachEntryTag(previous);
  if (activeBridge) detachDomTag(activeBridge, element);

  const entry: RegisteredEntry = {
    mode: "dom",
    source: options?.source,
    fallbackName: options?.fallbackName,
    cleanupTag: null,
  };
  registered.set(element, entry);
  syncRegisteredElement(element, entry, activeBridge);

  return () => {
    if (registered.get(element) === entry) {
      detachEntryTag(entry);
      registered.delete(element);
    }
  };
}

/**
 * Connects `@stefan.inc/feedback-engine`'s `feedback` tagger so every pingable element — whether
 * mounted via `pingable()`, built-in tabletop components, the Vite preprocessor, or raw `data-ping`
 * attributes — maps richly and automatically into Feedback captures.
 */
export function connectPingFeedback(
  tagger: FeedbackTagger,
  options: ConnectPingFeedbackOptions = {},
): () => void {
  disconnectPingFeedback();

  const bridge: ActiveBridge = {
    tagger,
    options,
    domTags: new Map(),
    observer: null,
  };
  activeBridge = bridge;

  for (const [element, entry] of registered) {
    syncRegisteredElement(element, entry, bridge);
  }

  const root = options.root ?? (typeof document !== "undefined" ? document.body : null);
  if (root && typeof MutationObserver !== "undefined") {
    if (options.observeDom !== false) {
      scanSubtree(bridge, root);
    }
    const observer = new MutationObserver((mutations) => {
      if (activeBridge !== bridge) return;
      for (const mutation of mutations) {
        if (mutation.type === "attributes" && mutation.target instanceof Element) {
          syncObservedDomElement(bridge, mutation.target);
        } else if (mutation.type === "childList") {
          for (const removed of mutation.removedNodes) {
            detachSubtree(bridge, removed);
          }
          if (options.observeDom !== false) {
            for (const added of mutation.addedNodes) {
              if (added instanceof Element) scanSubtree(bridge, added);
            }
          }
        }
      }
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-ping", "data-ping-group", "data-ping-fallback", NO_FEEDBACK_ATTR],
    });
    bridge.observer = observer;
  }

  return () => {
    if (activeBridge === bridge) disconnectPingFeedback();
  };
}

export function disconnectPingFeedback(): void {
  const bridge = activeBridge;
  if (!bridge) return;
  activeBridge = null;
  bridge.observer?.disconnect();
  bridge.observer = null;
  for (const cleanup of bridge.domTags.values()) {
    cleanup();
  }
  bridge.domTags.clear();
  for (const entry of registered.values()) {
    detachEntryTag(entry);
  }
}

export function isPingFeedbackConnected(): boolean {
  return activeBridge !== null;
}

export function readElementPingContext(element: Element): PingTargetContext {
  return readDomPingContext(element);
}

/** Resolves the Feedback Engine `{ name, source, data }` description for any pingable element. */
export function describePingElement(element: Element): PingElementFeedbackDescription | null {
  const entry = registered.get(element);
  if (entry?.mode === "spec") {
    if (entry.spec.feedback === false || isSkippedDomElement(element)) return null;
    const ctx = contextFromSpec(entry.spec);
    if (!hasAnyPingTarget(ctx, true)) return null;
    const name = resolveFeedbackName(element, ctx, entry.spec.name, entry.fallbackName, activeBridge);
    const source = entry.spec.source ?? readElementSource(element) ?? entry.defaultSource;
    const data = buildLazyData(element, ctx, entry.spec.data, activeBridge);
    return source ? { name, source, data } : { name, data };
  }

  if (isSkippedDomElement(element)) return null;
  const ctx = readDomPingContext(element);
  if (!hasAnyPingTarget(ctx, true)) return null;
  const name = resolveFeedbackName(element, ctx, undefined, entry?.fallbackName, activeBridge);
  const source = entry?.source ?? readElementSource(element);
  const data = buildLazyData(element, ctx, undefined, activeBridge);
  return source ? { name, source, data } : { name, data };
}
