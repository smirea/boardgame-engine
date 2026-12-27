# What this is

`@stefan.inc/boardgame-engine`: shared tabletop and deterministic engine primitives extracted from Pandemic Legacy: Season 2, Pandemic Legacy: Season 0, and Ticket to Ride so new and existing browser board games share one cohesive foundation. `README.md` is the reference for what each entry point provides; keep it true when the API changes.

- Keep core (`.`) 100% DOM-free and framework-free (only `immer` at runtime) so rules engines, bots, playtest harnesses, and Cloudflare Workers can import it without pulling in browser, Svelte, or Three.js types.
- Keep optional runtime bindings cleanly separated by subpath (`./browser`, `./svelte`, `./feedback`, `./vite`, `./three`, `./threlte`, `./video-export`) with optional `peerDependencies`.
- Add features when one of the games under `~/code` needs them, in the shape that game needs. Keep game-specific rules, copy, and art inside each game.

# Stack

- Runtime: Bun for tooling; core runs anywhere ESNext runs, browser/Svelte/Three/Threlte run in browsers
- Language: TypeScript & Svelte 5, shipped as source with no build step
- Runtime dependencies: `immer` (core Effect Stack only) and `clipper2-ts` (`Beacon` outlines in `./svelte` only)
- Linting: Oxlint
- Git Hooks: Lefthook

# Layout

- `src/index.ts` (`.`): framework-free core — Effect Stack (`stack.ts`), Mulberry32 RNG (`rng.ts`), monotonic logs & `LogWatch` (`log.ts`), JSON diff/patch/freeze/reconcile (`patch.ts`), versioned save codecs (`save.ts`), dual-mode patch+command recordings & replay pacing (`record.ts`, `replay.ts`), abstract `Deck` + `StandardDeck` / `StratifiedDeck` / `PiledDeck` (`deck.ts`), `Bag` (`bag.ts`), player turn order & corner placement (`turns.ts`), table seating & consensus voting (`table.ts`), map drawing/erasing/delta-encoding/protocol/`SketchStore` (`sketch.ts`), open lobby room metadata & canvas bounds (`lobby.ts`), board geometry & label/note layout (`geometry.ts`), document search (`search.ts`), ping-to-Feedback parsing/formatting (`ping-feedback.ts`), shared TS/CSS design tokens & contrast (`tokens.ts`), headless `DebugController` (`debug.ts`), multi-track video/trailer timeline builder (`video-timeline.ts`), and deterministic stereo video audio engine (`video-audio.ts`).
- `src/browser/index.ts` (`./browser`): DOM/Web API helpers with zero framework dependency — live CSS token readers, typed asset loader & idle preloader, `data-ping` UI hit-testing & scroll-clip resolution, ping-to-Feedback DOM registry & live bridge (`ping-feedback.ts`), frame-coalesced `CursorTracker`, Shadow-DOM-aware keyboard guards & tabletop key router, `Covers` Escape stack, `ViewState` registry, `blockAutofill`, focus-gated ambient motion (`bindWindowActivity`), element `flyTo` / FLIP helpers, JSON download/import, IndexedDB replay & browser save libraries (`replay-library.ts`, `save-library.ts`), open P2P lobby client (`lobby.ts`), `GonePlayerTracker`, `createTabletopSession` bridging `@stefan.inc/game-networking`, and 3-stem trailer audio playback + `window.__trailer` capture registration (`video-player.ts`).
- `src/svelte/index.ts` (`./svelte`): Svelte 5 rune controllers (`SvelteSketch`, `MapTools`, `HoverTip`, `CueSequencer`, `createSvelteAssetLoader`, `createAnnouncements`, `measurePanels`, `SvelteTabletopSession`, `SvelteLobby`, `ReplaySession`, `pingable` attachment, context helpers) and themed tabletop UI components (`Announcements`, `Beacon`, `CardSpread`, `CloseButton`, `CrashScreen`, `DeckPile` with two-half riffle shuffle animation, `GameLobby`, `HandFan`, `HotkeysModal`, `ReplayBubble`, `ReplayCaption`, `ReplayTransport`, `Scrim`, `SketchOverlay2D`, `TopTip`, `TrailerWorkbench`, `TurnInterlude`, `UiPings`, `VoteButton`).
- `src/feedback/index.ts` (`./feedback`): optional `@stefan.inc/feedback-engine` bridge (`setupTabletopFeedback`, `feedback`) that automatically maps all pingable elements into Feedback captures.
- `src/vite/index.js` (`./vite`): plain JS Svelte preprocessor (`boardgameFeedback`) injecting build-time `file:line` locations and automatic Feedback mapping onto `pingable()` and `data-ping*` / `pingAttrs()` elements.
- `src/three/index.ts` (`./three`): pure Three.js camera projection math (`fitBoard`, `focusBoard`, `screenOf`).
- `src/threlte/index.ts` (`./threlte`): demand-driven Threlte frame loop (`restWhenStill`) and 3D board overlays (`Drawings3D`, `MapPing3D`, `RemoteCursor3D`, `Pop3D`, `Ring3D`, `Pulse3D`).
- `src/video-export/index.ts` (`./video-export`): Bun CLI headless Chrome (CDP) + `ffmpeg` trailer video exporter (`exportTrailerVideo`, `runTrailerExportCli`, `decodeAudioClipsWithFfmpeg`).

# Checks and tests

- `bun run lint`, `bun run typecheck`, `bun run test`, and `bun run package` each finish in seconds.
- `typecheck` checks four configurations: root `tsconfig.json`, strictest DOM-free `tsconfig.consumer.json` on `.`, strictest DOM `tsconfig.browser.json` on `./browser` and `./three`, and `svelte-check-native` on `./svelte` and `./threlte`.
- Read the `tests` skill before adding, changing, or fixing a test. Tests live beside the code they cover as `*.test.ts` and run in-process under `bun test` in milliseconds with no browser, server, network, or real clock.

# Releases

- `@stefan.inc/boardgame-engine` ships its TypeScript and Svelte source with no build step: `exports` points at `src`, and `files` publishes `src` without tests, beside `README.md`, `CHANGELOG.md`, and `LICENSE`. `bun run package` fails when the tarball holds anything else.
- A change to `src` (tests aside) or `package.json` adds a changeset in the same change: `.changeset/<short-name>.md`, with `'@stefan.inc/boardgame-engine': patch`, `minor`, or `major` as its front matter and a concise changelog note. The PR check and pre-push hook fail without one.
- Never publish a major version without asking the maintainer to confirm first. Until `1.0.0`, breaking changes are `minor`.
- Every push to `master` whose CI passes runs `.github/workflows/release.yml`, which versions, publishes via npm trusted publishing, and commits the version back to `master`.
