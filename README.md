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
- **Map drawing, erasing & pings (`SketchStore`, `eraseStrokesAt`, `eraseStrokesAlong`, `simplifyStroke`, `encodeStrokes`, `decodeStrokes`, `parseSketchMsg`, `parseCursorPresence`):** Batched pen chunks, swept disc erasing, quantized delta stroke compression, validated wire protocol, and unified overlay view types (`DrawingLayer`, `MapPingView`, `UiPingView`, `RemoteCursorView`). Call `clearMine({ pings: true })` on `SketchStore` or `SvelteSketch` to clear the caller’s drawings and active map and UI pings together on all peers. By default, only drawings are cleared. Supply `hasOwnPings` on the `MapTools` sink to keep `canErase` true while only pings remain.
- **Board geometry & layout (`distanceToSegment`, `segmentsCross`, `crossesLineSegment`, `polylinesCross`, `polylinesRunAlongside`, `polylineRunsOver`, `polylineCrossingsCount`, `samplePolyline`, `layoutMapLabels`, `layoutMapNotes`):** Simulation-of-Simplicity crossings, arc-length polyline sampling, non-overlapping map label/note placement.
- **Document search (`searchWords`, `matchesAllWords`, `highlightMatches`, `searchChapters`):** Multi-word AND search and highlighted runs for rulebooks, glossaries, and intel dossiers.
- **Shared TS/CSS design tokens (`defineTokens`, `createCssTokenBridge`, `cssVar`, `verifyCssHasTokens`, `DEFAULT_Z_LAYERS`, `inkOn`):** Single-source-of-truth token generation or CSS-first drift verification.
- **Debugging (`createDebugController`, `createMemoryDebugStorage`):** Named checkpoints, snapshot save/load, command checking, and recent transition traces.
- **Open multiplayer lobby protocol (`buildLobbyRoomInfo`, `parseLobbyRoomInfo`, `parseLobbyCanvasState`, `capLobbyDrawings`, `resolveLobbyPlayerColor`, `sanitizeLobbyPlayerName`, `normalizeRoomCode`, `DEFAULT_LOBBY_ROOM`, `DEFAULT_LOBBY_CANVAS`):** Room listing metadata, player-name normalization, and bounded collaborative lobby background drawings.
- **Video & trailer timeline builder (`createVideoTimeline`, `cameraPose3D`, `VIDEO_EASINGS`, `formatVideoTimecode`, `clamp01`, `lerp`, `smoothstep`):** Declarative multi-track timeline compiling sequential shots, shot-anchored spliced voice clips, FX cues (camera shake + flash impulses), motion spans, supercards, multi-keyframe camera interpolation, O(N + voices) sidechain ducking envelopes, and fail-fast collision validation.
- **Deterministic stereo video audio engine (`StereoBus`, `mixSplicedVoices`, `masterVideoMix`, `encodeWav16`, `midiToHz`, `createAudioRng`, `VIDEO_AUDIO_SAMPLE_RATE`):** L1-cache-resident circular ring-buffer cross-coupled hall reverb (bounded feedback + DC blocker), sample-accurate voice clip splicing with linear resampling/cosine fades/optional radio EQ, 3-stem ducked mastering with `tanh` soft-clipping and `-1 dBFS` peak normalization, and RIFF WAV16 encoding.

### `@stefan.inc/boardgame-engine/browser` (DOM & Web APIs — framework-free)

- **CSS tokens (`readCssToken`, `readCssDurationMs`, `readCssNumber`, `applyTokensToStyleTag`)**
- **Asset loader & idle preloader (`createAssetLoader`, `imageAsset`, `jsonAsset`, `textAsset`, `bufferAsset`, `fontAsset`, `customAsset`):** Deduplicated loading, `img.decode()`, retry on error, concurrency cap, groups/priorities, and `scheduleIdle` preloading.
- **UI element pinging & Feedback mapping (`pingAttrs`, `targetsAt`, `resolvePingElement`, `scrollClip`, `topModal`, `DEFAULT_MODAL_SELECTOR`, `parsePingTarget`, `formatPingFeedbackName`, `buildPingFeedbackData`, `registerPingTarget`, `connectPingFeedback`, `describePingElement`):** Semantic `data-ping` / `data-ping-group` / `data-ping-fallback` hit-testing across arbitrary screen sizes and scrollable containers, with automatic rich mapping into `@stefan.inc/feedback-engine` component nodes.
- **Remote pointer tracking (`CursorTracker`):** Frame-coalesced presence with automatic idle-label fade.
- **Inspection (`hoverOrHold`, `holdToInspect`)** uses one attachment for mouse or pen movement and stationary touch. `hoverOrHold(show, hide)` passes the element and a held flag to `show`. A held preview stays visible through lift and clears on the next press, Escape, mouse departure or blur. Use `holdToInspect` alone when mouse input has a separate owner, such as a 3D canvas. Return false to leave the tap alone.
- **Tap previews (`touchPreview`)** keep a hover menu open after the finger lifts. Use `previewRegion(".trigger", show)` for a control that opens on hover, keyboard focus or tap. Pass `null` instead of a selector to keep the first tap for a direct action. It calls `show(region, inspecting)` while open and `show(null, false)` on dismissal. For several triggers or custom mouse behavior, attach `touchPreview(".trigger", show)` to the container around the trigger and menu. The first tap marks the trigger with `data-touch-preview` and calls `show(trigger)`. Tapping it again closes the preview and activates its usual click. Tapping outside calls `show(null)`. Mouse and keyboard behavior stays with the component. `TopTip` and `HandFan` include this behavior. For a deck, spread `tip.region` on the container, `tip.trigger(key)` on each trigger and `tip.sectionOf(key, label)` on the sections of its `HoverTip`.
- **Top Layer popovers (`anchoredTopLayer`, `centeredTopLayer`, `claimTopLayer`, `releaseTopLayer`, `hasActiveTopLayer`):** Native `popover="manual"` anchoring with viewport clamping, edge flipping (`bottom`, `top`, `left`, `right`, `beside`), single-active-slip coordination, `Escape` dismissal, and `[inert]` observation.
- **Persisted sketch drawings (`parseStoredDrawings`, `cleanStoredDrawings`):** Wire-validated local drawing persistence shared across games.
- **Tabletop ergonomics (`createTabletopKeyHandler`, `bindTabletopKeys`, `isTyping`, `isModalOpen`, `focusedControl`, `isUnavailable`, `pressShortcut`, `Covers`, `ViewState`, `blockAutofill`, `bindWindowActivity`, `prefersReducedMotion`, `downloadJson`, `readJsonFile`, `flyTo`, `destination`, `computeFlipTransform`, `GonePlayerTracker`, `scheduleIdle`)**
- **IndexedDB replay & save libraries (`createReplayLibrary`, `createSaveLibrary`, `createMemorySaveBackend`):** Per-browser saved games (for host, peer, and solo play) with `pagehide` reload recovery and full replay storage, isolated by `debugId`. Use `putSoon(entry, { stash: true })` inside a game’s own `pagehide` listener to take the recovery copy synchronously regardless of listener order. If the database cannot restore a valid pending snapshot, the save library rejects the operation, keeps the recovery copy and retries on the next access. Await `replayLibrary.keep` for confirmed writes. `keepSoon` is best-effort.
- **Open P2P lobby client (`createLobbyClient`):** Watches published game rooms and runs an elected-host P2P lobby presence/background-drawing room with zero server storage, disconnecting completely when entering a game.
- **Networked tabletop session (`createTabletopSession`, `parseTabletopWireMsg`):** Structurally typed against `@stefan.inc/game-networking` (so offline games never need it installed); bridges game rules, `SketchStore`, `CursorTracker`, recordings, `save-meta` peer persistence, and `DebugController`.
- **Trailer playback & capture (`TrailerAudioPlayer`, `registerTrailerCapture`, `waitAnimationFrame`):** Synchronized 3-stem (Music/SFX/Voices) Web Audio playback with parallel asset decoding, stem muting, and speed control, plus `window.__trailer` deterministic frame-capture registration.

### `@stefan.inc/boardgame-engine/svelte` (Svelte 5)

- **Reactive controllers & utilities:** `SvelteSketch`, `MapTools`, `HoverTip`, `CueSequencer`, `createSvelteAssetLoader`, `createAnnouncements`, `measurePanels`, `SvelteTabletopSession`, `SvelteLobby`, `ReplaySession`, `modalFocus`/`rememberTrigger`/`restoreTrigger`/`rememberVote`, `ImageRecovery`, `pingable` (sets `data-ping*` and registers rich Feedback Engine nodes in one attachment), `pingAttrs`, `connectPingFeedback`, `describePingElement`, `provideCovers`/`closeOnEscape`, `provideViewState`/`keepViewState`, `dealCard`, `DEFAULT_TABLETOP_HOTKEYS`.
- **Drop-in components (with `.svelte.d.ts` declarations):** `AnchoredPopover` (headless Top Layer popover with hover, touch hold, focus, interactive content and pinning), `GameLobby` (name-first open multiplayer lobby with live game list, optional per-room passwords, browser-local saved games library, and collaborative background drawing), `DeckPile` (with two-half riffle shuffle animation), `UiPings` (optional `border` snippet for game-specific feedback), `SketchOverlay2D`, `Beacon`, `VoteButton` (extensible via `--bge-vote-*` tokens and `showCheck`), `Scrim` (optional `restoreFocus`/`focusSelector`), `HandFan`, `CardSpread`, `TopTip` (optional `topLayer`), `Announcements`, `CloseButton` (extensible via `--bge-close-*` tokens), `HotkeysModal`, `CrashScreen`, `TurnInterlude`, `ReplayTransport`, `ReplayBubble`, `ReplayCaption`, `TrailerWorkbench`. Pingable components (`DeckPile`, `HandFan`, `CardSpread`, `TopTip`, `VoteButton`, `TrailerWorkbench`) automatically emit rich Feedback Engine nodes whenever ping targets are provided.
- **Shared Token Contract:** Every Svelte component reads `--bge-<component>-*` overrides first, then semantic role tokens (`--font-size-label`, `--font-size-telemetry`, `--font-size-control`, `--font-size-body`, `--font-size-card-title`, `--font-size-sheet-title`, `--font-size-overlay-title`, `--font-size-display`, `--font-size-poster`, `--surface-*`, `--ink-*`, `--border-*`, `--signal-*`, `--duration-fast`, `--ease-mechanical`), then legacy fallbacks. Games define their semantic tokens once and extend components cleanly without `:global()` hacks or local cloning.

#### `Beacon`: highlights

Put it inside a positioned element that lets it overflow. It draws a glowing outline with a light that runs around it, loops until you remove it, pauses with `bindWindowActivity` and stands still under reduced motion.

```svelte
<Beacon shape="box" preset="nextAction" />
<Beacon preset="activePlayer" />
<Beacon shape={beaconPolygon([[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]])} preset={situations.target} />
<Beacon targets={[badge, label, token]} />
```

- **Situations:** `beaconPresets` has `nextAction`, `availableAction`, `urgentAction`, `selected`, `rehearsal`, `activePlayer`, `tablePing` and `interfacePing`. Keep a game's own in one record of `BeaconTreatment` and pass them as `preset`.
- **Outlines:** `circle`, `ellipse`, `box`, `bar`, any closed path (`beaconPath`, `beaconPolygon`), or one outline around several elements (`targets`).
- **Colors:** `--bge-beacon-{attention,info,accent,danger,warn,muted}` for the tones, `--bge-beacon-edge` for the dark rim and `--bge-beacon-glint` for the moving light. They fall back to the semantic tokens.

### `@stefan.inc/boardgame-engine/feedback` & `/vite` (Optional `@stefan.inc/feedback-engine` integration)

- `./feedback`: `setupTabletopFeedback` (starts `@stefan.inc/feedback-engine` and automatically connects all pingable elements, with optional `ping.nameOf` / `ping.dataOf` game-state resolvers) and a drop-in `feedback` attachment that protects explicit Feedback tags from DOM observation.
- `./vite`: `boardgameFeedback()` Svelte preprocessor (add alongside `feedbackEngine()` in `vite.config.ts`) that writes build-time `file:line` locations into `{@attach pingable(...)}` and automatically attaches rich Feedback mapping to raw `data-ping*` / `{...pingAttrs(...)}` elements without overwriting explicit `{@attach feedback(...)}` tags.

### `@stefan.inc/boardgame-engine/three` & `/threlte` (Optional 3D board helpers)

- `./three`: `fitBoard`, `focusBoard`, `screenOf`
- `./threlte`: `restWhenStill`, `Drawings3D`, `MapPing3D`, `RemoteCursor3D`, `Pop3D`, `Ring3D`, `Pulse3D`

### `@stefan.inc/boardgame-engine/video-export` (Bun CLI headless MP4 exporter)

- `./video-export`: `exportTrailerVideo`, `runTrailerExportCli`, `decodeAudioClipsWithFfmpeg` — deterministic headless Chrome (CDP + WebGL) + `ffmpeg` trailer exporter with parallel audio decoding/synthesis, fast q=96 JPEG piped frame capture (`--lossless` PNG option), lossless PNG poster & `--keyframes-only` mode, and clean signal teardown.

## Development

```bash
bun install
bun run lint:ci
bun run typecheck
bun run test
bun run package
```
