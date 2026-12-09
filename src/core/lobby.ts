import type { Point2D, Stroke } from "./sketch.ts";

/** Default shared elected-host room for lobby presence and background drawing. Never published to the game list. */
export const DEFAULT_LOBBY_ROOM = "__lobby__";

/** Shared logical coordinate space for collaborative lobby background drawings and cursors. */
export const DEFAULT_LOBBY_CANVAS = { width: 1600, height: 900 } as const;

/** Vibrant, distinct ink colors legible over dark tabletop lobby backgrounds. */
export const LOBBY_PLAYER_PALETTE = [
  "#e2b659",
  "#78c2ad",
  "#e07a5f",
  "#8ea8e8",
  "#d982b5",
  "#9ac767",
  "#e89c52",
  "#6ec4db",
] as const;

const MAX_ROOM_INFO_BYTES = 1800;

export type LobbyRoomInfo<Meta = Record<string, unknown>> = {
  readonly title: string;
  readonly hostName: string;
  readonly players: readonly string[];
  readonly maxPlayers?: number;
  readonly status?: string;
  readonly saveId?: string;
  readonly meta?: Meta;
};

export type OpenRoomListing<Meta = Record<string, unknown>> = {
  readonly room: string;
  readonly host: string;
  readonly locked: boolean;
  readonly info: LobbyRoomInfo<Meta>;
};

export type LobbyCanvasState = {
  readonly drawings: Readonly<Record<string, readonly Stroke[]>>;
};

export type LobbyCanvasCapOptions = {
  maxStrokesPerPlayer?: number;
  maxTotalStrokes?: number;
  maxPointsPerStroke?: number;
};

export function sanitizeLobbyPlayerName(raw: string, maxLength = 24): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 64);
}

export function resolveLobbyPlayerColor(
  id: string,
  palette: readonly string[] = LOBBY_PLAYER_PALETTE,
): string {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return palette[Math.abs(hash) % palette.length] ?? "#e2b659";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPoint(value: unknown): value is Point2D {
  return (
    isRecord(value) &&
    typeof value["x"] === "number" &&
    Number.isFinite(value["x"]) &&
    typeof value["y"] === "number" &&
    Number.isFinite(value["y"])
  );
}

function isStroke(value: unknown): value is Stroke {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    value["id"].length > 0 &&
    Array.isArray(value["points"]) &&
    value["points"].every(isPoint)
  );
}

/** Validates room metadata published through `@stefan.inc/game-networking`, returning null on malformed entries. */
export function parseLobbyRoomInfo<Meta = Record<string, unknown>>(
  raw: unknown,
  parseMeta?: (raw: unknown) => Meta | undefined,
): LobbyRoomInfo<Meta> | null {
  if (!isRecord(raw)) return null;
  if (typeof raw["title"] !== "string" || typeof raw["hostName"] !== "string") return null;
  const title = raw["title"].trim();
  const hostName = raw["hostName"].trim();
  if (!title || !hostName) return null;
  if (!Array.isArray(raw["players"])) return null;
  const players: string[] = [];
  for (const entry of raw["players"]) {
    if (typeof entry !== "string") return null;
    const cleaned = entry.trim();
    if (cleaned) players.push(cleaned);
  }
  const maxPlayers = raw["maxPlayers"];
  if (
    maxPlayers !== undefined &&
    (typeof maxPlayers !== "number" || !Number.isInteger(maxPlayers) || maxPlayers < 1)
  ) {
    return null;
  }
  const status = raw["status"];
  if (status !== undefined && typeof status !== "string") return null;
  const saveId = raw["saveId"];
  if (saveId !== undefined && typeof saveId !== "string") return null;
  let meta: Meta | undefined;
  if ("meta" in raw && raw["meta"] !== undefined) {
    if (parseMeta) {
      meta = parseMeta(raw["meta"]);
    } else if (isRecord(raw["meta"])) {
      meta = raw["meta"] as Meta;
    }
  }
  return {
    title,
    hostName,
    players,
    ...(maxPlayers !== undefined ? { maxPlayers } : {}),
    ...(status !== undefined && status.trim() ? { status: status.trim() } : {}),
    ...(saveId !== undefined && saveId.trim() ? { saveId: saveId.trim() } : {}),
    ...(meta !== undefined ? { meta } : {}),
  };
}

/** Normalizes room listing info and ensures it fits well within `game-networking`'s 2048-char limit. */
export function buildLobbyRoomInfo<Meta = Record<string, unknown>>(
  input: LobbyRoomInfo<Meta>,
): LobbyRoomInfo<Meta> {
  const title = input.title.trim().slice(0, 64) || "Untitled game";
  const hostName = sanitizeLobbyPlayerName(input.hostName, 32) || "Host";
  const players = input.players
    .map((name) => sanitizeLobbyPlayerName(name, 32))
    .filter(Boolean)
    .slice(0, 16);
  const base: LobbyRoomInfo<Meta> = {
    title,
    hostName,
    players: players.length ? players : [hostName],
    ...(input.maxPlayers !== undefined ? { maxPlayers: input.maxPlayers } : {}),
    ...(input.status?.trim() ? { status: input.status.trim().slice(0, 80) } : {}),
    ...(input.saveId?.trim() ? { saveId: input.saveId.trim().slice(0, 80) } : {}),
    ...(input.meta !== undefined ? { meta: input.meta } : {}),
  };
  if (JSON.stringify(base).length <= MAX_ROOM_INFO_BYTES) return base;
  const { meta: _dropped, ...compact } = base;
  return compact as LobbyRoomInfo<Meta>;
}

export function parseLobbyCanvasState(raw: unknown): LobbyCanvasState {
  if (!isRecord(raw) || !isRecord(raw["drawings"])) {
    throw new TypeError("Malformed lobby canvas state");
  }
  const drawings: Record<string, Stroke[]> = {};
  for (const [player, strokes] of Object.entries(raw["drawings"])) {
    if (!Array.isArray(strokes) || !strokes.every(isStroke)) {
      throw new TypeError(`Malformed lobby strokes for ${player}`);
    }
    if (strokes.length > 0) {
      drawings[player] = strokes.map((stroke) => ({
        id: stroke.id,
        points: stroke.points.map((pt) => ({ x: pt.x, y: pt.y })),
      }));
    }
  }
  return { drawings };
}

function capStrokePoints(stroke: Stroke, maxPoints: number): Stroke {
  if (stroke.points.length <= maxPoints) return stroke;
  const out: Point2D[] = [];
  const step = (stroke.points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    out.push(stroke.points[Math.round(i * step)]!);
  }
  out.push(stroke.points.at(-1)!);
  return { id: stroke.id, points: out };
}

/** Bounds shared lobby background strokes so lively lobbies stay fast to sync across peers and host failover. */
export function capLobbyDrawings(
  drawings: Readonly<Record<string, readonly Stroke[]>>,
  options: LobbyCanvasCapOptions = {},
): Record<string, Stroke[]> {
  const maxPerPlayer = options.maxStrokesPerPlayer ?? 60;
  const maxTotal = options.maxTotalStrokes ?? 180;
  const maxPoints = options.maxPointsPerStroke ?? 320;

  const trimmed: Record<string, Stroke[]> = {};
  let total = 0;
  for (const [player, strokes] of Object.entries(drawings)) {
    if (strokes.length === 0) continue;
    const kept = strokes.slice(-maxPerPlayer).map((stroke) => capStrokePoints(stroke, maxPoints));
    trimmed[player] = kept;
    total += kept.length;
  }

  if (total <= maxTotal) return trimmed;

  // Trim oldest strokes round-robin from the largest layers until within budget.
  const players = Object.keys(trimmed);
  while (total > maxTotal) {
    let widest: string | null = null;
    let widestLen = 0;
    for (const player of players) {
      const len = trimmed[player]?.length ?? 0;
      if (len > widestLen) {
        widestLen = len;
        widest = player;
      }
    }
    if (!widest || widestLen === 0) break;
    trimmed[widest]!.shift();
    if (trimmed[widest]!.length === 0) delete trimmed[widest];
    total--;
  }
  return trimmed;
}
