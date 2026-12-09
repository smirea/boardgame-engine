import {
  capLobbyDrawings,
  DEFAULT_LOBBY_ROOM,
  parseLobbyCanvasState,
  parseLobbyRoomInfo,
  sanitizeLobbyPlayerName,
} from "../core/lobby.ts";
import type { LobbyCanvasState, OpenRoomListing } from "../core/lobby.ts";
import { parseCursorPresence, parseSketchMsg, SketchStore } from "../core/sketch.ts";
import type { CursorPresence, MapPing, Point2D, SketchMsg, Stroke } from "../core/sketch.ts";
import { CursorTracker } from "./cursors.ts";
import type { TrackedCursor } from "./cursors.ts";
import type { NetConnectionStatus, NetPeerInfo, NetSessionLike } from "./session.ts";

export type RawRoomListing = {
  readonly room: string;
  readonly host: string;
  readonly locked: boolean;
  readonly info: unknown;
};

export type LobbyTransportLike = {
  watchRooms(handler: (rooms: readonly RawRoomListing[]) => void): () => void;
};

export type LobbyRoomSessionLike = NetSessionLike<SketchMsg, CursorPresence, LobbyCanvasState> & {
  readonly role: "host" | "peer";
  setState(state: LobbyCanvasState): void;
  setName?(name: string): void;
  on(event: "role", handler: (role: "host" | "peer") => void): () => void;
};

export type LobbyClientConfig<Meta = Record<string, unknown>> = {
  selfId: string;
  name: string;
  transport: LobbyTransportLike;
  joinCanvasRoom: (options: {
    room: string;
    selfId: string;
    name: string;
    parseMsg: (raw: unknown) => SketchMsg;
    parsePresence: (raw: unknown) => CursorPresence;
    parseState: (raw: unknown) => LobbyCanvasState;
  }) => LobbyRoomSessionLike;
  lobbyRoom?: string;
  parseMeta?: (raw: unknown) => Meta | undefined;
  canvasStateDebounceMs?: number;
  pingDurationMs?: number;
};

export type LobbySnapshot<Meta = Record<string, unknown>> = {
  readonly selfId: string;
  readonly name: string;
  readonly status: NetConnectionStatus;
  readonly rooms: readonly OpenRoomListing<Meta>[];
  readonly peers: readonly NetPeerInfo[];
  readonly cursors: Readonly<Record<string, TrackedCursor>>;
  readonly drawings: Readonly<Record<string, readonly Stroke[]>>;
  readonly pings: readonly MapPing[];
};

export type LobbyClient<Meta = Record<string, unknown>> = {
  readonly snapshot: LobbySnapshot<Meta>;
  subscribe(listener: (snapshot: LobbySnapshot<Meta>) => void): () => void;
  setName(name: string): void;
  pointer(presence: CursorPresence): void;
  stroke(id: string, point: Point2D): void;
  redraw(player: string, strokes: Stroke[]): void;
  clearMyDrawings(): void;
  ping(point: Point2D): void;
  flush(): void;
  close(): void;
};

/**
 * Coordinates the open multiplayer lobby with zero server storage:
 * 1. Watches all published game rooms via `transport.watchRooms`.
 * 2. Joins an elected-host P2P lobby room (`__lobby__`) so everyone in the lobby sees each other's
 *    names, live cursors, pings, and collaborative background drawings — disconnecting completely
 *    once the player creates or joins a game.
 */
export function createLobbyClient<Meta = Record<string, unknown>>(
  config: LobbyClientConfig<Meta>,
): LobbyClient<Meta> {
  const lobbyRoom = config.lobbyRoom ?? DEFAULT_LOBBY_ROOM;
  const stateDebounceMs = config.canvasStateDebounceMs ?? 250;

  let currentName = sanitizeLobbyPlayerName(config.name) || "Player";
  let rooms: OpenRoomListing<Meta>[] = [];
  let status: NetConnectionStatus = "connecting";
  let peers: readonly NetPeerInfo[] = [{ id: config.selfId, name: currentName, connected: true }];
  let closed = false;
  let stateSynced = false;
  let syncTimer: ReturnType<typeof setTimeout> | null = null;

  const listeners = new Set<(snap: LobbySnapshot<Meta>) => void>();
  const cursors = new CursorTracker();

  const buildSnapshot = (): LobbySnapshot<Meta> => ({
    selfId: config.selfId,
    name: currentName,
    status,
    rooms,
    peers,
    cursors: cursors.cursors,
    drawings: sketch.drawings,
    pings: sketch.pings,
  });

  const emit = () => {
    const snap = buildSnapshot();
    for (const listener of listeners) listener(snap);
  };

  let roomSession: LobbyRoomSessionLike | null = null;

  const commitCanvasState = () => {
    if (syncTimer !== null) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (closed || !roomSession || roomSession.role !== "host" || roomSession.status === "closed") {
      return;
    }
    const capped = capLobbyDrawings(sketch.drawings);
    roomSession.setState({ drawings: capped });
  };

  const scheduleCanvasState = () => {
    if (closed || !roomSession || roomSession.role !== "host") return;
    if (syncTimer !== null) return;
    syncTimer = setTimeout(commitCanvasState, stateDebounceMs);
  };

  const sketch = new SketchStore({
    self: config.selfId,
    send: (msg) => {
      if (roomSession && status === "connected") roomSession.send(msg);
    },
    ...(config.pingDurationMs !== undefined ? { pingDurationMs: config.pingDurationMs } : {}),
    onDrawingsChange: () => {
      if (roomSession?.role === "host") scheduleCanvasState();
    },
  });

  const unsubSketch = sketch.subscribe(() => emit());
  const unsubCursors = cursors.subscribe(() => emit());

  const stopWatching = config.transport.watchRooms((rawRooms) => {
    const parsed: OpenRoomListing<Meta>[] = [];
    for (const entry of rawRooms) {
      if (entry.room === lobbyRoom) continue;
      const info = parseLobbyRoomInfo<Meta>(entry.info, config.parseMeta);
      if (!info) continue;
      parsed.push({
        room: entry.room,
        host: entry.host,
        locked: Boolean(entry.locked),
        info,
      });
    }
    rooms = parsed;
    emit();
  });

  roomSession = config.joinCanvasRoom({
    room: lobbyRoom,
    selfId: config.selfId,
    name: currentName,
    parseMsg: parseSketchMsg,
    parsePresence: parseCursorPresence,
    parseState: parseLobbyCanvasState,
  });
  status = roomSession.status;

  const unsubStatus = roomSession.on("status", (next) => {
    status = next;
    if (next !== "connected") stateSynced = false;
    else if (roomSession?.role === "peer") roomSession.send({ t: "draw-ask" });
    emit();
  });

  const unsubRole = roomSession.on("role", (role) => {
    if (role === "host") {
      const existing = roomSession?.state;
      if (existing && !stateSynced) {
        sketch.restore(existing.drawings as Record<string, Stroke[]>);
        stateSynced = true;
      }
      commitCanvasState();
    } else {
      stateSynced = false;
    }
    emit();
  });

  const unsubState = roomSession.on("state", (state) => {
    if (roomSession?.role === "peer" && !stateSynced) {
      sketch.restore(state.drawings as Record<string, Stroke[]>);
      stateSynced = true;
    } else if (roomSession?.role === "host") {
      // Adopted a newer canvas state from a peer during host failover.
      sketch.restore(state.drawings as Record<string, Stroke[]>);
      stateSynced = true;
    }
    emit();
  });

  const unsubPeers = roomSession.on("peers", (nextPeers) => {
    peers = nextPeers.filter((peer) => peer.connected);
    const connected = new Set(peers.map((peer) => peer.id));
    cursors.retain(connected);
    emit();
  });

  const unsubPresence = roomSession.on("presence", (presence, from) => {
    cursors.update(from, presence);
  });

  const unsubMessage = roomSession.on("message", (msg, from) => {
    if (msg.t === "draw-ask") {
      if (roomSession?.role !== "host") return;
      roomSession.send({ t: "draw-clear" }, from);
      for (const entry of sketch.whole()) roomSession.send(entry, from);
      return;
    }
    sketch.receive(msg);
    if (roomSession?.role === "host") {
      roomSession.send(msg, { except: from });
      if (msg.t === "stroke" || msg.t === "strokes" || msg.t === "draw-clear") {
        scheduleCanvasState();
      }
    }
  });

  const unsubError = roomSession.on("error", (error) => {
    if (error.code !== "no-host") console.warn(`[lobby] ${error.code}: ${error.message}`);
  });

  return {
    get snapshot() {
      return buildSnapshot();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setName(name) {
      const cleaned = sanitizeLobbyPlayerName(name);
      if (!cleaned || cleaned === currentName) return;
      currentName = cleaned;
      if (roomSession && roomSession.status !== "closed") {
        roomSession.setName?.(cleaned);
      }
      peers = peers.map((peer) =>
        peer.id === config.selfId ? { ...peer, name: cleaned } : peer,
      );
      emit();
    },
    pointer(presence) {
      if (roomSession && status === "connected") roomSession.sendPresence(presence);
    },
    stroke(id, point) {
      sketch.stroke(id, point);
    },
    redraw(player, strokes) {
      sketch.redraw(player, strokes);
    },
    clearMyDrawings() {
      sketch.clearMine();
    },
    ping(point) {
      sketch.ping(point);
    },
    flush() {
      sketch.flush();
      commitCanvasState();
    },
    close() {
      if (closed) return;
      closed = true;
      if (syncTimer !== null) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      stopWatching();
      unsubStatus();
      unsubRole();
      unsubState();
      unsubPeers();
      unsubPresence();
      unsubMessage();
      unsubError();
      unsubSketch();
      unsubCursors();
      cursors.dispose();
      sketch.dispose();
      roomSession?.close();
      roomSession = null;
    },
  };
}
