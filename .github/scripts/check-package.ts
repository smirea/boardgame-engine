import { $ } from "bun";

function collectExportTargets(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(collectExportTargets);
  }
  return [];
}

const [{ files }] = Object.values(await $`npm pack --dry-run --json`.quiet().json()) as [
  { files: { path: string }[] },
];
const paths = files.map((file) => file.path);
const { exports } = await Bun.file("package.json").json();
const entries = [...new Set(collectExportTargets(exports))]
  .map((entry) => entry.replace(/^\.\//, ""))
  .filter((entry) => entry !== "package.json" && !paths.includes(entry));
const unexpected = paths.filter(
  (path) =>
    !["LICENSE", "README.md", "CHANGELOG.md", "package.json"].includes(path) &&
    !/^src\/.+\.(ts|js|svelte)$/.test(path),
);
const tests = paths.filter((path) => path.endsWith(".test.ts"));
// vite-plugin-svelte:optimize-module feeds *.svelte.[jt]s directly to svelte.compileModule without stripping TS.
const svelteTs = paths.filter((path) => path.endsWith(".svelte.ts"));

if (unexpected.length || tests.length || entries.length || svelteTs.length) {
  if (entries.length) console.error(`The package lacks its entry points: ${entries.join(", ")}`);
  if (svelteTs.length) {
    console.error(
      `Ship *.svelte.js + *.svelte.d.ts instead of *.svelte.ts so Vite dev prebundling succeeds: ${svelteTs.join(", ")}`,
    );
  }
  console.error(
    "The package must hold only the source without tests, the manifest, the README, the changelog and the license. It holds:",
  );
  for (const path of paths.toSorted()) console.error(`  ${path}`);
  process.exit(1);
}
console.log(
  `The package holds ${paths.length} files: the source, the manifest, the docs and the license.`,
);
