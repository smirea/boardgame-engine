<script lang="ts" generics="Save = unknown, Meta = Record<string, unknown>">
  import type { Snippet } from "svelte";
  import { onDestroy, untrack } from "svelte";
  import { downloadJson } from "../browser/download.ts";
  import { isTyping } from "../browser/keys.ts";
  import type { LobbyClient, LobbySnapshot } from "../browser/lobby.ts";
  import type { SaveLibrary, SavedGameEntry, SavedGameSummary } from "../browser/save-library.ts";
  import {
    DEFAULT_LOBBY_CANVAS,
    normalizeRoomCode,
    resolveLobbyPlayerColor,
    sanitizeLobbyPlayerName,
  } from "../core/lobby.ts";
  import type { OpenRoomListing } from "../core/lobby.ts";
  import { eraseStrokesAlong } from "../core/sketch.ts";
  import type {
    DrawingLayer,
    MapPingView,
    Point2D,
    RemoteCursorView,
    Stroke,
  } from "../core/sketch.ts";
  import CloseButton from "./CloseButton.svelte";
  import { pingableFromComponent } from "./pingable.ts";
  import Scrim from "./Scrim.svelte";
  import SketchOverlay2D from "./SketchOverlay2D.svelte";

  type LobbyCreateRequest<S = Save, M = Meta> = {
    title: string;
    password?: string;
    save: SavedGameEntry<S, M> | null;
    mode: "host" | "solo";
  };

  type LobbyJoinRequest = {
    room: string;
    password?: string;
  };

  type LobbyLabels = {
    newGame?: string;
    createOnline?: string;
    playSolo?: string;
    savedGames?: string;
    openGames?: string;
  };

  type LobbyError = {
    room?: string;
    code?: string;
    message: string;
  };

  type Props = {
    title: string;
    description?: string;
    playerName: string;
    onPlayerNameChange: (name: string) => void;
    connectLobby?: (name: string) => LobbyClient<Meta>;
    saveLibrary: SaveLibrary<Save, Meta>;
    inviteRoom?: string | null;
    error?: LobbyError | null;
    onClearError?: () => void;
    onCreateGame: (request: LobbyCreateRequest<Save, Meta>) => void;
    onJoinGame: (request: LobbyJoinRequest) => void;
    allowSolo?: boolean;
    labels?: LobbyLabels;
    background?: Snippet;
    roomMeta?: Snippet<[OpenRoomListing<Meta>]>;
    saveMeta?: Snippet<[SavedGameSummary<Meta>]>;
    footer?: Snippet;
  };

  let {
    title,
    description = "Set your name to see open games, host your own table, or continue a game saved in this browser.",
    playerName,
    onPlayerNameChange,
    connectLobby,
    saveLibrary,
    inviteRoom = null,
    error = null,
    onClearError,
    onCreateGame,
    onJoinGame,
    allowSolo = true,
    labels = {},
    background,
    roomMeta,
    saveMeta,
    footer,
  }: Props = $props();

  const SOURCE = "@stefan.inc/boardgame-engine/svelte/GameLobby.svelte";
  const CANVAS_VIEWBOX = `0 0 ${DEFAULT_LOBBY_CANVAS.width} ${DEFAULT_LOBBY_CANVAS.height}`;
  const PEN_STEP = 3;
  const ERASER_RADIUS = 24;

  const uiLabels = $derived({
    newGame: labels.newGame ?? "new game",
    createOnline: labels.createOnline ?? "Create online game",
    playSolo: labels.playSolo ?? "Play solo",
    savedGames: labels.savedGames ?? "Your saved games",
    openGames: labels.openGames ?? "Open games",
  });

  const hasName = $derived(sanitizeLobbyPlayerName(playerName).length > 0);
  let nameDraft = $state(untrack(() => playerName));
  let editingName = $state(false);
  let editNameDraft = $state("");

  // Live lobby network state (connected only once the player has chosen a name).
  let lobbyClient = $state.raw<LobbyClient<Meta> | null>(null);
  let lobbySnap = $state.raw<LobbySnapshot<Meta> | null>(null);

  $effect(() => {
    if (!hasName || !connectLobby) {
      lobbyClient?.close();
      lobbyClient = null;
      lobbySnap = null;
      return;
    }
    const initial = untrack(() => sanitizeLobbyPlayerName(playerName));
    const client = connectLobby(initial);
    lobbyClient = client;
    lobbySnap = client.snapshot;
    const unsub = client.subscribe((next) => {
      lobbySnap = next;
    });
    return () => {
      unsub();
      client.close();
      if (lobbyClient === client) {
        lobbyClient = null;
        lobbySnap = null;
      }
    };
  });

  $effect(() => {
    const cleaned = sanitizeLobbyPlayerName(playerName);
    if (cleaned && lobbyClient) {
      lobbyClient.setName(cleaned);
    }
  });

  // Saved games stored locally in this browser.
  let saves = $state.raw<SavedGameSummary<Meta>[]>([]);
  let savesLoading = $state(true);
  let selectedSaveId = $state<string | null>(null);
  let renamingSaveId = $state<string | null>(null);
  let renameSaveDraft = $state("");
  let confirmDeleteId = $state<string | null>(null);
  let localNotice = $state<string | null>(null);

  const selectedSave = $derived(
    selectedSaveId ? (saves.find((entry) => entry.id === selectedSaveId) ?? null) : null,
  );

  async function refreshSaves() {
    savesLoading = true;
    try {
      saves = await saveLibrary.list();
      if (selectedSaveId && !saves.some((entry) => entry.id === selectedSaveId)) {
        selectedSaveId = null;
      }
    } catch (cause) {
      console.warn("Could not list saved games:", cause);
      saves = [];
    } finally {
      savesLoading = false;
    }
  }

  $effect(() => {
    void saveLibrary;
    void refreshSaves();
  });

  // Create game controls.
  let roomTitle = $state("");
  let roomPassword = $state("");
  let creating = $state(false);
  let importInput = $state<HTMLInputElement>();

  const defaultRoomTitle = $derived(
    selectedSave ? selectedSave.name : `${sanitizeLobbyPlayerName(playerName) || "Player"}'s game`,
  );

  // Join by code & password prompt.
  let codeInput = $state("");
  let passwordPrompt = $state<{ room: string; title: string; error: string | null } | null>(null);
  let passwordDraft = $state("");
  let inviteDismissed = $state(false);

  const rooms = $derived(lobbySnap?.rooms ?? []);
  const peers = $derived(lobbySnap?.peers ?? []);
  const inviteListing = $derived(
    inviteRoom && !inviteDismissed
      ? (rooms.find((entry) => entry.room === inviteRoom) ?? null)
      : null,
  );

  // If the parent reports a wrong room password, reopen the password modal with that error inline.
  $effect(() => {
    if (error?.code === "wrong-password" && error.room) {
      const targetRoom = error.room;
      const listed = untrack(() => rooms.find((entry) => entry.room === targetRoom));
      passwordPrompt = {
        room: targetRoom,
        title: listed?.info.title ?? `Room ${targetRoom}`,
        error: error.message || "Wrong password. Try again.",
      };
      passwordDraft = "";
    }
  });

  // Collaborative background drawing state (works locally even before peers connect).
  let tool = $state<"pen" | "eraser">("pen");
  let canvasLayer = $state<HTMLDivElement>();
  let localDrawings = $state.raw<Record<string, Stroke[]>>({});
  let activeStroke = $state<{ id: string; last: Point2D } | null>(null);
  let erasing = $state(false);
  let lastEraseAt: Point2D | null = null;
  let eraserPreview = $state<{ x: number; y: number; radius: number } | null>(null);
  let strokeSeq = 0;

  const selfDrawId = $derived(lobbySnap?.selfId ?? "local");
  const rawDrawings = $derived(lobbySnap ? lobbySnap.drawings : localDrawings);
  const hasDrawings = $derived(
    Object.values(rawDrawings).some((strokes) => strokes.length > 0),
  );
  const hasOwnDrawings = $derived((rawDrawings[selfDrawId]?.length ?? 0) > 0);

  $effect(() => {
    if (!hasDrawings && tool === "eraser") {
      tool = "pen";
      eraserPreview = null;
    }
  });

  const peerNames = $derived.by(() => {
    const map = new Map<string, string>();
    for (const peer of peers) map.set(peer.id, peer.name);
    return map;
  });

  const drawingLayers = $derived<DrawingLayer[]>(
    Object.entries(rawDrawings).map(([id, strokes]) => ({
      id,
      color: resolveLobbyPlayerColor(id),
      strokes,
    })),
  );

  const mapPings = $derived<MapPingView[]>(
    (lobbySnap?.pings ?? []).map((ping) => ({
      id: ping.id,
      x: ping.x,
      y: ping.y,
      color: resolveLobbyPlayerColor(ping.player),
      name: peerNames.get(ping.player) ?? null,
      createdAt: ping.createdAt,
      duration: ping.duration,
    })),
  );

  const remoteCursors = $derived<RemoteCursorView[]>(
    Object.entries(lobbySnap?.cursors ?? {})
      .filter(([id]) => id !== selfDrawId)
      .map(([id, cursor]) => ({
        id,
        x: cursor.x,
        y: cursor.y,
        color: resolveLobbyPlayerColor(id),
        name: peerNames.get(id) ?? "Player",
        resting: cursor.resting,
        ...(cursor.tool ? { tool: cursor.tool } : {}),
      })),
  );

  function toCanvasPoint(clientX: number, clientY: number): Point2D | null {
    const svg = canvasLayer?.querySelector("svg.bge-sketch-2d");
    if (svg instanceof SVGSVGElement) {
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const mapped = pt.matrixTransform(ctm.inverse());
        if (Number.isFinite(mapped.x) && Number.isFinite(mapped.y)) {
          return { x: Math.round(mapped.x * 10) / 10, y: Math.round(mapped.y * 10) / 10 };
        }
      }
      const rect = svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return {
          x: ((clientX - rect.left) / rect.width) * DEFAULT_LOBBY_CANVAS.width,
          y: ((clientY - rect.top) / rect.height) * DEFAULT_LOBBY_CANVAS.height,
        };
      }
    }
    return null;
  }

  const nextStrokeId = () => `${Date.now()}-${++strokeSeq}`;

  function addStrokePoint(id: string, point: Point2D) {
    if (lobbyClient) {
      lobbyClient.stroke(id, point);
      return;
    }
    const existing = localDrawings[selfDrawId] ?? [];
    const last = existing.at(-1);
    const next =
      last?.id === id
        ? [...existing.slice(0, -1), { id, points: [...last.points, point] }]
        : [...existing, { id, points: [point] }];
    localDrawings = { ...localDrawings, [selfDrawId]: next };
  }

  function replaceStrokes(owner: string, strokes: Stroke[]) {
    if (lobbyClient) {
      lobbyClient.redraw(owner, strokes);
      return;
    }
    const next = { ...localDrawings };
    if (strokes.length === 0) delete next[owner];
    else next[owner] = strokes;
    localDrawings = next;
  }

  function clearMyDrawings() {
    activeStroke = null;
    erasing = false;
    lastEraseAt = null;
    if (lobbyClient) lobbyClient.clearMyDrawings();
    else {
      const next = { ...localDrawings };
      delete next[selfDrawId];
      localDrawings = next;
    }
  }

  function eraseAt(point: Point2D) {
    for (const [owner, strokes] of Object.entries(rawDrawings)) {
      const result = eraseStrokesAlong(strokes, lastEraseAt, point, ERASER_RADIUS, nextStrokeId);
      if (result.changed) replaceStrokes(owner, result.strokes);
    }
    lastEraseAt = point;
  }

  function onCanvasPointerDown(event: PointerEvent) {
    if (!hasName || event.button !== 0 || !event.isPrimary) return;
    const pt = toCanvasPoint(event.clientX, event.clientY);
    if (!pt) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    if (tool === "eraser") {
      erasing = true;
      lastEraseAt = null;
      eraserPreview = { x: pt.x, y: pt.y, radius: ERASER_RADIUS };
      eraseAt(pt);
    } else {
      const id = nextStrokeId();
      activeStroke = { id, last: pt };
      addStrokePoint(id, pt);
    }
  }

  function onCanvasPointerMove(event: PointerEvent) {
    if (!hasName || !event.isPrimary) return;
    const pt = toCanvasPoint(event.clientX, event.clientY);
    if (!pt) return;
    if (erasing) {
      eraserPreview = { x: pt.x, y: pt.y, radius: ERASER_RADIUS };
      eraseAt(pt);
    } else if (activeStroke) {
      if (Math.hypot(pt.x - activeStroke.last.x, pt.y - activeStroke.last.y) >= PEN_STEP) {
        activeStroke.last = pt;
        addStrokePoint(activeStroke.id, pt);
      }
    } else if (tool === "eraser") {
      eraserPreview = { x: pt.x, y: pt.y, radius: ERASER_RADIUS };
    }
  }

  function onCanvasPointerUp(event: PointerEvent) {
    if (!event.isPrimary) return;
    if (activeStroke || erasing) lobbyClient?.flush();
    activeStroke = null;
    erasing = false;
    lastEraseAt = null;
    if (event.pointerType === "touch") onDocumentMouseLeave();
  }

  function onWindowPointerMove(event: PointerEvent) {
    if (!hasName || !lobbyClient || !event.isPrimary) return;
    const pt = toCanvasPoint(event.clientX, event.clientY);
    if (!pt) return;
    if (tool === "eraser") eraserPreview = { x: pt.x, y: pt.y, radius: ERASER_RADIUS };
    lobbyClient.pointer({ x: pt.x, y: pt.y, tool });
  }

  function onDocumentMouseLeave() {
    eraserPreview = null;
    lobbyClient?.pointer(null);
  }

  function onWindowKeyDown(event: KeyboardEvent) {
    if (!hasName) return;
    if (passwordPrompt && event.key === "Escape") {
      event.preventDefault();
      closePasswordPrompt();
      return;
    }
    if (isTyping(event) || passwordPrompt) return;
    if ((event.key === "e" || event.key === "E") && hasDrawings) {
      event.preventDefault();
      tool = tool === "eraser" ? "pen" : "eraser";
      if (tool !== "eraser") eraserPreview = null;
    } else if (event.key === "Escape" && tool === "eraser") {
      event.preventDefault();
      tool = "pen";
      eraserPreview = null;
    }
  }

  onDestroy(() => {
    lobbyClient?.close();
  });

  function submitInitialName(event: SubmitEvent) {
    event.preventDefault();
    const cleaned = sanitizeLobbyPlayerName(nameDraft);
    if (!cleaned) return;
    nameDraft = cleaned;
    onPlayerNameChange(cleaned);
  }

  function openNameEditor() {
    editNameDraft = playerName;
    editingName = true;
  }

  function submitEditedName(event: SubmitEvent) {
    event.preventDefault();
    const cleaned = sanitizeLobbyPlayerName(editNameDraft);
    if (!cleaned) return;
    editingName = false;
    onPlayerNameChange(cleaned);
  }

  async function launch(mode: "host" | "solo", explicitSaveId?: string | null) {
    if (creating) return;
    creating = true;
    localNotice = null;
    onClearError?.();
    try {
      const targetSaveId = explicitSaveId !== undefined ? explicitSaveId : selectedSaveId;
      let loaded: SavedGameEntry<Save, Meta> | null = null;
      if (targetSaveId) {
        loaded = await saveLibrary.get(targetSaveId);
        if (!loaded) {
          localNotice = "That saved game is from an incompatible version and could not be opened.";
          await refreshSaves();
          return;
        }
      }
      const chosenTitle =
        (explicitSaveId !== undefined && explicitSaveId !== selectedSaveId
          ? loaded?.summary.name
          : roomTitle.trim()) ||
        loaded?.summary.name ||
        `${sanitizeLobbyPlayerName(playerName) || "Player"}'s game`;
      const trimmedPassword = mode === "host" ? roomPassword : "";
      onCreateGame({
        title: chosenTitle,
        ...(trimmedPassword ? { password: trimmedPassword } : {}),
        save: loaded,
        mode,
      });
    } finally {
      creating = false;
    }
  }

  function startJoinListing(room: OpenRoomListing<Meta>) {
    onClearError?.();
    localNotice = null;
    if (room.locked) {
      passwordPrompt = { room: room.room, title: room.info.title, error: null };
      passwordDraft = "";
    } else {
      onJoinGame({ room: room.room });
    }
  }

  function submitJoinCode(event: SubmitEvent) {
    event.preventDefault();
    const code = normalizeRoomCode(codeInput);
    if (!code) return;
    onClearError?.();
    const listed = rooms.find((entry) => entry.room === code);
    if (listed) {
      startJoinListing(listed);
      return;
    }
    onJoinGame({ room: code });
  }

  function submitRoomPassword(event: SubmitEvent) {
    event.preventDefault();
    if (!passwordPrompt || !passwordDraft) return;
    const targetRoom = passwordPrompt.room;
    const given = passwordDraft;
    passwordPrompt = null;
    passwordDraft = "";
    onClearError?.();
    onJoinGame({ room: targetRoom, password: given });
  }

  function closePasswordPrompt() {
    passwordPrompt = null;
    passwordDraft = "";
    if (error?.code === "wrong-password") onClearError?.();
  }

  function selectSave(summary: SavedGameSummary<Meta>) {
    if (selectedSaveId === summary.id) {
      selectedSaveId = null;
      return;
    }
    selectedSaveId = summary.id;
    if (!roomTitle.trim() || saves.some((entry) => entry.name === roomTitle.trim())) {
      roomTitle = summary.name;
    }
  }

  function startRenameSave(summary: SavedGameSummary<Meta>) {
    renamingSaveId = summary.id;
    renameSaveDraft = summary.name;
    confirmDeleteId = null;
  }

  async function commitRenameSave(id: string) {
    const cleaned = renameSaveDraft.trim();
    renamingSaveId = null;
    if (!cleaned) return;
    await saveLibrary.rename(id, cleaned);
    await refreshSaves();
  }

  async function exportSave(summary: SavedGameSummary<Meta>) {
    const entry = await saveLibrary.get(summary.id);
    if (!entry) {
      localNotice = "Could not export that saved game.";
      return;
    }
    const slug = summary.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    downloadJson(`${slug || "saved-game"}.json`, JSON.stringify(entry.save));
  }

  async function deleteSave(id: string) {
    confirmDeleteId = null;
    await saveLibrary.delete(id);
    if (selectedSaveId === id) selectedSaveId = null;
    await refreshSaves();
  }

  async function onImportFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    localNotice = null;
    try {
      const baseName = file.name.replace(/\.json$/i, "").trim();
      const entry = await saveLibrary.importJson(await file.text(), baseName || undefined);
      await refreshSaves();
      selectedSaveId = entry.summary.id;
      roomTitle = entry.summary.name;
    } catch (cause) {
      localNotice =
        cause instanceof Error ? `Could not import save: ${cause.message}` : "Invalid save file.";
    }
  }

  function formatUpdated(timestamp: number): string {
    const date = new Date(timestamp);
    const sameDay = new Date().toDateString() === date.toDateString();
    return sameDay
      ? `Today, ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
      : date.toLocaleDateString([], { month: "short", day: "numeric" });
  }
</script>

<svelte:window onpointermove={onWindowPointerMove} onkeydown={onWindowKeyDown} />
<svelte:document onmouseleave={onDocumentMouseLeave} />

<div
  class="bge-lobby"
  data-testid="game-lobby"
  {@attach pingableFromComponent(SOURCE, {
    target: "lobby:screen",
    name: "Lobby",
    data: () => ({
      hasName,
      playerName,
      openRooms: rooms.length,
      lobbyPeers: peers.length,
      savedGames: saves.length,
    }),
  })}
>
  <div
    class="bge-lobby-canvas"
    class:drawable={hasName}
    class:erasing={hasName && tool === "eraser"}
    role="application"
    aria-label="Lobby background drawing canvas"
    bind:this={canvasLayer}
    onpointerdown={onCanvasPointerDown}
    onpointermove={onCanvasPointerMove}
    onpointerup={onCanvasPointerUp}
    onpointercancel={onCanvasPointerUp}
    {@attach pingableFromComponent(SOURCE, {
      target: "lobby:canvas",
      name: "Lobby background canvas",
      data: () => ({ tool, strokes: drawingLayers.reduce((n, l) => n + l.strokes.length, 0) }),
    })}
  >
    {#if background}
      <div class="bge-lobby-bg" aria-hidden="true">
        {@render background()}
      </div>
    {/if}
    {#if hasName}
      <SketchOverlay2D
        viewBox={CANVAS_VIEWBOX}
        drawings={drawingLayers}
        pings={mapPings}
        cursors={remoteCursors}
        strokeWidth={3.5}
        outlineWidth={6}
        eraserPreview={tool === "eraser" ? eraserPreview : null}
      />
    {/if}
  </div>

  {#if !hasName}
    <main class="bge-name-stage">
      <section
        class="bge-name-card"
        data-testid="lobby-name-gate"
        {@attach pingableFromComponent(SOURCE, {
          target: "lobby:name-gate",
          name: "Name gate",
          data: () => ({ inviteRoom }),
        })}
      >
        <h1>{title}</h1>
        <p class="bge-desc">{description}</p>
        {#if inviteRoom}
          <p class="bge-invite-note">
            Joining room <code>{inviteRoom}</code> once you set your name.
          </p>
        {/if}
        <form class="bge-name-form" onsubmit={submitInitialName}>
          <label class="bge-field">
            <span>Your name</span>
            <!-- svelte-ignore a11y_autofocus -->
            <input
              bind:value={nameDraft}
              autofocus
              maxlength="24"
              autocomplete="off"
              spellcheck="false"
              placeholder="How other players see you"
              data-testid="lobby-player-name-input"
            />
          </label>
          <button
            type="submit"
            class="primary"
            disabled={!sanitizeLobbyPlayerName(nameDraft)}
            data-testid="lobby-name-submit"
          >
            {inviteRoom ? "Continue to room" : "Enter lobby"}
          </button>
        </form>
      </section>
    </main>
  {:else}
    <div class="bge-lobby-shell">
      <header
        class="bge-lobby-header"
        {@attach pingableFromComponent(SOURCE, {
          target: "lobby:header",
          name: "Lobby header",
          data: () => ({ status: lobbySnap?.status ?? "offline", peers: peers.map((p) => p.name) }),
        })}
      >
        <div class="bge-brand">
          <h1>{title}</h1>
          {#if lobbySnap}
            <span class="bge-status" class:live={lobbySnap.status === "connected"}>
              <i aria-hidden="true"></i>
              {lobbySnap.status === "connected" ? "Lobby online" : lobbySnap.status}
            </span>
          {/if}
        </div>

        <div class="bge-peers" aria-label="Players in the lobby" data-testid="lobby-peers">
          <span class="bge-peers-label">In lobby</span>
          <ul class="bge-peer-list">
            {#each peers as peer (peer.id)}
              <li class="bge-peer-chip" class:self={peer.id === selfDrawId}>
                <i
                  aria-hidden="true"
                  style:background={resolveLobbyPlayerColor(peer.id)}
                ></i>
                <span>{peer.name}</span>
              </li>
            {:else}
              <li class="bge-peer-chip self">
                <i
                  aria-hidden="true"
                  style:background={resolveLobbyPlayerColor(selfDrawId)}
                ></i>
                <span>{playerName}</span>
              </li>
            {/each}
          </ul>
        </div>

        <div class="bge-identity" data-testid="lobby-self-name">
          {#if editingName}
            <form class="bge-inline-rename" onsubmit={submitEditedName}>
              <!-- svelte-ignore a11y_autofocus -->
              <input
                bind:value={editNameDraft}
                autofocus
                maxlength="24"
                autocomplete="off"
                spellcheck="false"
                aria-label="Your name"
                data-testid="lobby-rename-input"
              />
              <button type="submit" class="small primary" data-testid="lobby-rename-save">Save</button>
              <button
                type="button"
                class="small"
                onclick={() => (editingName = false)}
              >Cancel</button>
            </form>
          {:else}
            <span class="bge-self-label">
              <i aria-hidden="true" style:background={resolveLobbyPlayerColor(selfDrawId)}></i>
              <strong>{playerName}</strong>
            </span>
            <button
              type="button"
              class="small"
              onclick={openNameEditor}
              aria-label="Change your name"
              data-testid="lobby-edit-name"
            >Rename</button>
          {/if}
        </div>
      </header>

      {#if inviteRoom && !inviteDismissed}
        <div
          class="bge-invite-banner"
          role="region"
          aria-label="Room invitation"
          data-testid="lobby-invite-banner"
          {@attach pingableFromComponent(SOURCE, {
            target: "lobby:invite",
            name: "Invite banner",
            data: () => ({ inviteRoom, online: Boolean(inviteListing) }),
          })}
        >
          <div>
            <strong>Invited to room <code>{inviteRoom}</code></strong>
            {#if inviteListing}
              <span>
                — {inviteListing.info.title} ({inviteListing.info.players.join(", ")})
                {#if inviteListing.locked} · Password required{/if}
              </span>
            {:else}
              <span> — waiting for the host or enter directly</span>
            {/if}
          </div>
          <div class="bge-invite-actions">
            <button
              type="button"
              class="small primary"
              onclick={() =>
                inviteListing
                  ? startJoinListing(inviteListing)
                  : onJoinGame({ room: inviteRoom })}
              data-testid="lobby-invite-join"
            >Join {inviteRoom}</button>
            <CloseButton label="Dismiss invitation" onclick={() => (inviteDismissed = true)} />
          </div>
        </div>
      {/if}

      {#if (error && error.code !== "wrong-password") || localNotice}
        <div class="bge-alert" role="alert" data-testid="lobby-alert">
          <span>{localNotice ?? error?.message}</span>
          <CloseButton
            label="Dismiss notice"
            onclick={() => {
              localNotice = null;
              onClearError?.();
            }}
          />
        </div>
      {/if}

      <div class="bge-lobby-grid">
        <section
          class="bge-panel bge-open-panel"
          data-testid="lobby-open-games"
          {@attach pingableFromComponent(SOURCE, {
            target: "lobby:open-games",
            name: "Open games",
            data: () => ({ count: rooms.length }),
          })}
        >
          <div class="bge-panel-head">
            <h2>{uiLabels.openGames}</h2>
            <span class="bge-count">{rooms.length}</span>
          </div>

          <div class="bge-scroll-list">
            {#if rooms.length === 0}
              <p class="bge-empty">
                No open games right now. Create a game to open a table for others to join.
              </p>
            {:else}
              <ul class="bge-room-list">
                {#each rooms as room (room.room)}
                  <li
                    class="bge-room-card"
                    data-testid={`lobby-room-${room.room}`}
                    {@attach pingableFromComponent(SOURCE, {
                      target: `lobby:room:${room.room}`,
                      name: `Open room ${room.room}`,
                      data: () => ({
                        room: room.room,
                        title: room.info.title,
                        locked: room.locked,
                        players: room.info.players,
                      }),
                    })}
                  >
                    <div class="bge-room-main">
                      <div class="bge-room-top">
                        <strong>{room.info.title}</strong>
                        <code class="bge-code">{room.room}</code>
                        {#if room.locked}
                          <span class="bge-lock" aria-label="Password protected">
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                              <rect x="3" y="7" width="10" height="7" rx="1.5" />
                              <path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" />
                            </svg>
                            Locked
                          </span>
                        {/if}
                      </div>
                      <div class="bge-room-sub">
                        {#if room.info.status}
                          <span>{room.info.status}</span>
                        {/if}
                        {#if roomMeta}
                          {@render roomMeta(room)}
                        {/if}
                      </div>
                      <div
                        class="bge-room-players"
                        data-testid={`lobby-room-players-${room.room}`}
                      >
                        <span class="bge-players-text">
                          {room.info.players.join(", ")}
                        </span>
                        {#if room.info.maxPlayers}
                          <span class="bge-cap">
                            {room.info.players.length}/{room.info.maxPlayers}
                          </span>
                        {/if}
                      </div>
                    </div>
                    <button
                      type="button"
                      class="primary"
                      onclick={() => startJoinListing(room)}
                      data-testid={`lobby-join-${room.room}`}
                    >Join</button>
                  </li>
                {/each}
              </ul>
            {/if}
          </div>

          <form class="bge-code-join" onsubmit={submitJoinCode}>
            <input
              bind:value={codeInput}
              maxlength="16"
              autocomplete="off"
              spellcheck="false"
              placeholder="Join by room code"
              aria-label="Room code"
              data-testid="join-code-input"
            />
            <button
              type="submit"
              disabled={!normalizeRoomCode(codeInput)}
              data-testid="join-code-submit"
            >Join</button>
          </form>
        </section>

        <div class="bge-right-col">
          <section
            class="bge-panel bge-create-panel"
            data-testid="lobby-create-card"
            {@attach pingableFromComponent(SOURCE, {
              target: "lobby:create",
              name: "Create game",
              data: () => ({ fromSave: selectedSave?.id ?? null }),
            })}
          >
            <div class="bge-panel-head">
              <h2>Start a game</h2>
              <button
                type="button"
                class="small"
                onclick={() => importInput?.click()}
                data-testid="lobby-import-save"
              >Import save…</button>
              <input
                bind:this={importInput}
                type="file"
                accept="application/json"
                hidden
                onchange={onImportFile}
              />
            </div>

            {#if selectedSave}
              <div class="bge-source-chip" data-testid="lobby-selected-save">
                <div class="bge-source-copy">
                  <span>From save</span>
                  <strong>{selectedSave.name}</strong>
                  <small>{selectedSave.subtitle}</small>
                </div>
                <button
                  type="button"
                  class="small"
                  onclick={() => (selectedSaveId = null)}
                  data-testid="lobby-clear-save"
                >New instead</button>
              </div>
            {:else}
              <p class="bge-source-note">
                Starting a fresh {uiLabels.newGame}, or pick a saved game below to continue it.
              </p>
            {/if}

            <div class="bge-create-fields">
              <label class="bge-field">
                <span>Table name</span>
                <input
                  bind:value={roomTitle}
                  maxlength="64"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder={defaultRoomTitle}
                  data-testid="create-room-title"
                />
              </label>
              <label class="bge-field">
                <span>Password <small>(optional)</small></span>
                <input
                  bind:value={roomPassword}
                  class="masked"
                  maxlength="64"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="Open to anyone"
                  data-testid="create-room-password"
                />
              </label>
            </div>

            <div class="bge-create-actions">
              <button
                type="button"
                class="primary"
                disabled={creating}
                onclick={() => void launch("host")}
                data-testid="create-online-game"
              >
                {selectedSave ? "Host saved game" : uiLabels.createOnline}
              </button>
              {#if allowSolo}
                <button
                  type="button"
                  disabled={creating}
                  onclick={() => void launch("solo")}
                  data-testid="create-solo-game"
                >
                  {selectedSave ? "Play save solo" : uiLabels.playSolo}
                </button>
              {/if}
            </div>
          </section>

          <section
            class="bge-panel bge-saves-panel"
            data-testid="lobby-saved-games"
            {@attach pingableFromComponent(SOURCE, {
              target: "lobby:saved-games",
              name: "Saved games",
              data: () => ({ count: saves.length }),
            })}
          >
            <div class="bge-panel-head">
              <h2>{uiLabels.savedGames}</h2>
              <span class="bge-count">{saves.length}</span>
            </div>

            <div class="bge-scroll-list">
              {#if savesLoading}
                <p class="bge-empty">Loading saved games…</p>
              {:else if saves.length === 0}
                <p class="bge-empty">
                  Games you host, join, or play solo are stored automatically in this browser.
                </p>
              {:else}
                <ul class="bge-save-list">
                  {#each saves as save (save.id)}
                    <li
                      class="bge-save-card"
                      class:selected={selectedSaveId === save.id}
                      data-testid={`lobby-save-${save.id}`}
                      {@attach pingableFromComponent(SOURCE, {
                        target: `lobby:save:${save.id}`,
                        name: `Saved game ${save.name}`,
                        data: () => ({
                          id: save.id,
                          name: save.name,
                          subtitle: save.subtitle,
                          players: save.players,
                        }),
                      })}
                    >
                      {#if renamingSaveId === save.id}
                        <form
                          class="bge-save-rename"
                          onsubmit={(event) => {
                            event.preventDefault();
                            void commitRenameSave(save.id);
                          }}
                        >
                          <!-- svelte-ignore a11y_autofocus -->
                          <input
                            bind:value={renameSaveDraft}
                            autofocus
                            maxlength="64"
                            aria-label="Saved game name"
                            data-testid="save-rename-input"
                          />
                          <button type="submit" class="small primary">Save</button>
                          <button
                            type="button"
                            class="small"
                            onclick={() => (renamingSaveId = null)}
                          >Cancel</button>
                        </form>
                      {:else}
                        <button
                          type="button"
                          class="bge-save-select"
                          aria-pressed={selectedSaveId === save.id}
                          onclick={() => selectSave(save)}
                          data-testid={`lobby-save-select-${save.id}`}
                        >
                          <span class="bge-save-title">
                            <strong>{save.name}</strong>
                            <small>{formatUpdated(save.updatedAt)}</small>
                          </span>
                          <span class="bge-save-sub">
                            {save.subtitle}
                            {#if saveMeta}
                              {@render saveMeta(save)}
                            {/if}
                          </span>
                          {#if save.players.length > 0}
                            <span class="bge-save-players">{save.players.join(", ")}</span>
                          {/if}
                        </button>
                        <div class="bge-save-actions">
                          {#if confirmDeleteId === save.id}
                            <button
                              type="button"
                              class="small danger"
                              onclick={() => void deleteSave(save.id)}
                              data-testid={`lobby-save-confirm-delete-${save.id}`}
                            >Confirm</button>
                            <button
                              type="button"
                              class="small"
                              onclick={() => (confirmDeleteId = null)}
                            >Cancel</button>
                          {:else}
                            <button
                              type="button"
                              class="small primary"
                              disabled={creating}
                              onclick={() => void launch("host", save.id)}
                              data-testid={`lobby-save-host-${save.id}`}
                            >Host</button>
                            <button
                              type="button"
                              class="small"
                              onclick={() => startRenameSave(save)}
                              aria-label={`Rename ${save.name}`}
                            >Rename</button>
                            <button
                              type="button"
                              class="small"
                              onclick={() => void exportSave(save)}
                              aria-label={`Export ${save.name}`}
                            >Export</button>
                            <button
                              type="button"
                              class="small danger"
                              onclick={() => (confirmDeleteId = save.id)}
                              aria-label={`Delete ${save.name}`}
                              data-testid={`lobby-save-delete-${save.id}`}
                            >Delete</button>
                          {/if}
                        </div>
                      {/if}
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          </section>
        </div>
      </div>

      <footer class="bge-lobby-footer">
        <div class="bge-footer-extra">
          {#if footer}
            {@render footer()}
          {/if}
        </div>
        <div
          class="bge-draw-bar"
          role="toolbar"
          aria-label="Background drawing tools"
          data-testid="lobby-draw-tools"
          {@attach pingableFromComponent(SOURCE, {
            target: "lobby:draw-tools",
            name: "Lobby drawing tools",
            data: () => ({ tool, hasOwnDrawings, hasDrawings }),
          })}
        >
          <span class="bge-draw-hint">Drag background to draw</span>
          <button
            type="button"
            class="small"
            class:active={tool === "pen"}
            aria-pressed={tool === "pen"}
            onclick={() => {
              tool = "pen";
              eraserPreview = null;
            }}
            data-testid="lobby-tool-pen"
          >Pen</button>
          <button
            type="button"
            class="small"
            class:active={tool === "eraser"}
            aria-pressed={tool === "eraser"}
            disabled={!hasDrawings}
            onclick={() => (tool = tool === "eraser" ? "pen" : "eraser")}
            data-testid="lobby-tool-eraser"
          >Eraser</button>
          {#if hasOwnDrawings}
            <button
              type="button"
              class="small danger"
              onclick={clearMyDrawings}
              data-testid="lobby-draw-clear"
            >Clear mine</button>
          {/if}
        </div>
      </footer>
    </div>
  {/if}

  {#if passwordPrompt}
    <Scrim label="Enter room password" kind="high" clickaway onclose={closePasswordPrompt}>
      <section
        class="bge-pw-modal"
        data-testid="room-password-modal"
        {@attach pingableFromComponent(SOURCE, {
          target: "lobby:password-dialog",
          name: "Room password dialog",
          data: () => ({ room: passwordPrompt?.room }),
        })}
      >
        <header>
          <div>
            <h2>Password required</h2>
            <p>{passwordPrompt.title} <code>{passwordPrompt.room}</code></p>
          </div>
          <CloseButton label="Cancel" onclick={closePasswordPrompt} />
        </header>
        <form onsubmit={submitRoomPassword}>
          <label class="bge-field">
            <span>Room password</span>
            <!-- svelte-ignore a11y_autofocus -->
            <input
              bind:value={passwordDraft}
              class="masked"
              autofocus
              autocomplete="off"
              spellcheck="false"
              placeholder="Enter password"
              data-testid="room-password-input"
            />
          </label>
          {#if passwordPrompt.error}
            <p class="bge-pw-error" role="alert" data-testid="room-password-error">
              {passwordPrompt.error}
            </p>
          {/if}
          <div class="bge-pw-actions">
            <button type="button" onclick={closePasswordPrompt}>Cancel</button>
            <button
              type="submit"
              class="primary"
              disabled={!passwordDraft}
              data-testid="room-password-submit"
            >Join room</button>
          </div>
        </form>
      </section>
    </Scrim>
  {/if}
</div>

<style>
  .bge-lobby {
    position: fixed;
    inset: 0;
    background:
      radial-gradient(ellipse 65% 58% at 50% 48%, rgb(255 226 170 / 0.065), transparent 72%),
      var(--surface-desk, var(--table, #14120e));
    color: var(--ink-primary, var(--ink, #e7dcc6));
    font-family: var(--font-ui, ui-sans-serif, system-ui, sans-serif);
    overflow: hidden;
    user-select: none;
  }

  .bge-lobby-canvas {
    position: fixed;
    inset: 0;
    z-index: 0;
    touch-action: none;
  }

  .bge-lobby-canvas.drawable {
    cursor: crosshair;
  }

  .bge-lobby-canvas.erasing {
    cursor: cell;
  }

  .bge-lobby-bg {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  /* Name gate (first visit) */
  .bge-name-stage {
    position: relative;
    z-index: 2;
    display: grid;
    place-items: center;
    height: 100%;
    padding: 1.5rem;
    pointer-events: none;
  }

  .bge-name-card {
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    width: min(26rem, 92vw);
    padding: 1.8rem 2rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.28)));
    border-radius: 4px;
    background: rgb(22 19 15 / 0.94);
    box-shadow: 0 1.8rem 4.5rem rgb(0 0 0 / 0.65);
    user-select: text;
  }

  .bge-name-card h1 {
    margin: 0;
    font-family: var(--font-display, Georgia, serif);
    font-size: 3.6rem;
    font-weight: 400;
    line-height: 0.92;
    letter-spacing: -0.01em;
  }

  .bge-desc {
    margin: 0;
    color: var(--ink-muted, var(--muted, #a79c88));
    font-size: 0.95rem;
    line-height: 1.45;
  }

  .bge-invite-note {
    margin: 0;
    padding: 0.45rem 0.65rem;
    border: 1px solid rgb(220 207 178 / 0.26);
    border-radius: 3px;
    background: rgb(220 207 178 / 0.08);
    font-size: 0.88rem;
  }

  .bge-name-form {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    margin-top: 0.2rem;
  }

  /* Main lobby workspace: pointer-events none on shell so empty areas stay drawable */
  .bge-lobby-shell {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-rows: auto auto auto minmax(0, 1fr) auto;
    gap: 0.75rem;
    height: 100%;
    padding: 0.85rem 1.25rem 0.8rem;
    pointer-events: none;
  }

  .bge-lobby-header {
    pointer-events: auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.55rem 0.9rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    border-radius: 4px;
    background: rgb(22 19 15 / 0.92);
    box-shadow: 0 0.6rem 1.8rem rgb(0 0 0 / 0.42);
    user-select: text;
  }

  .bge-brand {
    display: flex;
    align-items: baseline;
    gap: 0.8rem;
    flex: none;
  }

  .bge-brand h1 {
    margin: 0;
    font-family: var(--font-display, Georgia, serif);
    font-size: 1.85rem;
    font-weight: 400;
    line-height: 1;
  }

  .bge-status {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.78rem;
  }

  .bge-status i {
    width: 0.45rem;
    height: 0.45rem;
    border-radius: 50%;
    background: var(--signal-warning, var(--warn, #d6a549));
  }

  .bge-status.live {
    color: var(--signal-positive, var(--good, #8db59c));
  }

  .bge-status.live i {
    background: currentColor;
  }

  .bge-peers {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
    flex: 1;
    overflow: hidden;
  }

  .bge-peers-label {
    flex: none;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .bge-peer-list {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .bge-peer-chip {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.18rem 0.52rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    border-radius: 999px;
    background: rgb(231 220 198 / 0.05);
    font-size: 0.8rem;
    line-height: 1.25;
  }

  .bge-peer-chip.self {
    border-color: var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.35)));
  }

  .bge-peer-chip i,
  .bge-self-label i {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    flex: none;
  }

  .bge-identity {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex: none;
  }

  .bge-self-label {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.88rem;
  }

  .bge-inline-rename {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .bge-inline-rename input {
    width: 10rem;
    padding: 0.22rem 0.45rem;
    font-size: 0.86rem;
  }

  .bge-invite-banner,
  .bge-alert {
    pointer-events: auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.8rem;
    width: min(64rem, 100%);
    margin: 0 auto;
    padding: 0.5rem 0.85rem;
    border-radius: 4px;
    font-size: 0.88rem;
    user-select: text;
  }

  .bge-invite-banner {
    border: 1px solid rgb(220 207 178 / 0.38);
    background: rgb(32 27 20 / 0.94);
  }

  .bge-invite-actions {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .bge-alert {
    border: 1px solid var(--signal-danger, var(--danger, #cf5b3e));
    background: rgb(44 20 15 / 0.95);
    color: #f6d7cf;
  }

  .bge-lobby-grid {
    grid-row: 4;
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 1.1rem;
    width: min(66rem, 100%);
    min-height: 0;
    margin: 0 auto;
    align-self: stretch;
    padding: 0.25rem 0;
  }

  .bge-right-col {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
    min-height: 0;
  }

  .bge-panel {
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    min-height: 0;
    padding: 0.95rem 1.1rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.18)));
    border-radius: 4px;
    background: rgb(22 19 15 / 0.91);
    box-shadow: 0 1rem 2.8rem rgb(0 0 0 / 0.5);
    user-select: text;
  }

  .bge-open-panel,
  .bge-saves-panel {
    flex: 1 1 0;
    min-height: 0;
  }

  .bge-create-panel {
    flex: none;
  }

  .bge-panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
  }

  .bge-panel-head h2 {
    margin: 0;
    font-family: var(--font-display, Georgia, serif);
    font-size: 1.4rem;
    font-weight: 400;
    line-height: 1.05;
  }

  .bge-count {
    padding: 0.1rem 0.45rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.18)));
    border-radius: 999px;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.76rem;
    font-variant-numeric: tabular-nums;
  }

  .bge-scroll-list {
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    padding-right: 0.15rem;
  }

  .bge-empty {
    margin: 0;
    padding: 1.1rem 0.85rem;
    border: 1px dashed var(--border-subtle, var(--line, rgb(231 220 198 / 0.18)));
    border-radius: 3px;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.88rem;
    line-height: 1.45;
    text-align: center;
  }

  .bge-room-list,
  .bge-save-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .bge-room-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.8rem;
    padding: 0.65rem 0.78rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    border-radius: 3px;
    background: rgb(231 220 198 / 0.035);
    transition: border-color 150ms ease;
  }

  .bge-room-card:hover {
    border-color: var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.34)));
  }

  .bge-room-main {
    display: flex;
    flex-direction: column;
    gap: 0.24rem;
    min-width: 0;
  }

  .bge-room-top {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }

  .bge-room-top strong {
    font-size: 0.98rem;
    font-weight: 600;
  }

  .bge-code {
    padding: 0.08rem 0.35rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.2)));
    border-radius: 2px;
    background: rgb(10 8 6 / 0.45);
    color: var(--surface-paper, var(--paper, #dccfb2));
    font-size: 0.74rem;
    letter-spacing: 0.06em;
  }

  .bge-lock {
    display: inline-flex;
    align-items: center;
    gap: 0.22rem;
    padding: 0.08rem 0.4rem;
    border: 1px solid rgb(214 165 73 / 0.4);
    border-radius: 2px;
    background: rgb(214 165 73 / 0.12);
    color: var(--signal-warning, var(--warn, #d6a549));
    font-size: 0.72rem;
  }

  .bge-lock svg {
    width: 0.72rem;
    height: 0.72rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
  }

  .bge-room-sub {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.8rem;
  }

  .bge-room-players {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.82rem;
  }

  .bge-players-text {
    color: var(--ink-primary, var(--ink, #e7dcc6));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bge-cap {
    flex: none;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.76rem;
    font-variant-numeric: tabular-nums;
  }

  .bge-code-join {
    display: flex;
    gap: 0.45rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.14)));
  }

  .bge-code-join input {
    flex: 1;
    min-width: 0;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  /* Create panel */
  .bge-source-note {
    margin: 0;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.84rem;
  }

  .bge-source-chip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.45rem 0.65rem;
    border: 1px solid rgb(220 207 178 / 0.42);
    border-radius: 3px;
    background: rgb(220 207 178 / 0.09);
  }

  .bge-source-copy {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    min-width: 0;
    flex-wrap: wrap;
    font-size: 0.84rem;
  }

  .bge-source-copy span {
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .bge-source-copy small {
    color: var(--ink-muted, var(--muted, #978c79));
  }

  .bge-create-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.65rem;
  }

  .bge-field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.82rem;
  }

  .bge-field span {
    color: var(--ink-muted, var(--muted, #a79c88));
  }

  .bge-field small {
    opacity: 0.75;
  }

  .bge-create-actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  /* Saved games */
  .bge-save-card {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.58rem 0.7rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.14)));
    border-radius: 3px;
    background: rgb(231 220 198 / 0.03);
    transition: border-color 150ms ease, background 150ms ease;
  }

  .bge-save-card.selected {
    border-color: var(--surface-paper, var(--paper, #dccfb2));
    background: rgb(220 207 178 / 0.1);
  }

  .bge-save-select {
    display: flex;
    flex-direction: column;
    gap: 0.18rem;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
  }

  .bge-save-select:hover {
    background: none;
    border-color: transparent;
  }

  .bge-save-title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.6rem;
    width: 100%;
  }

  .bge-save-title strong {
    font-size: 0.94rem;
    font-weight: 600;
  }

  .bge-save-title small {
    flex: none;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.76rem;
  }

  .bge-save-sub {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--ink-muted, var(--muted, #a79c88));
    font-size: 0.8rem;
  }

  .bge-save-players {
    color: var(--ink-primary, var(--ink, #e7dcc6));
    font-size: 0.78rem;
    opacity: 0.85;
  }

  .bge-save-actions {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .bge-save-rename {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .bge-save-rename input {
    flex: 1;
    min-width: 0;
  }

  /* Footer & background drawing dock */
  .bge-lobby-footer {
    grid-row: 5;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .bge-footer-extra {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .bge-draw-bar {
    pointer-events: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.32rem 0.55rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    border-radius: 4px;
    background: rgb(22 19 15 / 0.9);
  }

  .bge-draw-hint {
    margin-right: 0.25rem;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.76rem;
  }

  /* Password modal */
  .bge-pw-modal {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    width: min(24rem, 92vw);
    padding: 1.25rem 1.4rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.28)));
    border-radius: 4px;
    background: var(--surface-panel-solid, var(--panel-solid, #1c1915));
    box-shadow: 0 1.6rem 3.8rem rgb(0 0 0 / 0.7);
    user-select: text;
  }

  .bge-pw-modal header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.8rem;
  }

  .bge-pw-modal h2 {
    margin: 0;
    font-family: var(--font-display, Georgia, serif);
    font-size: 1.45rem;
    font-weight: 400;
  }

  .bge-pw-modal header p {
    margin: 0.2rem 0 0;
    color: var(--ink-muted, var(--muted, #978c79));
    font-size: 0.84rem;
  }

  .bge-pw-modal form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .bge-pw-error {
    margin: 0;
    color: var(--signal-danger, var(--danger, #cf5b3e));
    font-size: 0.85rem;
  }

  .bge-pw-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  /* Shared inputs & buttons */
  input {
    min-width: 0;
    padding: 0.42rem 0.58rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.22)));
    border-radius: 2px;
    background: rgb(10 8 6 / 0.65);
    color: var(--ink-primary, var(--ink, #e7dcc6));
    font: inherit;
    font-size: 0.92rem;
    transition: border-color 150ms ease;
  }

  input:focus {
    outline: none;
    border-color: var(--surface-paper, var(--paper, #dccfb2));
  }

  input::placeholder {
    color: rgb(180 168 148 / 0.6);
  }

  /* Masked with CSS rather than type="password", so browser password managers do not prompt for room codes/passphrases. */
  .masked {
    -webkit-text-security: disc;
  }

  button {
    padding: 0.45rem 0.85rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.28)));
    border-radius: 2px;
    background: transparent;
    color: var(--ink-primary, var(--ink, #e7dcc6));
    font: inherit;
    font-size: 0.88rem;
    cursor: pointer;
    transition:
      border-color 150ms ease,
      background 150ms ease,
      color 150ms ease;
  }

  button:hover:not(:disabled) {
    border-color: var(--surface-paper, var(--paper, #dccfb2));
    background: var(--wash-subtle, var(--wash, rgb(231 220 198 / 0.08)));
  }

  button:disabled {
    opacity: 0.42;
    cursor: default;
  }

  button.small {
    padding: 0.22rem 0.55rem;
    font-size: 0.78rem;
  }

  button.primary,
  button.active {
    border-color: var(--surface-paper, var(--paper, #dccfb2));
    background: var(--surface-paper, var(--paper, #dccfb2));
    color: var(--ink-paper, var(--paper-ink, #2a2017));
    font-weight: 600;
  }

  button.primary:hover:not(:disabled),
  button.active:hover:not(:disabled) {
    filter: brightness(1.06);
  }

  button.danger {
    color: var(--signal-danger, var(--danger, #cf5b3e));
    border-color: rgb(207 91 62 / 0.4);
  }

  button.danger:hover:not(:disabled) {
    border-color: var(--signal-danger, var(--danger, #cf5b3e));
    background: rgb(207 91 62 / 0.14);
  }

  @media (pointer: coarse) {
    button,
    input {
      min-height: 36px;
      touch-action: manipulation;
    }

    input {
      font-size: max(16px, 0.92rem);
    }
  }

  @media (max-width: 900px) {
    .bge-lobby-header,
    .bge-lobby-footer {
      flex-wrap: wrap;
      gap: 0.5rem 0.75rem;
    }

    .bge-peers {
      order: 3;
      flex: 1 0 100%;
    }

    .bge-create-fields {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* Keep the table list and saves side by side on large touch screens. The
     gaps still belong to the shared drawing surface behind the panels. */
  @media (max-width: 640px),
    (max-width: 900px) and (pointer: fine),
    (max-width: 900px) and (max-height: 700px) {
    .bge-lobby-shell {
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 0.75rem;
      pointer-events: auto;
    }

    .bge-lobby-grid {
      grid-template-columns: 1fr;
      flex: none;
    }

    .bge-open-panel,
    .bge-saves-panel {
      flex: none;
    }

    .bge-scroll-list {
      flex: none;
      max-height: 18rem;
    }
  }

  @media (max-width: 600px) {
    .bge-name-card {
      padding: 1.4rem 1.35rem;
    }

    .bge-name-card h1 {
      font-size: 2.8rem;
    }

    .bge-draw-hint {
      display: none;
    }
  }
</style>
