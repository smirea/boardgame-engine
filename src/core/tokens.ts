export type CssVarName = `--${string}`;

export type TokenValue = string | number;
export type TokenTree = { readonly [key: string]: TokenValue | TokenTree };

type CamelToKebab<S extends string> = S extends `${infer Head}${infer Tail}`
  ? Tail extends Uncapitalize<Tail>
    ? `${Lowercase<Head>}${CamelToKebab<Tail>}`
    : `${Lowercase<Head>}-${CamelToKebab<Tail>}`
  : S;

export type TokenNames<T extends TokenTree, Prefix extends string = ""> = {
  readonly [K in keyof T & string]: T[K] extends TokenTree
    ? TokenNames<T[K], Prefix extends "" ? CamelToKebab<K> : `${Prefix}-${CamelToKebab<K>}`>
    : `--${Prefix extends "" ? CamelToKebab<K> : `${Prefix}-${CamelToKebab<K>}`}`;
};

export type TokenVars<T extends TokenTree, Prefix extends string = ""> = {
  readonly [K in keyof T & string]: T[K] extends TokenTree
    ? TokenVars<T[K], Prefix extends "" ? CamelToKebab<K> : `${Prefix}-${CamelToKebab<K>}`>
    : `var(--${Prefix extends "" ? CamelToKebab<K> : `${Prefix}-${CamelToKebab<K>}`})`;
};

export function cssVar<T extends CssVarName>(token: T): `var(${T})` {
  return `var(${token})`;
}

function toKebab(input: string): string {
  return input
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-")
    .toLowerCase();
}

export type TokenEntry = {
  readonly path: string;
  readonly name: CssVarName;
  readonly value: string;
};

export type DefinedTokens<T extends TokenTree> = {
  readonly name: TokenNames<T>;
  readonly var: TokenVars<T>;
  readonly value: T;
  readonly entries: readonly TokenEntry[];
  toCss: (options?: {
    selector?: string;
    colorScheme?: "dark" | "light";
    tailwindTheme?: Readonly<Record<string, CssVarName>>;
  }) => string;
  verifyCss: (cssText: string) => string[];
};

function buildTree(
  node: TokenTree,
  prefix: string,
  entries: TokenEntry[],
): { names: Record<string, unknown>; vars: Record<string, unknown> } {
  const names: Record<string, unknown> = {};
  const vars: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(node)) {
    const seg = toKebab(key);
    const full = prefix ? `${prefix}-${seg}` : seg;
    if (typeof val === "object" && val !== null) {
      const child = buildTree(val, full, entries);
      names[key] = child.names;
      vars[key] = child.vars;
    } else {
      const cssName = `--${full}` as CssVarName;
      names[key] = cssName;
      vars[key] = cssVar(cssName);
      entries.push({ path: full, name: cssName, value: String(val) });
    }
  }
  return { names, vars };
}

// Single source of truth for design tokens shared between TypeScript and CSS.
export function defineTokens<const T extends TokenTree>(
  tree: T,
  options?: { prefix?: string },
): DefinedTokens<T> {
  const entries: TokenEntry[] = [];
  const rootPrefix = options?.prefix ? toKebab(options.prefix) : "";
  const { names, vars } = buildTree(tree, rootPrefix, entries);

  const toCss: DefinedTokens<T>["toCss"] = (cssOptions) => {
    const selector = cssOptions?.selector ?? "html[data-theme]";
    const lines: string[] = [`${selector} {`];
    if (cssOptions?.colorScheme) {
      lines.push(`  color-scheme: ${cssOptions.colorScheme};`, "");
    }
    for (const entry of entries) {
      lines.push(`  ${entry.name}: ${entry.value};`);
    }
    lines.push("}");

    if (cssOptions?.tailwindTheme && Object.keys(cssOptions.tailwindTheme).length > 0) {
      lines.push("", "@theme inline {");
      for (const [twKey, target] of Object.entries(cssOptions.tailwindTheme)) {
        const key = twKey.startsWith("--") ? twKey : `--${twKey}`;
        lines.push(`  ${key}: var(${target});`);
      }
      lines.push("}");
    }
    return lines.join("\n") + "\n";
  };

  return {
    name: names as TokenNames<T>,
    var: vars as TokenVars<T>,
    value: tree,
    entries,
    toCss,
    verifyCss: (cssText) => verifyCssHasTokens(entries.map((entry) => entry.name), cssText),
  };
}

export type CssTokenMap = { readonly [key: string]: CssVarName | CssTokenMap };

export type CssTokenBridgeVars<T extends CssTokenMap> = {
  readonly [K in keyof T]: T[K] extends CssVarName
    ? `var(${T[K]})`
    : T[K] extends CssTokenMap
      ? CssTokenBridgeVars<T[K]>
      : never;
};

// Bridge for CSS-first themes (`theme.css` owns values): gives typed `var(...)` references and drift verification.
export function createCssTokenBridge<const T extends CssTokenMap>(schema: T): {
  readonly name: T;
  readonly var: CssTokenBridgeVars<T>;
  readonly allNames: readonly CssVarName[];
  verifyCss: (cssText: string) => string[];
} {
  const allNames: CssVarName[] = [];

  function wrap(node: CssTokenMap): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(node)) {
      if (typeof val === "string") {
        allNames.push(val);
        out[key] = cssVar(val);
      } else {
        out[key] = wrap(val);
      }
    }
    return out;
  }

  return {
    name: schema,
    var: wrap(schema) as CssTokenBridgeVars<T>,
    allNames,
    verifyCss: (cssText) => verifyCssHasTokens(allNames, cssText),
  };
}

// Returns every expected `--token` missing from `cssText` (declaration syntax `--token: ...`).
export function verifyCssHasTokens(
  tokens: readonly CssVarName[],
  cssText: string,
): CssVarName[] {
  const missing: CssVarName[] = [];
  for (const token of tokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?:^|[\\s;{])${escaped}\\s*:`);
    if (!pattern.test(cssText)) missing.push(token);
  }
  return missing;
}

// Proven tabletop stacking scale, bottom to top.
export const DEFAULT_Z_LAYERS = {
  hud: 30,
  dock: 35,
  ring: 38,
  pick: 40,
  draw: 42,
  show: 45,
  hover: 52,
  bar: 55,
  cover: 60,
  menu: 72,
  host: 90,
  flight: 95,
  tooltip: 100,
  ping: 105,
} as const;

export function relativeLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, "");
  const expanded =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean.slice(0, 6);
  const value = Number.parseInt(expanded, 16);
  if (!Number.isFinite(value)) return 0;
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

// Picks readable dark or light ink against any filled hex color.
export function inkOn(
  hex: string,
  options?: { dark?: string; light?: string; threshold?: number },
): string {
  const dark = options?.dark ?? "#2a2017";
  const light = options?.light ?? "#f6efe0";
  const threshold = options?.threshold ?? 0.3;
  return relativeLuminance(hex) > threshold ? dark : light;
}
