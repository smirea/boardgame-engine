import type { TrackedCursor } from "../browser/cursors.ts";
import type { LobbyClient, LobbyClientConfig } from "../browser/lobby.ts";
import type { NetConnectionStatus, NetPeerInfo } from "../browser/session.ts";
import type { OpenRoomListing } from "../core/lobby.ts";
import type { CursorPresence, MapPing, Point2D, Stroke } from "../core/sketch.ts";

export declare class SvelteLobby<Meta = Record<string, unknown>> {
  readonly selfId: string;
  name: string;
  status: NetConnectionStatus;
  rooms: readonly OpenRoomListing<Meta>[];
  peers: readonly NetPeerInfo[];
  cursors: Readonly<Record<string, TrackedCursor>>;
  drawings: Readonly<Record<string, readonly Stroke[]>>;
  pings: readonly MapPing[];
  readonly client: LobbyClient<Meta>;
  constructor(config: LobbyClientConfig<Meta>);
  setName(name: string): void;
  pointer(presence: CursorPresence): void;
  stroke(id: string, point: Point2D): void;
  redraw(player: string, strokes: Stroke[]): void;
  clearMyDrawings(): void;
  ping(point: Point2D): void;
  flush(): void;
  close(): void;
}
