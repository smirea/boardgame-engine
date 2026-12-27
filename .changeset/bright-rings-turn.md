---
'@stefan.inc/boardgame-engine': minor
---

Replace `Beacon` with the highlight system from Pandemic Legacy: Season 0. It follows any outline (box, circle, closed path or a group of elements), has named presets, and takes a game's own situations as `preset`. The old props change: `round` becomes `shape` (default `circle`), `gap`, `width` and `glow` are numbers in pixels, and `color`, `glint` and the `--bge-beacon-*` tokens replace `hotColor`, `edgeColor`, `fillColor` and `haloRgb`.
