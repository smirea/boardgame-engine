import { applyPatches, diff, frozen } from "./patch.ts";
import type { Patch } from "./patch.ts";
import type { StackEngine, StackFrame } from "./stack.ts";

export type RecordNoteKind = "chat" | "why" | "issue" | "note";

export type RecordNote = {
  at: number;
  by: string;
  kind: RecordNoteKind;
  text: string;
};

export type RecordedStep<Cmd = unknown> = {
  index: number;
  at: number;
  by: string | null;
  command: Cmd | null;
  patch: Patch[];
  phaseBefore?: string;
  phaseAfter?: string;
};

// Stores both state patches (rule-change-proof playback) and commands (deterministic rule replay).
export type GameRecording<State, Cmd = unknown, Meta = Record<string, unknown>> = {
  version: 1;
  id: string;
  startedAt: number;
  meta: Meta;
  initial: State;
  steps: RecordedStep<Cmd>[];
  notes: RecordNote[];
};

export function startRecording<State, Cmd = unknown, Meta = Record<string, unknown>>(
  initial: State,
  options: { id: string; startedAt?: number; meta?: Meta } = { id: "game" },
): GameRecording<State, Cmd, Meta> {
  return {
    version: 1,
    id: options.id,
    startedAt: options.startedAt ?? Date.now(),
    meta: (options.meta ?? {}) as Meta,
    initial: JSON.parse(JSON.stringify(initial)) as State,
    steps: [],
    notes: [],
  };
}

export function recordStep<State, Cmd = unknown, Meta = Record<string, unknown>>(
  recording: GameRecording<State, Cmd, Meta>,
  before: State,
  after: State,
  entry: {
    at: number;
    by?: string | null;
    command?: Cmd | null;
    phaseBefore?: string;
    phaseAfter?: string;
    recordNoOp?: boolean;
  },
): boolean {
  const patch = diff(before, after);
  if (patch.length === 0 && !entry.recordNoOp) return false;
  const step: RecordedStep<Cmd> = {
    index: recording.steps.length,
    at: entry.at,
    by: entry.by ?? null,
    command:
      entry.command === undefined || entry.command === null
        ? null
        : (JSON.parse(JSON.stringify(entry.command)) as Cmd),
    patch,
    ...(entry.phaseBefore !== undefined ? { phaseBefore: entry.phaseBefore } : {}),
    ...(entry.phaseAfter !== undefined ? { phaseAfter: entry.phaseAfter } : {}),
  };
  recording.steps.push(step);
  return true;
}

export function addRecordNote<State, Cmd, Meta>(
  recording: GameRecording<State, Cmd, Meta>,
  note: RecordNote,
): void {
  recording.notes.push({ ...note });
}

export function framesOf<State>(
  recording: {
    readonly initial: State;
    readonly steps: readonly { readonly patch: readonly Patch[] }[];
  },
  options?: { freeze?: boolean },
): State[] {
  const first = options?.freeze ? frozen(recording.initial) : recording.initial;
  const frames: State[] = [first];
  for (const step of recording.steps) {
    const next = applyPatches(frames[frames.length - 1]!, step.patch);
    frames.push(options?.freeze ? frozen(next) : next);
  }
  return frames;
}

export function replayRecording<
  State,
  Frame extends StackFrame,
  Cmd,
  Ev,
  Cue,
  Meta = Record<string, unknown>,
>(
  engine: StackEngine<State, Frame, Cmd, Ev, Cue>,
  recording: GameRecording<State, Cmd, Meta>,
  options?: {
    onStep?: (index: number, command: Cmd, state: State) => void;
    phaseOf?: (state: State) => string;
  },
): { state: State; stepCount: number };
export function replayRecording<
  State,
  Frame extends StackFrame,
  Cmd,
  Ev,
  Cue,
  Initial,
  Meta = Record<string, unknown>,
>(
  engine: StackEngine<State, Frame, Cmd, Ev, Cue>,
  recording: GameRecording<Initial, Cmd, Meta>,
  options: {
    toState: (initial: Initial) => State;
    onStep?: (index: number, command: Cmd, state: State) => void;
    phaseOf?: (state: State) => string;
  },
): { state: State; stepCount: number };
export function replayRecording<
  State,
  Frame extends StackFrame,
  Cmd,
  Ev,
  Cue,
  Initial = State,
  Meta = Record<string, unknown>,
>(
  engine: StackEngine<State, Frame, Cmd, Ev, Cue>,
  recording: GameRecording<Initial, Cmd, Meta>,
  options?: {
    toState?: (initial: Initial) => State;
    onStep?: (index: number, command: Cmd, state: State) => void;
    phaseOf?: (state: State) => string;
  },
): { state: State; stepCount: number } {
  const cloned = JSON.parse(JSON.stringify(recording.initial)) as Initial;
  const initialState = options?.toState ? options.toState(cloned) : (cloned as unknown as State);
  const session = engine.createSession(initialState);
  let executed = 0;
  for (const step of recording.steps) {
    if (step.command === null) continue;
    const phase = options?.phaseOf ? ` (${options.phaseOf(session.state)})` : "";
    const result = session.dispatch(step.command);
    if (!result.ok) {
      throw new Error(`Replay rejected step ${step.index}${phase}: ${result.error}`);
    }
    executed++;
    options?.onStep?.(step.index, step.command, session.state);
  }
  return { state: session.state, stepCount: executed };
}

export function parseRecording<State, Cmd = unknown, Meta = Record<string, unknown>>(
  raw: unknown,
): GameRecording<State, Cmd, Meta> {
  const candidate = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
  if (!candidate || typeof candidate !== "object") {
    throw new TypeError("Invalid game recording: expected an object");
  }
  const obj = candidate as Partial<GameRecording<State, Cmd, Meta>>;
  if (
    obj.version !== 1 ||
    typeof obj.id !== "string" ||
    typeof obj.startedAt !== "number" ||
    !Array.isArray(obj.steps) ||
    obj.initial === undefined
  ) {
    throw new TypeError("Invalid game recording: missing required fields");
  }
  return {
    version: 1,
    id: obj.id,
    startedAt: obj.startedAt,
    meta: (obj.meta ?? {}) as Meta,
    initial: obj.initial,
    steps: obj.steps,
    notes: Array.isArray(obj.notes) ? obj.notes : [],
  };
}
