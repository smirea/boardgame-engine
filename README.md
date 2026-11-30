# `@stefan.inc/boardgame-engine`

Shared primitives for deterministic browser board games: rules engine state management, tabletop quality-of-life overlays, automatic ping-to-Feedback Engine mapping, shared TS/CSS design tokens, asset preloading, replay, and debugging.

Ships TypeScript and Svelte 5 source directly with zero build step and cleanly separated subpath exports so pure game engines never pull in DOM, Svelte, or Three.js dependencies.

## Entry Points

### `@stefan.inc/boardgame-engine` (Core — DOM-free, framework-free)

- **Effect Stack engine (`createStackEngine`, `resolveStack`, `withFrameScope`, `emitFrames`, `pushSequence`, `pushUndo`, `popUndo`):** Immer-backed deterministic execution stack with `check()`, synchronous `step()`, observable `createSession()`, preemption (`interrupt`), `pruneWait`, and derived `events`, `cues`, and `trace`.
- **Deterministic PRNG (`createRng`, `hashSeed`, `nextFloat`, `nextInt`, `nextBool`, `shuffle`, `pickOne`, `weightedPick`):** Mulberry32 mutating `{ state: number }` in place inside Immer drafts and JSON saves.
- **Structured monotonic logs (`appendLog`, `entriesSince`, `LogWatch`):** O(new) tail reading and safe rewind/seek detection for UI shows.
- **JSON diff, patch, freeze & reconcile (`diff`, `applyPatches`, `frozen`, `reconcile`, `reconciler`):** Structural-sharing patches with front-shift detection plus view-reference reconciliation for reactive UIs.
- **Versioned saves (`createSaveCodec`, `SaveError`, `exactKeys`, `assertInt`, ...):** Strict shape validation, migration hooks, and invariant checks.
- **Recordings & replay pacing (`startRecording`, `recordStep`, `framesOf`, `replayRecording`, `attachNotesToFrames`, `bubblesAt`, `dwellAt`, `REPLAY_SPEEDS`, `DEFAULT_REPLAY_KEYS`):** Stores both state patches (rule-change-proof playback) and commands (deterministic rule replay).
- **Decks & Bags (`Deck`, `StandardDeck`, `StratifiedDeck`, `PiledDeck`, `Bag`, `stratifiedDrawOdds`, `piledSpecialOdds`):** Plain-JSON-backed classes with `shuffleCount` tracking (drives UI shuffle animations in sync), `toFeedback()` summaries, and exact spoiler-free probabilities.
- **Player turns & table consensus (`createTurnState`, `advanceTurn`, `placeSeats`, `createTableState`, `joinTable`, `addSeat`, `takeSeat`, `leaveTable`, `startVote`, `castVote`, `tableVoters`, `waitingOn`, `resolvePlayerColor`, `resolvePlayerName`):** Full turn order (skips, extra turns, passes, direction, final round) and unanimous/majority voting that never deadlocks when a player disconnects.
- **Map drawing, erasing & pings (`SketchStore`, `eraseStrokesAt`, `eraseStrokesAlong`, `simplifyStroke`, `encodeStrokes`, `decodeStrokes`, `parseSketchMsg`, `parseCursorPresence`):** Batched pen chunks, swept disc erasing, quantized delta stroke compression, validated wire protocol, and unified overlay view types (`DrawingLayer`, `MapPingView`, `UiPingView`, `RemoteCursorView`).
- **Board geometry & layout (`distanceToSegment`, `segmentsCross`, `crossesLineSegment`, `polylinesCross`, `polylinesRunAlongside`, `polylineRunsOver`, `polylineCrossingsCount`, `samplePolyline`, `layoutMapLabels`, `layoutMapNotes`):** Simulation-of-Simplicity crossings, arc-length polyline sampling, non-overlapping map label/note placement.
- **Document search (`searchWords`, `matchesAllWords`, `highlightMatches`, `searchChapters`):** Multi-word AND search and highlighted runs for rulebooks, glossaries, and intel dossiers.
- **Shared TS/CSS design tokens (`defineTokens`, `createCssTokenBridge`, `cssVar`, `verifyCssHasTokens`, `DEFAULT_Z_LAYERS`, `inkOn`):** Single-source-of-truth token generation or CSS-first drift verification.
- **Debugging (`createDebugController`, `createMemoryDebugStorage`):** Named checkpoints, snapshot save/load, command checking, and recent transition traces.

### `@stefan.inc/boardgame-engine/browser` (DOM & Web APIs — framework-free)

- **CSS tokens (`readCssToken`, `readCssDurationMs`, `readCssNumber`, `applyTokensToStyleTag`)**
- **Asset loader & idle preloader (`createAssetLoader`, `imageAsset`, `jsonAsset`, `textAsset`, `bufferAsset`, `fontAsset`, `customAsset`):** Deduplicated loading, `img.decode()`, retry on error, concurrency cap, groups/priorities, and `scheduleIdle` preloading.
- **UI element pinging & Feedback mapping (`pingAttrs`, `targetsAt`, `resolvePingElement`, `scrollClip`, `topModal`, `DEFAULT_MODAL_SELECTOR`, `parsePingTarget`, `formatPingFeedbackName`, `buildPingFeedbackData`, `registerPingTarget`, `connectPingFeedback`, `describePingElement`):** Semantic `data-ping` / `data-ping-group` / `data-ping-fallback` hit-testing across arbitrary screen sizes and scrollable containers, with automatic rich mapping into `@stefan.inc/feedback-engine` component nodes.
- **Remote pointer tracking (`CursorTracker`):** Frame-coalesced presence with automatic idle-label fade.
- **Tabletop ergonomics (`createTabletopKeyHandler`, `bindTabletopKeys`, `isTyping`, `isModalOpen`, `Covers`, `ViewState`, `blockAutofill`, `bindWindowActivity`, `prefersReducedMotion`, `downloadJson`, `readJsonFile`, `flyTo`, `destination`, `computeFlipTransform`, `GonePlayerTracker`, `scheduleIdle`)**
- **IndexedDB replay library (`createReplayLibrary`)**
- **Networked tabletop session (`createTabletopSession`, `parseTabletopWireMsg`):** Structurally typed against `@stefan.inc/game-networking` (so offline games never need it installed); bridges game rules, `SketchStore`, `CursorTracker`, recordings, and `DebugController`.

### `@stefan.inc/boardgame-engine/svelte` (Svelte 5)

- **Reactive controllers & utilities:** `SvelteSketch`, `MapTools`, `HoverTip`, `CueSequencer`, `createSvelteAssetLoader`, `createAnnouncements`, `measurePanels`, `SvelteTabletopSession`, `ReplaySession`, `pingable` (sets `data-ping*` and registers rich Feedback Engine nodes in one attachment), `pingAttrs`, `connectPingFeedback`, `describePingElement`, `provideCovers`/`closeOnEscape`, `provideViewState`/`keepViewState`, `dealCard`, `DEFAULT_TABLETOP_HOTKEYS`.
- **Drop-in components (with `.svelte.d.ts` declarations):** `DeckPile` (with two-half riffle shuffle animation), `UiPings`, `SketchOverlay2D`, `Beacon`, `VoteButton`, `Scrim`, `HandFan`, `CardSpread`, `TopTip`, `Announcements`, `CloseButton`, `HotkeysModal`, `CrashScreen`, `TurnInterlude`, `ReplayTransport`, `ReplayBubble`, `ReplayCaption`. Pingable components (`DeckPile`, `HandFan`, `CardSpread`, `TopTip`, `VoteButton`) automatically emit rich Feedback Engine nodes whenever ping targets are provided.

### `@stefan.inc/boardgame-engine/feedback` & `/vite` (Optional `@stefan.inc/feedback-engine` integration)

- `./feedback`: `setupTabletopFeedback` (starts `@stefan.inc/feedback-engine` and automatically connects all pingable elements, with optional `ping.nameOf` / `ping.dataOf` game-state resolvers) and a drop-in `feedback` attachment that protects explicit Feedback tags from DOM observation.
- `./vite`: `boardgameFeedback()` Svelte preprocessor (add alongside `feedbackEngine()` in `vite.config.ts`) that writes build-time `file:line` locations into `{@attach pingable(...)}` and automatically attaches rich Feedback mapping to raw `data-ping*` / `{...pingAttrs(...)}` elements without overwriting explicit `{@attach feedback(...)}` tags.

### `@stefan.inc/boardgame-engine/three` & `/threlte` (Optional 3D board helpers)

- `./three`: `fitBoard`, `focusBoard`, `screenOf`
- `./threlte`: `restWhenStill`, `Drawings3D`, `MapPing3D`, `RemoteCursor3D`, `Pop3D`, `Ring3D`, `Pulse3D`

## Development

```bash
bun install
bun run lint:ci
bun run typecheck
bun run test
bun run package
```
