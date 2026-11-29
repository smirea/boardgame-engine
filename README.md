# `@stefan.inc/boardgame-engine`

Shared primitives for deterministic browser board games: rules engine state management, tabletop quality-of-life overlays, shared TS/CSS design tokens, asset preloading, audio, replay, and debugging.

Ships TypeScript and Svelte 5 source directly with zero build step and cleanly separated subpath exports so pure game engines never pull in DOM, Svelte, or Three.js dependencies.

## Entry Points

### `@stefan.inc/boardgame-engine` (Core — DOM-free, framework-free)

- **Effect Stack engine (`createStackEngine`, `resolveStack`, `withFrameScope`, `emitFrames`, `pushSequence`, `pushUndo`, `popUndo`):** Immer-backed deterministic execution stack with `check()`, synchronous `step()`, observable `createSession()`, preemption (`interrupt`), `pruneWait`, and derived `events`, `cues`, and `trace`.
- **Deterministic PRNG (`createRng`, `hashSeed`, `nextFloat`, `nextInt`, `nextBool`, `shuffle`, `pickOne`, `weightedPick`):** Mulberry32 mutating `{ state: number }` in place inside Immer drafts and JSON saves.
- **Structured monotonic logs (`appendLog`, `entriesSince`, `LogWatch`):** O(new) tail reading and safe rewind/seek detection for UI shows.
- **JSON diff, patch, freeze & reconcile (`diff`, `applyPatches`, `frozen`, `reconcile`, `reconciler`):** Structural-sharing patches with front-shift detection plus view-reference reconciliation for reactive UIs.
- **Versioned saves (`createSaveCodec`, `SaveError`, `exactKeys`, `assertInt`, ...):** Strict shape validation, migration hooks, and invariant checks.
- **Recordings & replay pacing (`startRecording`, `recordStep`, `framesOf`, `replayRecording`, `attachNotesToFrames`, `bubblesAt`, `dwellAt`):** Stores both state patches (rule-change-proof playback) and commands (deterministic rule replay).
- **Decks & Bags (`Deck`, `StandardDeck`, `StratifiedDeck`, `PiledDeck`, `Bag`, `stratifiedDrawOdds`, `piledSpecialOdds`):** Plain-JSON-backed classes with `shuffleCount` tracking (drives UI shuffle animations in sync) and exact spoiler-free probabilities.
- **Player turns & table consensus (`createTurnState`, `advanceTurn`, `placeSeats`, `createTableState`, `joinTable`, `addSeat`, `takeSeat`, `leaveTable`, `startVote`, `castVote`, `tableVoters`, `waitingOn`):** Full turn order (skips, extra turns, passes, direction, final round) and unanimous/majority voting that never deadlocks when a player disconnects.
- **Map drawing, erasing & pings (`SketchStore`, `eraseStrokesAt`, `eraseStrokesAlong`, `simplifyStroke`, `encodeStrokes`, `decodeStrokes`, `parseSketchMsg`, `parseCursorPresence`):** Batched pen chunks, swept disc erasing, quantized delta stroke compression, and validated wire protocol.
- **Shared TS/CSS design tokens (`defineTokens`, `createCssTokenBridge`, `cssVar`, `verifyCssHasTokens`, `DEFAULT_Z_LAYERS`, `inkOn`):** Single-source-of-truth token generation or CSS-first drift verification.
- **Debugging (`createDebugController`, `createMemoryDebugStorage`):** Named checkpoints, snapshot save/load, command checking, and recent transition traces.

### `@stefan.inc/boardgame-engine/browser` (DOM & Web APIs — framework-free)

- **CSS tokens (`readCssToken`, `readCssDurationMs`, `readCssNumber`, `applyTokensToStyleTag`)**
- **Asset loader & idle preloader (`createAssetLoader`, `imageAsset`, `jsonAsset`, `textAsset`, `bufferAsset`, `fontAsset`, `customAsset`):** Deduplicated loading, `img.decode()`, retry on error, concurrency cap, groups/priorities, and `requestIdleCallback` preloading.
- **UI element pinging (`targetsAt`, `resolvePingElement`, `scrollClip`, `topModal`):** Semantic `data-ping` / `data-ping-group` / `data-ping-fallback` hit-testing across arbitrary screen sizes and scrollable containers.
- **Remote pointer tracking (`CursorTracker`):** Frame-coalesced presence with automatic idle-label fade.
- **Tabletop ergonomics (`isTyping`, `Covers`, `ViewState`, `bindWindowActivity`, `prefersReducedMotion`, `flyTo`, `destination`, `computeFlipTransform`, `GonePlayerTracker`)**
- **Web Audio (`createAudioEngine`, `playNoiseBurstOn`):** Idle-warmed `AudioContext`, compressor, mixer buses, looped white/pink/brown noise buffers, impulse-response reverbs, and gesture unlock.
- **IndexedDB replay library (`createReplayLibrary`)**
- **Networked tabletop session (`createTabletopSession`, `parseTabletopWireMsg`):** Bridges a game engine with `@stefan.inc/game-networking`, `SketchStore`, `CursorTracker`, recordings, and `DebugController`.

### `@stefan.inc/boardgame-engine/svelte` (Svelte 5)

- **Reactive controllers:** `SvelteSketch`, `MapTools`, `HoverTip`, `CueSequencer`, `createSvelteAssetLoader`, `createAnnouncements`, `SvelteTabletopSession`, `provideCovers`/`closeOnEscape`, `provideViewState`/`keepViewState`.
- **Drop-in components:** `DeckPile` (with two-half riffle shuffle animation), `UiPings`, `SketchOverlay2D`, `Beacon`, `VoteButton`, `Scrim`, `HandFan`, `TurnInterlude`, `ReplayTransport`.

### `@stefan.inc/boardgame-engine/three` & `/threlte` (Optional 3D board helpers)

- `./three`: `fitBoard`, `focusBoard`, `screenOf`
- `./threlte`: `restWhenStill`, `Drawings3D`, `MapPing3D`, `RemoteCursor3D`

## Development

```bash
bun install
bun run lint:ci
bun run typecheck
bun run test
bun run package
```
