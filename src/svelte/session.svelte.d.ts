import type { TrackedCursor } from "../browser/cursors.ts";
import type {
  NetConnectionStatus,
  NetPeerInfo,
  TabletopSession,
  TabletopSessionConfig,
} from "../browser/session.ts";
import type { CursorPresence, MapPing, Point2D, Stroke, UiPing } from "../core/sketch.ts";
import type { StackFrame } from "../core/stack.ts";

export declare class SvelteTabletopSession<
  State,
  Save,
  Cmd,
  Frame extends StackFrame = StackFrame,
  Ev = unknown,
  Cue = unknown,
  PeerIdT extends string = string,
> {
  state: State | null;
  status: NetConnectionStatus;
  peers: readonly NetPeerInfo[];
  cursors: Readonly<Record<string, TrackedCursor>>;
  drawings: Readonly<Record<string, readonly Stroke[]>>;
  pings: readonly MapPing[];
  uiPings: readonly UiPing[];
  notice: { text: string; at: number } | null;
  fatal: string | null;
  errorCode: string | null;
  replaced: boolean;
  saveMeta: { saveId: string; name: string } | null;
  readonly session: TabletopSession<State, Save, Cmd, Frame, Ev, Cue>;
  constructor(config: TabletopSessionConfig<State, Save, Cmd, Frame, Ev, Cue, PeerIdT>);
  readonly selfId: string;
  readonly isHost: boolean;
  readonly online: boolean;
  explain(cmd: Cmd): string | null;
  send(cmd: Cmd): string | null;
  pointer(presence: CursorPresence): void;
  stroke(id: string, point: Point2D): void;
  redraw(player: string, strokes: Stroke[]): void;
  clearMyDrawings(): void;
  ping(point: Point2D): void;
  pingUi(targets: readonly string[]): void;
  save(): Save | null;
  exportSave(): string;
  exportRecord(): Promise<string | null>;
  importSave(raw: unknown): void;
  debugApi(): ReturnType<TabletopSession<State, Save, Cmd, Frame, Ev, Cue>["debugApi"]>;
  close(): void;
}
