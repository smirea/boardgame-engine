import { parseSketchMsg, type Stroke } from "../core/sketch.ts";

/** Validates a stored per-player drawing map (`Record<string, Stroke[]>`) against the sketch wire schema. */
export function parseStoredDrawings(raw: unknown): Record<string, Stroke[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, Stroke[]> = {};
  for (const [player, strokes] of Object.entries(raw as Record<string, unknown>)) {
    try {
      const parsed = parseSketchMsg({ t: "strokes", player, strokes });
      if (parsed.t === "strokes" && parsed.strokes.length > 0) {
        result[player] = parsed.strokes;
      }
    } catch {
      // Drop malformed persisted strokes rather than failing session load.
    }
  }
  return result;
}

/** Clones non-empty player stroke lists for persistence, omitting players with no marks. */
export function cleanStoredDrawings(
  byPlayer: Record<string, readonly Stroke[]>,
): Record<string, Stroke[]> {
  const cleaned: Record<string, Stroke[]> = {};
  for (const [player, strokes] of Object.entries(byPlayer)) {
    if (strokes.length > 0) cleaned[player] = [...strokes];
  }
  return cleaned;
}
