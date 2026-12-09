import { createDebugController } from "../core/debug.ts";
import type { DebugController, DebugStorage } from "../core/debug.ts";
import { parseRecording, recordStep, startRecording } from "../core/record.ts";
import type { GameRecording } from "../core/record.ts";
import {
  isSketchMsg,
  parseCursorPresence,
  SketchStore,
} from "../core/sketch.ts";
import type {
  CursorPresence,
  MapPing,
  Point2D,
  SketchMsg,
  Stroke,
  UiPing,
} from "../core/sketch.ts";
import type { StackFrame, StackTransition } from "../core/stack.ts";
import { CursorTracker } from "./cursors.ts";
import type { TrackedCursor } from "./cursors.ts";
import { scheduleIdle } from "./idle.ts";

// Structurally compatible with `@stefan.inc/game-networking`'s `Session` and `HostSession`
// without requiring it to be installed in offline-only games.
export type NetConnectionStatus = "connecting" | "connected" | "reconnecting" | "closed";

export type NetPeerInfo<PeerIdT extends string = string> = {
  readonly id: PeerIdT;
  readonly name: string;
  readonly connected: boolean;
};

export type NetErrorLike = {
  readonly code: string;
  readonly message: string;
  readonly fatal: boolean;
};

export type NetSessionEvents<Msg, Presence, State, PeerIdT extends string = string> = {
  message: (msg: Msg, from: PeerIdT) => void;
  presence: (presence: Presence, from: PeerIdT) => void;
  peers: (peers: readonly NetPeerInfo<PeerIdT>[]) => void;
  state: (state: State) => void;
  status: (status: NetConnectionStatus) => void;
  error: (error: NetErrorLike) => void;
};

export interface NetSessionLike<Msg, Presence, State = unknown, PeerIdT extends string = string> {
  readonly role: "host" | "peer";
  readonly selfId: PeerIdT;
  readonly room: string;
  readonly status: NetConnectionStatus;
  readonly peers: readonly NetPeerInfo<PeerIdT>[];
  readonly state: State | undefined;
  readonly version: number;
  send(msg: Msg, to?: PeerIdT | { except: PeerIdT }): boolean;
  sendPresence(presence: Presence): void;
  setName?(name: string): void;
  on<E extends keyof NetSessionEvents<Msg, Presence, State, PeerIdT>>(
    event: E,
    handler: NetSessionEvents<Msg, Presence, State, PeerIdT>[E],
  ): () => void;
  close(): void;
}

export interface NetHostSessionLike<
  Msg,
  Presence,
  State = unknown,
  PeerIdT extends string = string,
> extends NetSessionLike<Msg, Presence, State, PeerIdT> {
  readonly role: "host";
  setState(state: State): void;
  publish?(info: unknown): void;
}

export type TabletopWireMsg<Cmd, State> =
  | { t: "command"; command: Cmd }
  | { t: "rejected"; reason: string }
  | { t: "save-meta"; saveId: string; name: string }
  | { t: "record-ask" }
  | { t: "record"; record: GameRecording<State, Cmd> | null }
  | SketchMsg;

export function parseTabletopWireMsg<Cmd, State>(
  raw: unknown,
  isCommand: (value: unknown) => value is Cmd,
): TabletopWireMsg<Cmd, State> {
  if (!raw || typeof raw !== "object") throw new TypeError("message is not an object");
  const msg = raw as Record<string, unknown>;
  switch (msg["t"]) {
    case "command":
      if (!isCommand(msg["command"])) throw new TypeError("malformed command message");
      return msg as TabletopWireMsg<Cmd, State>;
    case "rejected":
      if (typeof msg["reason"] !== "string") throw new TypeError("malformed rejected message");
      return msg as TabletopWireMsg<Cmd, State>;
    case "save-meta":
      if (typeof msg["saveId"] !== "string" || typeof msg["name"] !== "string") {
        throw new TypeError("malformed save-meta message");
      }
      return msg as TabletopWireMsg<Cmd, State>;
    case "record-ask":
      return { t: "record-ask" };
    case "record":
      if (msg["record"] !== null && typeof msg["record"] !== "object") {
        throw new TypeError("malformed record message");
      }
      return msg as TabletopWireMsg<Cmd, State>;
    default:
      if (isSketchMsg(raw)) return raw;
      throw new TypeError(`unknown tabletop message "${String(msg["t"])}"`);
  }
}

export { parseCursorPresence };

export type TabletopSessionSnapshot<State> = {
  readonly state: State | null;
  readonly status: NetConnectionStatus;
  readonly peers: readonly NetPeerInfo[];
  readonly cursors: Readonly<Record<string, TrackedCursor>>;
  readonly drawings: Readonly<Record<string, readonly Stroke[]>>;
  readonly pings: readonly MapPing[];
  readonly uiPings: readonly UiPing[];
  readonly notice: { text: string; at: number } | null;
  readonly fatal: string | null;
  readonly errorCode: string | null;
  readonly replaced: boolean;
  readonly saveMeta: { saveId: string; name: string } | null;
};

export type TabletopSessionConfig<
  State,
  Save,
  Cmd,
  Frame extends StackFrame = StackFrame,
  Ev = unknown,
  Cue = unknown,
  PeerIdT extends string = string,
> = {
  selfId: string;
  isHost: boolean;
  net: NetSessionLike<TabletopWireMsg<Cmd, State>, CursorPresence, State, PeerIdT>;
  hostNet?: NetHostSessionLike<TabletopWireMsg<Cmd, State>, CursorPresence, State, PeerIdT>;
  initialState?: State | null;
  explain: (state: State, cmd: Cmd) => string | null;
  applyOnHost?: (
    cmd: Cmd,
    senderName: string | null,
  ) =>
    | { ok: true; state: State; transition?: StackTransition<State, Frame, Cmd, Ev, Cue> }
    | { ok: false; error: string };
  toSave: (state: State) => Save;
  loadSave?: (raw: unknown) => State;
  recordIdOf?: (state: State) => string;
  gameKeyOf?: (state: State) => string | number;
  initialRecord?: GameRecording<State, Cmd> | null;
  initialDrawings?: Record<string, Stroke[]>;
  saveMeta?: { saveId: string; name: string } | null;
  onPersistDrawings?: (drawings: Readonly<Record<string, readonly Stroke[]>>) => void;
  onPersistState?: (state: State, save: Save, meta: { saveId: string; name: string } | null) => void;
  onPersistRecord?: (record: GameRecording<State, Cmd>, state: State) => void;
  debugStorage?: DebugStorage<Save>;
  recordAskTimeoutMs?: number;
  drawingsSaveDebounceMs?: number;
  pingDurationMs?: number;
};

export type TabletopSession<
  State,
  Save,
  Cmd,
  Frame extends StackFrame = StackFrame,
  Ev = unknown,
  Cue = unknown,
> = {
  readonly selfId: string;
  readonly isHost: boolean;
  readonly snapshot: TabletopSessionSnapshot<State>;
  readonly record: GameRecording<State, Cmd> | null;
  readonly sketch: SketchStore;
  readonly cursors: CursorTracker;
  subscribe: (listener: (snapshot: TabletopSessionSnapshot<State>) => void) => () => void;
  explain: (cmd: Cmd) => string | null;
  send: (cmd: Cmd) => string | null;
  pointer: (presence: CursorPresence) => void;
  stroke: (id: string, point: Point2D) => void;
  redraw: (player: string, strokes: Stroke[]) => void;
  clearMyDrawings: () => void;
  ping: (point: Point2D) => void;
  pingUi: (targets: readonly string[]) => void;
  save: () => Save | null;
  exportSave: () => string;
  exportRecord: () => Promise<string | null>;
  importSave: (raw: unknown) => void;
  debugApi: () => DebugController<State, Save, Cmd, Frame, Ev, Cue>;
  close: () => void;
};

// Bridges game rules, `@stefan.inc/game-networking`, live map sketches/pings, remote cursors, recordings, and DEBUG.
export function createTabletopSession<
  State,
  Save,
  Cmd,
  Frame extends StackFrame = StackFrame,
  Ev = unknown,
  Cue = unknown,
  PeerIdT extends string = string,
>(
  config: TabletopSessionConfig<State, Save, Cmd, Frame, Ev, Cue, PeerIdT>,
): TabletopSession<State, Save, Cmd, Frame, Ev, Cue> {
  const drawingsDebounceMs = config.drawingsSaveDebounceMs ?? 1000;
  const recordAskTimeoutMs = config.recordAskTimeoutMs ?? 30_000;

  let currentState: State | null = config.initialState ?? null;
  let status: NetConnectionStatus = config.net.status;
  let peers: readonly NetPeerInfo[] = [];
  let notice: { text: string; at: number } | null = null;
  let fatal: string | null = null;
  let errorCode: string | null = null;
  let replaced = false;
  let saveMeta: { saveId: string; name: string } | null = config.saveMeta ?? null;
  let record: GameRecording<State, Cmd> | null = config.initialRecord ?? null;
  let recordAsks: ((json: string | null) => void)[] = [];
  let drawingsTimer: ReturnType<typeof setTimeout> | null = null;
  let cancelDrawingsIdle: (() => void) | null = null;
  const listeners = new Set<(snap: TabletopSessionSnapshot<State>) => void>();

  const cursors = new CursorTracker();
  let debugCtrl: DebugController<State, Save, Cmd, Frame, Ev, Cue> | null = null;

  const buildSnapshot = (): TabletopSessionSnapshot<State> => ({
    state: currentState,
    status,
    peers,
    cursors: cursors.cursors,
    drawings: sketch.drawings,
    pings: sketch.pings,
    uiPings: sketch.uiPings,
    notice,
    fatal,
    errorCode,
    replaced,
    saveMeta,
  });

  const emit = () => {
    const snap = buildSnapshot();
    for (const listener of listeners) listener(snap);
  };

  const say = (text: string) => {
    notice = { text, at: Date.now() };
    emit();
  };

  const flushDrawingsSave = () => {
    if (drawingsTimer === null && cancelDrawingsIdle === null) return;
    if (drawingsTimer !== null) {
      clearTimeout(drawingsTimer);
      drawingsTimer = null;
    }
    cancelDrawingsIdle?.();
    cancelDrawingsIdle = null;
    config.onPersistDrawings?.(sketch.drawings);
  };

  const scheduleDrawingsSave = () => {
    if (
      !config.isHost ||
      !config.onPersistDrawings ||
      drawingsTimer !== null ||
      cancelDrawingsIdle !== null
    ) {
      return;
    }
    drawingsTimer = setTimeout(() => {
      drawingsTimer = null;
      cancelDrawingsIdle = scheduleIdle(flushDrawingsSave, { timeout: 2000, fallbackDelayMs: 0 });
    }, drawingsDebounceMs);
  };

  const sketch = new SketchStore({
    self: config.selfId,
    send: (msg) => {
      if (status === "connected") config.net.send(msg);
    },
    ...(config.pingDurationMs !== undefined ? { pingDurationMs: config.pingDurationMs } : {}),
    ...(config.isHost && config.onPersistDrawings
      ? { onDrawingsChange: scheduleDrawingsSave }
      : {}),
  });

  if (config.initialDrawings) {
    sketch.restore(config.initialDrawings);
  }

  const unsubSketch = sketch.subscribe(() => emit());
  const unsubCursors = cursors.subscribe(() => emit());

  const onPageHide = () => flushDrawingsSave();
  if (typeof addEventListener === "function" && config.isHost && config.onPersistDrawings) {
    addEventListener("pagehide", onPageHide);
  }

  const nameOf = (playerId: string): string | null =>
    peers.find((peer) => (peer.id as string) === playerId)?.name ?? null;

  const commitHostState = (
    before: State | null,
    after: State,
    meta: { command: Cmd | null; by: string | null },
  ) => {
    currentState = after;
    if (before !== null) {
      const sameGame =
        record !== null &&
        (!config.gameKeyOf || config.gameKeyOf(record.initial) === config.gameKeyOf(before));
      if (!sameGame) {
        record = startRecording<State, Cmd>(before, {
          id: config.recordIdOf?.(before) ?? `game-${Date.now()}`,
          startedAt: Date.now(),
        });
      }
      if (
        record &&
        recordStep(record, before, after, {
          at: Date.now(),
          by: meta.by,
          command: meta.command,
        })
      ) {
        config.onPersistRecord?.(record, after);
      }
    }
    config.onPersistState?.(after, config.toSave(after), saveMeta);
    if (config.hostNet && config.net.status !== "closed") {
      config.hostNet.setState(after);
    }
    emit();
  };

  const applyHostCommand = (cmd: Cmd, by: string | null): string | null => {
    if (!config.isHost || !config.applyOnHost) return "Only the host can apply commands";
    const before = currentState;
    const result = config.applyOnHost(cmd, by);
    if (!result.ok) return result.error;
    if (result.transition && debugCtrl) debugCtrl.pushTransition(result.transition);
    commitHostState(before, result.state, { command: cmd, by });
    return null;
  };

  const unsubStatus = config.net.on("status", (nextStatus) => {
    status = nextStatus;
    if (!config.isHost && status === "connected") {
      config.net.send({ t: "draw-ask" });
    }
    emit();
  });

  const unsubState = config.net.on("state", (nextState) => {
    currentState = nextState;
    if (!config.isHost) config.onPersistState?.(nextState, config.toSave(nextState), saveMeta);
    emit();
  });

  const unsubPeers = config.net.on("peers", (nextPeers) => {
    peers = nextPeers;
    const connected = new Set(
      nextPeers.filter((peer) => peer.connected).map((peer) => peer.id as string),
    );
    cursors.retain(connected);
    emit();
  });

  const unsubPresence = config.net.on("presence", (presence, from) => {
    cursors.update(from as string, presence);
  });

  const unsubError = config.net.on("error", (error) => {
    if (error.code === "replaced") replaced = true;
    if (error.fatal) {
      fatal = error.message;
      errorCode = error.code;
    } else console.warn(error.code, error.message);
    emit();
  });

  const unsubMessage = config.net.on("message", (msg, from) => {
    switch (msg.t) {
      case "draw-ask":
        if (!config.isHost) return;
        if (saveMeta) {
          config.net.send({ t: "save-meta", saveId: saveMeta.saveId, name: saveMeta.name }, from);
        }
        config.net.send({ t: "draw-clear" }, from);
        for (const entry of sketch.whole()) config.net.send(entry, from);
        return;
      case "save-meta":
        if (config.isHost) return;
        saveMeta = { saveId: msg.saveId, name: msg.name };
        if (currentState !== null) {
          config.onPersistState?.(currentState, config.toSave(currentState), saveMeta);
        }
        emit();
        return;
      case "rejected":
        say(msg.reason);
        return;
      case "record-ask":
        if (config.isHost) config.net.send({ t: "record", record }, from);
        return;
      case "record": {
        if (config.isHost) return;
        const json = msg.record ? JSON.stringify(parseRecording(msg.record)) : null;
        for (const answer of recordAsks.splice(0)) answer(json);
        return;
      }
      case "command": {
        if (!config.isHost) return;
        const reason = applyHostCommand(msg.command, nameOf(from as string));
        if (reason) config.net.send({ t: "rejected", reason }, from);
        return;
      }
      default:
        sketch.receive(msg);
        if (config.isHost) config.net.send(msg, { except: from });
    }
  });

  if (config.isHost && currentState !== null && config.hostNet) {
    config.hostNet.setState(currentState);
  } else if (!config.isHost && status === "connected") {
    config.net.send({ t: "draw-ask" });
  }

  const explain = (cmd: Cmd): string | null => {
    if (currentState === null) return "Not connected";
    return config.explain(currentState, cmd);
  };

  const send = (cmd: Cmd): string | null => {
    if (config.isHost) {
      const reason = applyHostCommand(cmd, nameOf(config.selfId));
      if (reason) say(reason);
      return reason;
    }
    if (status === "connected") {
      config.net.send({ t: "command", command: cmd });
      return null;
    }
    const reason = "Reconnecting to the host";
    say(reason);
    return reason;
  };

  const exportRecord = (): Promise<string | null> => {
    if (config.isHost) return Promise.resolve(record ? JSON.stringify(record) : null);
    if (status !== "connected") return Promise.reject(new Error("Reconnecting to the host"));
    return new Promise((resolve, reject) => {
      const answer = (json: string | null) => {
        clearTimeout(timer);
        resolve(json);
      };
      const timer = setTimeout(() => {
        recordAsks = recordAsks.filter((entry) => entry !== answer);
        reject(new Error("The host did not send the recording"));
      }, recordAskTimeoutMs);
      recordAsks.push(answer);
      config.net.send({ t: "record-ask" });
    });
  };

  const importSave = (raw: unknown): void => {
    if (!config.isHost || !config.loadSave) {
      throw new Error("Only the host can import a save");
    }
    const next = config.loadSave(raw);
    record = null;
    commitHostState(null, next, { command: null, by: null });
  };

  const save = (): Save | null => (currentState === null ? null : config.toSave(currentState));

  const debugApi = (): DebugController<State, Save, Cmd, Frame, Ev, Cue> => {
    debugCtrl ??= createDebugController<State, Save, Cmd, Frame, Ev, Cue>({
      getState: () => currentState,
      getSave: save,
      loadSave: importSave,
      explain,
      send: (cmd) => {
        send(cmd);
      },
      getRecord: () => record,
      exportRecord,
      storage: config.debugStorage,
    });
    return debugCtrl;
  };

  return {
    selfId: config.selfId,
    isHost: config.isHost,
    get snapshot() {
      return buildSnapshot();
    },
    get record() {
      return record;
    },
    sketch,
    cursors,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    explain,
    send,
    pointer: (presence) => {
      if (status === "connected") config.net.sendPresence(presence);
    },
    stroke: (id, point) => sketch.stroke(id, point),
    redraw: (player, strokes) => sketch.redraw(player, strokes),
    clearMyDrawings: () => sketch.clearMine(),
    ping: (point) => sketch.ping(point),
    pingUi: (targets) => sketch.pingUi(targets),
    save,
    exportSave: () => JSON.stringify(save()),
    exportRecord,
    importSave,
    debugApi,
    close: () => {
      flushDrawingsSave();
      if (typeof removeEventListener === "function") {
        removeEventListener("pagehide", onPageHide);
      }
      unsubSketch();
      unsubCursors();
      unsubStatus();
      unsubState();
      unsubPeers();
      unsubPresence();
      unsubError();
      unsubMessage();
      cursors.dispose();
      sketch.dispose();
      config.net.close();
    },
  };
}
