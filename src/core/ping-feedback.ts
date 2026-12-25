export type ParsedPingTarget = {
  /** Full semantic target token, e.g. `"card:cairo-01"` or `"incidents"`. */
  raw: string;
  /** Leading segment before the first `:`, e.g. `"card"`, `"deck"`, `"hud"`, `"incidents"`. */
  kind: string;
  /** Everything after the first `:`, when present. */
  id?: string;
  /** All colon-delimited segments. */
  segments: readonly string[];
};

export type PingDomSnapshot = {
  label?: string;
  role?: string;
  testid?: string;
  state?: Record<string, boolean | string>;
  attributes?: Record<string, string>;
};

export type PingFeedbackNameInput = {
  name?: string | null | undefined;
  target?: string | null | undefined;
  group?: readonly string[] | undefined;
  fallback?: readonly string[] | undefined;
};

export type PingFeedbackDataInput = {
  target?: string | null | undefined;
  group?: readonly string[] | undefined;
  fallback?: readonly string[] | undefined;
  /** Explicit domain data from caller or resolver. */
  data?: unknown;
  /** Optional DOM-derived context used when no explicit domain data was provided. */
  dom?: PingDomSnapshot | undefined;
};

const AREA_PREFIXES = new Set(["hud", "ui", "panel", "bar", "desk"]);

function titleCase(raw: string): string {
  const words = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  return words
    .map((word) => {
      if (word.length > 1 && word === word.toUpperCase()) return word;
      return word[0]!.toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function unwrapFeedbackValue(value: unknown): unknown {
  if (
    value !== null &&
    typeof value === "object" &&
    "toFeedback" in value &&
    typeof (value as { toFeedback?: unknown }).toFeedback === "function"
  ) {
    return (value as { toFeedback: () => unknown }).toFeedback();
  }
  return value;
}

export function normalizePingTokens(
  value: string | readonly string[] | null | undefined,
): string[] {
  if (!value) return [];
  const raw = typeof value === "string" ? value.split(/\s+/) : value;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    for (const part of entry.split(/\s+/)) {
      const token = part.trim();
      if (token && !seen.has(token)) {
        seen.add(token);
        out.push(token);
      }
    }
  }
  return out;
}

export function parsePingTarget(token: string | null | undefined): ParsedPingTarget | null {
  const raw = token?.trim() ?? "";
  if (!raw) return null;
  const colon = raw.indexOf(":");
  if (colon === -1) {
    return { raw, kind: raw, segments: [raw] };
  }
  const kind = raw.slice(0, colon).trim();
  const id = raw.slice(colon + 1).trim();
  const segments = raw
    .split(":")
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (!kind) {
    const first = segments[0];
    if (!first) return null;
    return { raw, kind: first, segments };
  }
  return id ? { raw, kind, id, segments } : { raw, kind, segments };
}

function nameFromParsed(parsed: ParsedPingTarget): string {
  const kindLower = parsed.kind.toLowerCase();
  if (AREA_PREFIXES.has(kindLower) && parsed.id) {
    const sub = parsed.segments[1] ?? parsed.id;
    const named = titleCase(sub);
    if (named) return named;
  }
  return titleCase(parsed.kind) || "Ping Target";
}

export function formatPingFeedbackName(input: PingFeedbackNameInput): string {
  const explicit = input.name?.trim();
  if (explicit) return explicit;

  const primary = parsePingTarget(input.target);
  if (primary) return nameFromParsed(primary);

  const group = normalizePingTokens(input.group)
    .map((token) => parsePingTarget(token))
    .filter((entry): entry is ParsedPingTarget => entry !== null);
  if (group.length === 1) return nameFromParsed(group[0]!);
  if (group.length > 1) {
    const firstKind = group[0]!.kind.toLowerCase();
    const allSameKind = group.every((entry) => entry.kind.toLowerCase() === firstKind);
    if (allSameKind) {
      const base = nameFromParsed(group[0]!);
      return base.endsWith(" Group") ? base : `${base} Group`;
    }
    return "Ping Group";
  }

  const fallback = normalizePingTokens(input.fallback)
    .map((token) => parsePingTarget(token))
    .filter((entry): entry is ParsedPingTarget => entry !== null);
  if (fallback.length >= 1) return nameFromParsed(fallback[0]!);

  return "Ping Target";
}

// Formats ping identity + optional caller/DOM data as a plain object for `@stefan.inc/feedback-engine`'s `describe()`.
export function buildPingFeedbackData(input: PingFeedbackDataInput): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const target = input.target?.trim() || undefined;
  const group = normalizePingTokens(input.group);
  const fallback = normalizePingTokens(input.fallback);

  if (target) out["ping"] = target;
  if (group.length === 1) out["pingGroup"] = group[0];
  else if (group.length > 1) out["pingGroup"] = group;
  if (fallback.length === 1) out["pingFallback"] = fallback[0];
  else if (fallback.length > 1) out["pingFallback"] = fallback;

  const parsed = parsePingTarget(target);
  const autoId =
    parsed?.id && !AREA_PREFIXES.has(parsed.kind.toLowerCase()) ? parsed.id : undefined;

  if (input.data !== undefined) {
    const unwrapped = unwrapFeedbackValue(input.data);
    if (isPlainObject(unwrapped)) {
      if (autoId !== undefined && unwrapped["id"] === undefined) {
        out["id"] = autoId;
      }
      for (const [key, value] of Object.entries(unwrapped)) {
        if (value === undefined) continue;
        if (key === "ping" && out["ping"] !== undefined) continue;
        out[key] = value;
      }
    } else {
      if (autoId !== undefined) out["id"] = autoId;
      out["value"] = input.data;
    }
    return out;
  }

  if (autoId !== undefined) out["id"] = autoId;

  const dom = input.dom;
  if (dom) {
    if (dom.label) out["label"] = dom.label;
    if (dom.role) out["role"] = dom.role;
    if (dom.testid) out["testid"] = dom.testid;
    if (dom.state) {
      for (const [key, value] of Object.entries(dom.state)) {
        if (value !== undefined && !(key in out)) out[key] = value;
      }
    }
    if (dom.attributes) {
      for (const [key, value] of Object.entries(dom.attributes)) {
        if (value !== "" && !(key in out)) out[key] = value;
      }
    }
  }

  return out;
}
