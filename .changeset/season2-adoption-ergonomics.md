---
"@stefan.inc/boardgame-engine": minor
---

Improve ergonomics and flexibility across core, browser, and Svelte primitives:

- Add optional `keyPath` to `ReplayLibraryConfig` so existing IndexedDB replay stores with custom summary key paths adopt `createReplayLibrary` without migrations.
- Add optional `waiting` flag to `GonePlayerTracker.reconcile()` to track disconnected time during active play while only evicting during table-wide waits.
- Expose `clearHeld()` on `createAnnouncements()`.
- Widen `framesOf`, `tablePlayers`, `freeSeat`, `isPlayerSeated`, `seatsOfPlayer`, and `tableVoters` inputs to structural picks so custom recording/table shapes work directly.
- Add `kind="elevated"` and `asideMode="dock-right"` to `Scrim`, `markerShapes` and `--bge-transport-height` to `ReplayTransport`, `--bge-caption-max-width` / `--bge-caption-bottom` to `ReplayCaption`, `element` prop to `TopTip`, `--card-size` alias and `.focus-only` support to `HandFan`, and HTML attribute forwarding (`...rest`) across Svelte HUD/replay components.
