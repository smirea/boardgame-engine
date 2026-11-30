import type { TrackedCursor } from "../browser/cursors.ts";
import type { NetConnectionStatus, NetPeerInfo } from "../browser/session.ts";
import type { CursorPresence, MapPing, Point2D, Stroke, UiPing } from "../core/sketch.ts";

export declare class ReplaySession<State, Save = State> {
  state: State | null;
  readonly status: NetConnectionStatus;
  readonly peers: readonly NetPeerInfo[];
  readonly cursors: Readonly<Record<string, TrackedCursor>>;
  readonly drawings: Readonly<Record<string, readonly Stroke[]>>;
  readonly pings: readonly MapPing[];
  readonly uiPings: readonly UiPing[];
  readonly notice: { text: string; at: number } | null;
  readonly fatal: string | null;
  readonly replaced: boolean;
  readonly isHost: boolean;
  readonly online: boolean;
  readonly selfId: string;
  constructor(options?: { selfId?: string; toSave?: (state: State) => Save });
  explain(): string | null;
  send(): string | null;
  pointer(presence: CursorPresence): void;
  stroke(id: string, point: Point2D): void;
  redraw(player: string, strokes: Stroke[]): void;
  clearMyDrawings(): void;
  ping(point: Point2D): void;
  pingUi(targets: readonly string[]): void;
  importSave(raw: unknown): void;
  save(): Save | null;
  exportSave(): string;
  exportRecord(): Promise<string | null>;
  close(): void;
}
