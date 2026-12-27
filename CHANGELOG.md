# @stefan.inc/boardgame-engine

## 0.7.0

### Minor Changes

- 23b33cb: Replace `Beacon` with the highlight system from Pandemic Legacy: Season 0. It follows any outline (box, circle, closed path or a group of elements), has named presets, and takes a game's own situations as `preset`. The old props change: `round` becomes `shape` (default `circle`), `gap`, `width` and `glow` are numbers in pixels, and `color`, `glint` and the `--bge-beacon-*` tokens replace `hotColor`, `edgeColor`, `fillColor` and `haloRgb`.

## 0.6.5

### Patch Changes

- 73b75e3: Typecheck `imageAsset`'s `crossOrigin` under Bun 1.5.
- 79960b5: Internal cleanup with no API change: shared helpers replace repeated code in the lobby, asset loaders, ping data, camera fitting, the Vite preprocessor and the Svelte and Threlte components.

## 0.6.4

### Patch Changes

- f990a57: Add tap previews for TopTip, HoverTip triggers and HandFan. Export the previewRegion and touchPreview attachments from the browser entry point. Keep the lobby's two columns and drawing surface usable on tablet-sized touch screens. Fit a tilted board between unequal top and bottom insets and keep dialog content within the available table height.

## 0.6.3

### Patch Changes

- 1436f7e: Share hover and hold previews across tabletop objects. Keep a held preview open after the finger lifts and dismiss it on the next press or when the user switches input.

## 0.6.2

### Patch Changes

- 268a7c6: Keep a touch inspection from activating its target when a previously focused control loses focus on release.

## 0.6.1

### Patch Changes

- 5ddbdd2: Hold a trigger to inspect an AnchoredPopover on touchscreens without activating it. The browser entry point exports the same holdToInspect attachment for hand cards and game pieces. UiPings accepts a border snippet so touch and keyboard pings can share the game's highlight.

## 0.6.0

### Minor Changes

- db34398: Add multiplayer undo-vote primitives (`requestUndo`, `castUndoVote`, `pruneUndoVote`, `summarizeUndoVote`, `UndoEntry`, `UndoVote`), the token-themed `UndoTribunal` Svelte component, and radial/anchor geometry helpers (`radialArcLayout`, `chooseAnchorSide`).

## 0.5.1

### Patch Changes

- 97d03d7: Allow players to clear their own map and UI pings with their drawings, including when only pings remain.

## 0.5.0

### Minor Changes

- 9b423fa: Add Top Layer popover primitives (`anchoredTopLayer`, `centeredTopLayer`, `claimTopLayer`, `releaseTopLayer`, `hasActiveTopLayer`, and `<AnchoredPopover>`), focus restoration helpers (`modalFocus`, `rememberTrigger`, `restoreTrigger`, `rememberVote`, plus `Scrim` `restoreFocus`), `ImageRecovery`, sketch persistence helpers (`parseStoredDrawings`, `cleanStoredDrawings`), and align all Svelte UI components with the semantic `--font-size-*` and `--bge-*` design-token contract (`VoteButton`, `CloseButton`, `HotkeysModal`, `TopTip`, `Announcements`, `CrashScreen`, `TurnInterlude`, `ReplayTransport`, `ReplayBubble`, `ReplayCaption`).

## 0.4.5

### Patch Changes

- 9d33b56: `createTabletopKeyHandler` no longer takes Space from a focused radio, checkbox, link, select or other control that can use it, and ignores a key another handler already consumed. From a focused control that is disabled or `aria-disabled`, Space advances only when `onAdvance` takes the step. Add `focusedControl`, `isUnavailable` and `pressShortcut`, which activates the live control declaring a key in `aria-keyshortcuts`. `HotkeysModal` reads its type scale, width and maximum height from `--bge-hotkeys-*` custom properties.

## 0.4.4

### Patch Changes

- 4453f6c: Verify browser sessions against game-networking 0.6.0, including games served through its shared Bun relay. The supported peer range is unchanged.

## 0.4.3

### Patch Changes

- 2867c59: ReplayTransport now dismisses a marker tooltip as soon as its marker disappears. Games that reveal markers during playback can seek back without showing a later decision. Markers at the same position update together.

## 0.4.2

### Patch Changes

- 9088e97: Allow a caller to stash the latest turn synchronously with `putSoon(entry, { stash: true })`. Keep the reload snapshot if the browser database rejects recovery. Concurrent readers wait for the same restore and the next access can retry without losing the last turn.

## 0.4.1

### Patch Changes

- b5ebaa6: Convert piped JPEG frames from full-range `yuvj420p` to standard broadcast `yuv420p` (`tv` range) in `exportTrailerVideo`.

## 0.4.0

### Minor Changes

- 28dda52: Add open P2P multiplayer lobby and browser-local saved games library: `buildLobbyRoomInfo`/`parseLobbyRoomInfo`/`capLobbyDrawings` in core, `createSaveLibrary` and `createLobbyClient` in `./browser`, `save-meta` + `errorCode` in `createTabletopSession`, and `SvelteLobby` + `<GameLobby>` (name-first onboarding, live open games list, optional per-room passwords, local save management, and collaborative background drawing) in `./svelte`.

### Patch Changes

- e2088bb: Convert piped JPEG frames from full-range `yuvj420p` to standard broadcast `yuv420p` (`tv` range) during H.264 encoding for universal Safari, QuickTime, and GitHub inline video player compatibility.

## 0.3.1

### Patch Changes

- bd07443: Fail fast with dev server logs in `exportTrailerVideo` when the temporary UI server exits early, and automatically retry with `--bypass-lock` when Vite 8.4+ detects another running dev server for the project.

## 0.3.0

### Minor Changes

- 70140d4: Add deterministic multi-track video/trailer builder primitives:
  
  - Core (`.`): `createVideoTimeline`, `cameraPose3D`, `VIDEO_EASINGS`, `formatVideoTimecode`, `StereoBus` (L1 ring-buffer cross-coupled hall reverb with bounded feedback & DC blocker), `mixSplicedVoices`, `masterVideoMix`, and `encodeWav16`.
  - Browser (`./browser`): synchronized 3-stem `TrailerAudioPlayer`, `registerTrailerCapture`, and `waitAnimationFrame`.
  - Svelte 5 (`./svelte`): drop-in multi-track NLE `<TrailerWorkbench>` component with click/drag scrubbing, live voice caption bar, 3-stem mixer, Loop Shot, `0.5×`/`1×` speed, keyboard shortcuts, and automatic Feedback Engine tagging.
  - Bun CLI (`./video-export`): `exportTrailerVideo`, `runTrailerExportCli`, and parallel `decodeAudioClipsWithFfmpeg` with fast JPEG q=96 piped capture (`--lossless` PNG option), lossless PNG poster & `--keyframes-only` mode, and signal-safe cleanup.

## 0.2.1

### Patch Changes

- c8650a8: Ship Svelte 5 rune modules as `*.svelte.js` + `*.svelte.d.ts` instead of `*.svelte.ts` so Vite dev dependency pre-bundling (`vite-plugin-svelte:optimize-module`) compiles them cleanly via `svelte.compileModule` without consumer `optimizeDeps.exclude` workarounds.

## 0.2.0

### Minor Changes

- e9a206c: Improve ergonomics and flexibility across core, browser, and Svelte primitives:
  
  - Add optional `keyPath` to `ReplayLibraryConfig` so existing IndexedDB replay stores with custom summary key paths adopt `createReplayLibrary` without migrations.
  - Add optional `waiting` flag to `GonePlayerTracker.reconcile()` to track disconnected time during active play while only evicting during table-wide waits.
  - Expose `clearHeld()` on `createAnnouncements()`.
  - Widen `framesOf`, `tablePlayers`, `freeSeat`, `isPlayerSeated`, `seatsOfPlayer`, and `tableVoters` inputs to structural picks so custom recording/table shapes work directly.
  - Add `kind="elevated"` and `asideMode="dock-right"` to `Scrim`, `markerShapes` and `--bge-transport-height` to `ReplayTransport`, `--bge-caption-max-width` / `--bge-caption-bottom` to `ReplayCaption`, `element` prop to `TopTip`, `--card-size` alias and `.focus-only` support to `HandFan`, and HTML attribute forwarding (`...rest`) across Svelte HUD/replay components.

## 0.1.0

### Minor Changes

- 3ec4b6a: First release: Effect Stack state engine, deterministic RNG, monotonic logging, JSON diff/patch/reconcile, versioned saves, dual-mode recordings & replay pacing, abstract Deck (Standard, Stratified, Piled) and Bag classes, turns & table consensus, drawing/erasing/pings/remote cursors, shared TS/CSS design tokens, asset loader/preloader, headless debug controller, and Svelte 5 / Three.js / Threlte tabletop UI primitives.
- eab80e6: Automatically map pingable elements (`{@attach pingable(...)}`, `DeckPile`, `HandFan`, `CardSpread`, `TopTip`, `VoteButton`, `pingAttrs`, and raw `data-ping*` elements) into rich `@stefan.inc/feedback-engine` component nodes via `connectPingFeedback`, `@stefan.inc/boardgame-engine/feedback` (`setupTabletopFeedback`), and the `@stefan.inc/boardgame-engine/vite` (`boardgameFeedback`) Svelte preprocessor, and add `toFeedback()` summaries to `Deck` and `Bag`.
- befc0c2: Extract additional tabletop primitives from Season 2 (board geometry & label/note layout, document search, tabletop keyboard/ping router, `pingAttrs`, `blockAutofill`, `downloadJson`, `measurePanels`, `ReplaySession`, `Announcements`, `HotkeysModal`, `TopTip`, `CardSpread`, `CloseButton`, `CrashScreen`, `ReplayBubble`, `ReplayCaption`, `Pop3D`/`Ring3D`/`Pulse3D`) and unify overlay view types, modal visibility detection, idle scheduling, reduced/inactive motion guards, and turn/table edge cases.

### Patch Changes

- fe01ce5: Ship `.svelte.d.ts` declarations for Svelte 5 and Threlte components, decouple optional `@stefan.inc/game-networking` types via structural interfaces, support discriminated union log entries in `appendLog`, and add `toState` adapter support to `replayRecording`.
- c67400c: Fix animation pause and reduced-motion CSS selectors in `UiPings`, `SketchOverlay2D`, `DeckPile`, `Beacon`, and `Announcements`, replace Season 0-specific CSS token names with generic `--surface-paper`, `--surface-table`, `--signal-danger`, and `--signal-danger-deep` tokens, and invalidate `Drawings3D` stroke geometry caches when elevation or tube radius props change.
- 9846ce2: Preserve generic type inference on `HandFan.svelte.d.ts` via isomorphic Svelte 5 component signature.
