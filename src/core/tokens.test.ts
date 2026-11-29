import { describe, expect, test } from "bun:test";
import { createCssTokenBridge, defineTokens, inkOn, verifyCssHasTokens } from "./tokens.ts";

describe("shared TS/CSS design tokens", () => {
  test("defineTokens emits CSS custom properties matching every typed token name so verifyCss reports zero drift", () => {
    const tokens = defineTokens({
      surface: { desk: "#111518", manilaDeep: "#d6c8a8" },
      z: { hud: 30, ping: 105 },
    });

    expect(tokens.name.surface.manilaDeep).toBe("--surface-manila-deep");
    expect(tokens.var.surface.manilaDeep).toBe("var(--surface-manila-deep)");

    const css = tokens.toCss({
      selector: "html[data-theme]",
      colorScheme: "dark",
      tailwindTheme: { "color-desk": tokens.name.surface.desk },
    });

    expect(tokens.verifyCss(css)).toEqual([]);
    expect(css).toContain("--color-desk: var(--surface-desk);");
  });

  test("verifyCssHasTokens catches tokens referenced in TypeScript that are missing from CSS", () => {
    const bridge = createCssTokenBridge({
      surface: { desk: "--surface-desk", panel: "--surface-panel" },
    });
    const css = "html[data-theme] { --surface-desk: #111518; }";
    expect(bridge.verifyCss(css)).toEqual(["--surface-panel"]);
    expect(verifyCssHasTokens(["--surface-desk"], css)).toEqual([]);
  });

  test("inkOn selects dark ink on bright surfaces and light ink on dark surfaces", () => {
    expect(inkOn("#f2e8d0")).toBe("#2a2017");
    expect(inkOn("#181d22")).toBe("#f6efe0");
  });
});
