import type { RecordNote, RecordNoteKind, RecordedStep } from "./record.ts";

export type SaidNote = RecordNote & {
  frame: number;
  key: number;
};

export type ReplayMarker<Kind extends string = string> = {
  frame: number;
  kind: Kind;
  label: string;
};

export type ReplayCaptionStep = {
  readonly frame: number;
  readonly who: string | null;
  readonly by: string | null;
  readonly text: string;
  readonly results?: readonly { readonly tone: string; readonly text: string }[];
};

export const DEFAULT_NOTE_LINGER: Readonly<Record<RecordNoteKind, number>> = {
  why: 5,
  chat: 3,
  issue: 3,
  note: 3,
};

export const REPLAY_SPEEDS = [0.5, 1, 2, 4, 8] as const;

export const DEFAULT_REPLAY_KEYS: readonly [string, string][] = [
  ["Space", "Play or pause"],
  ["← →", "Step back or forward"],
  ["↑ ↓", "Previous or next turn"],
  ["[ ]", "Previous or next event"],
  ["S", "Change speed"],
  ["B", "Show or hide bubbles"],
  ["T", "Show or hide the side panel"],
  ["Home End", "Start or end"],
  ["?", "Show these keys"],
];

export function attachNotesToFrames<Cmd>(
  notes: readonly RecordNote[],
  steps: readonly Pick<RecordedStep<Cmd>, "at">[],
): {
  notes: SaidNote[];
  byStep: SaidNote[][];
  trailing: SaidNote[];
} {
  const sorted: SaidNote[] = notes
    .toSorted((a, b) => a.at - b.at)
    .map((note, key) => ({ ...note, frame: 0, key }));
  let cursor = 0;
  const byStep: SaidNote[][] = steps.map((step, index) => {
    const mine: SaidNote[] = [];
    while (cursor < sorted.length && sorted[cursor]!.at <= step.at) {
      const current = sorted[cursor++]!;
      current.frame = index;
      mine.push(current);
    }
    return mine;
  });
  const trailing = sorted.slice(cursor);
  for (const note of trailing) note.frame = steps.length;
  return { notes: sorted, byStep, trailing };
}

export function saidAt(notes: readonly SaidNote[], frame: number): SaidNote[] {
  return notes.filter((note) => note.frame === frame);
}

// Pure function of `frame` so timeline scrubbing never strands a speech bubble.
export function bubblesAt(
  notes: readonly SaidNote[],
  frame: number,
  options?: {
    follow?: string | null;
    linger?: Partial<Record<RecordNoteKind, number>>;
  },
): Map<string, SaidNote[]> {
  const linger = { ...DEFAULT_NOTE_LINGER, ...options?.linger };
  const follow = options?.follow ?? null;
  const newest = new Map<string, SaidNote>();
  for (const note of notes) {
    if (note.frame > frame || note.frame < frame - linger[note.kind]) continue;
    if (follow && note.by !== follow) continue;
    newest.set(note.by, note);
  }
  const visible = new Map<string, SaidNote[]>();
  for (const [author, last] of newest) {
    const burst = notes.filter(
      (note) => note.by === author && note.frame === last.frame && note.key < last.key,
    );
    visible.set(author, [...burst.slice(-1), last]);
  }
  return visible;
}

export function dwellAt(options: {
  notes: readonly SaidNote[];
  frame: number;
  baseMs?: number;
  readingMsPerWord?: number;
  maxReadingMs?: number;
  bubbles?: boolean;
  follow?: string | null;
  stepBy?: string | null;
  unfollowedFactor?: number;
}): number {
  const baseMs = options.baseMs ?? 1100;
  const readingMsPerWord = options.readingMsPerWord ?? 190;
  const maxReadingMs = options.maxReadingMs ?? 9000;
  const follow = options.follow ?? null;
  const words =
    options.bubbles === false
      ? 0
      : saidAt(options.notes, options.frame)
          .filter((note) => !follow || note.by === follow)
          .reduce((sum, note) => sum + note.text.trim().split(/\s+/).filter(Boolean).length, 0);
  const reading = Math.min(maxReadingMs, words * readingMsPerWord);
  let watch = baseMs;
  if (follow && options.stepBy !== follow && words === 0) {
    watch *= options.unfollowedFactor ?? 0.35;
  }
  return Math.round(watch + reading);
}

export function formatReplayClock(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(hours > 0 ? 2 : 1, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
