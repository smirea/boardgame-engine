import type { TrackedCursor } from "../browser/cursors.ts";
import type { NetConnectionStatus, NetPeerInfo } from "../browser/session.ts";
import type { CursorPresence, MapPing, Point2D, Stroke, UiPing } from "../core/sketch.ts";

// Read-only reactive session stub so a live game screen can render any frame of a recording unchanged.
export class ReplaySession<State, Save = State> {
  state = $state.raw<State | null>(null);
  readonly status: NetConnectionStatus = "connected";
  readonly peers: readonly NetPeerInfo[] = [];
  readonly cursors: Readonly<Record<string, TrackedCursor>> = {};
  readonly drawings: Readonly<Record<string, readonly Stroke[]>> = {};
  readonly pings: readonly MapPing[] = [];
  readonly uiPings: readonly UiPing[] = [];
  readonly notice: { text: string; at: number } | null = null;
  readonly fatal: string | null = null;
  readonly replaced = false;
  readonly isHost = false;
  readonly online = true;
  readonly selfId: string;
  readonly #toSave: ((state: State) => Save) | undefined;

  constructor(options?: { selfId?: string; toSave?: (state: State) => Save }) {
    this.selfId = options?.selfId ?? "";
    this.#toSave = options?.toSave;
  }

  explain(): string | null {
    return "Replay mode is read-only";
  }

  send(): string | null {
    return "Replay mode is read-only";
  }

  pointer(_presence: CursorPresence): void {}
  stroke(_id: string, _point: Point2D): void {}
  redraw(_player: string, _strokes: Stroke[]): void {}
  clearMyDrawings(): void {}
  ping(_point: Point2D): void {}
  pingUi(_targets: readonly string[]): void {}
  importSave(_raw: unknown): void {}

  save(): Save | null {
    if (this.state === null) return null;
    return this.#toSave ? this.#toSave(this.state) : (this.state as unknown as Save);
  }

  exportSave(): string {
    return JSON.stringify(this.save());
  }

  exportRecord(): Promise<string | null> {
    return Promise.resolve(null);
  }

  close(): void {}
}
