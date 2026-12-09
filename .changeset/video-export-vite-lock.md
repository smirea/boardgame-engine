---
'@stefan.inc/boardgame-engine': patch
---

Fail fast with dev server logs in `exportTrailerVideo` when the temporary UI server exits early, and automatically retry with `--bypass-lock` when Vite 8.4+ detects another running dev server for the project.
