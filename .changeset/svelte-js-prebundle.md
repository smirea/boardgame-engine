---
"@stefan.inc/boardgame-engine": patch
---

Ship Svelte 5 rune modules as `*.svelte.js` + `*.svelte.d.ts` instead of `*.svelte.ts` so Vite dev dependency pre-bundling (`vite-plugin-svelte:optimize-module`) compiles them cleanly via `svelte.compileModule` without consumer `optimizeDeps.exclude` workarounds.
