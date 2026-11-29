import type { CssVarName } from "../core/tokens.ts";

export function readCssToken(token: CssVarName, element?: Element): string {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error(`readCssToken(${token}) requires a browser document`);
  }
  const target = element ?? document.documentElement;
  const value = getComputedStyle(target).getPropertyValue(token).trim();
  if (!value) {
    throw new Error(`Missing CSS token: ${token}`);
  }
  return value;
}

export function readCssDurationMs(token: CssVarName, element?: Element): number {
  const raw = readCssToken(token, element);
  const value = raw.endsWith("ms")
    ? Number.parseFloat(raw)
    : raw.endsWith("s")
      ? Number.parseFloat(raw) * 1000
      : Number.NaN;
  if (!Number.isFinite(value)) {
    throw new Error(`CSS token ${token} is not a valid duration: "${raw}"`);
  }
  return value;
}

export function readCssNumber(token: CssVarName, element?: Element): number {
  const raw = readCssToken(token, element);
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`CSS token ${token} is not a valid number: "${raw}"`);
  }
  return value;
}

export function applyTokensToStyleTag(cssText: string, id = "boardgame-engine-tokens"): () => void {
  if (typeof document === "undefined") {
    throw new Error("applyTokensToStyleTag requires a browser document");
  }
  let tag = document.getElementById(id) as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement("style");
    tag.id = id;
    document.head.append(tag);
  }
  tag.textContent = cssText;
  return () => {
    tag?.remove();
  };
}
