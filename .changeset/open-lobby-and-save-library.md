---
"@stefan.inc/boardgame-engine": minor
---

Add open P2P multiplayer lobby and browser-local saved games library: `buildLobbyRoomInfo`/`parseLobbyRoomInfo`/`capLobbyDrawings` in core, `createSaveLibrary` and `createLobbyClient` in `./browser`, `save-meta` + `errorCode` in `createTabletopSession`, and `SvelteLobby` + `<GameLobby>` (name-first onboarding, live open games list, optional per-room passwords, local save management, and collaborative background drawing) in `./svelte`.
