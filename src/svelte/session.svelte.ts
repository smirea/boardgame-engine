import type { TrackedCursor } from "../browser/cursors.ts";
import { createTabletopSession } from "../browser/session.ts";
import type {
  NetConnectionStatus,
  NetPeerInfo,
  TabletopSession,
  TabletopSessionConfig,
} from "../browser/session.ts";
import type { CursorPresence, MapPing, Point2D, Stroke, UiPing } from "../core/sketch.ts";
import type { StackFrame } from "../core/stack.ts";

export class SvelteTabletopSession<
  State,
  Save,
  Cmd,
  Frame extends StackFrame = StackFrame,
  Ev = unknown,
  Cue = unknown,
  PeerIdT extends string = string,
> {
  state = $state.raw<State | null>(null);
  status = $state<NetConnectionStatus>("connecting");
  peers = $state.raw<readonly NetPeerInfo[]>([]);
  cursors = $state.raw<Readonly<Record<string, TrackedCursor>>>({});
  drawings = $state.raw<Readonly<Record<string, readonly Stroke[]>>>({});
  pings = $state.raw<readonly MapPing[]>([]);
  uiPings = $state.raw<readonly UiPing[]>([]);
  notice = $state<{ text: string; at: number } | null>(null);
  fatal = $state<string | null>(null);
  replaced = $state(false);

  readonly session: TabletopSession<State, Save, Cmd, Frame, Ev, Cue>;
  readonly #unsub: () => void;

  constructor(config: TabletopSessionConfig<State, Save, Cmd, Frame, Ev, Cue, PeerIdT>) {
    this.session = createTabletopSession(config);
    this.#sync();
    this.#unsub = this.session.subscribe(() => this.#sync());
  }

  #sync(): void {
    const snap = this.session.snapshot;
    this.state = snap.state;
    this.status = snap.status;
    this.peers = snap.peers;
    this.cursors = snap.cursors;
    this.drawings = snap.drawings;
    this.pings = snap.pings;
    this.uiPings = snap.uiPings;
    this.notice = snap.notice;
    this.fatal = snap.fatal;
    this.replaced = snap.replaced;
  }

  get selfId(): string {
    return this.session.selfId;
  }

  get isHost(): boolean {
    return this.session.isHost;
  }

  get online(): boolean {
    return this.status === "connected";
  }

  explain(cmd: Cmd): string | null {
    return this.session.explain(cmd);
  }

  send(cmd: Cmd): string | null {
    return this.session.send(cmd);
  }

  pointer(presence: CursorPresence): void {
    this.session.pointer(presence);
  }

  stroke(id: string, point: Point2D): void {
    this.session.stroke(id, point);
  }

  redraw(player: string, strokes: Stroke[]): void {
    this.session.redraw(player, strokes);
  }

  clearMyDrawings(): void {
    this.session.clearMyDrawings();
  }

  ping(point: Point2D): void {
    this.session.ping(point);
  }

  pingUi(targets: readonly string[]): void {
    this.session.pingUi(targets);
  }

  save(): Save | null {
    return this.session.save();
  }

  exportSave(): string {
    return this.session.exportSave();
  }

  exportRecord(): Promise<string | null> {
    return this.session.exportRecord();
  }

  importSave(raw: unknown): void {
    this.session.importSave(raw);
  }

  debugApi() {
    return this.session.debugApi();
  }

  close(): void {
    this.#unsub();
    this.session.close();
  }
}
