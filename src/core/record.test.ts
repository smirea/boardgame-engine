import { describe, expect, test } from "bun:test";
import { appendLog, LogWatch } from "./log.ts";
import { framesOf, recordStep, replayRecording, startRecording } from "./record.ts";
import { assertInt, createSaveCodec, exactKeys, SaveError } from "./save.ts";
import { createStackEngine } from "./stack.ts";

type Frame = { readonly t: "wait" };
type Entry =
  | { readonly seq: number; readonly t: "inc"; readonly delta: number }
  | { readonly seq: number; readonly t: "note"; readonly text: string };
type State = { stack: Frame[]; count: number; log: Entry[] };
type Cmd = { type: "INC"; delta: number };

const engine = createStackEngine<State, Frame, Cmd>({
  getStack: (s) => s.stack,
  isWait: () => true,
  runAuto: () => {},
  check: (_s, cmd) => (cmd.delta <= 0 ? "Delta must be positive" : null),
  apply: (draft, cmd) => {
    draft.count += cmd.delta;
    appendLog(draft.log, { t: "inc", delta: cmd.delta });
  },
});

describe("recording, save codec, and log watch", () => {
  test("framesOf reconstructs exact states from patches independent of engine execution while replayRecording verifies command determinism", () => {
    const initial: State = { stack: [{ t: "wait" }], count: 0, log: [] };
    const session = engine.createSession(initial);
    const recording = startRecording<State, Cmd>(initial, { id: "g1", startedAt: 100 });

    for (const delta of [2, 3, 5]) {
      const before = session.state;
      const result = session.dispatch({ type: "INC", delta });
      expect(result.ok).toBe(true);
      recordStep(recording, before, session.state, {
        at: 100 + delta,
        by: "Alice",
        command: { type: "INC", delta },
      });
    }

    const frames = framesOf(recording);
    expect(frames.map((f) => f.count)).toEqual([0, 2, 5, 10]);

    const replayed = replayRecording(engine, recording);
    expect(replayed.stepCount).toBe(3);
    expect(replayed.state.count).toBe(10);

    const wrapped = startRecording<{ version: 2; world: State }, Cmd>(
      { version: 2, world: initial },
      { id: "g2", startedAt: 100 },
    );
    wrapped.steps = recording.steps;
    const replayedWrapped = replayRecording(engine, wrapped, {
      toState: (save) => save.world,
    });
    expect(replayedWrapped.state.count).toBe(10);
  });

  test("createSaveCodec migrates older save versions and rejects corrupted shapes or broken invariants", () => {
    const codec = createSaveCodec<{ count: number }, 2>({
      version: 2,
      validate: (raw) => {
        const obj = exactKeys(raw, "state", ["count"]);
        return { count: assertInt(obj["count"], "state.count", 0) };
      },
      migrate: (raw, version) => {
        if (version === 1 && raw && typeof raw === "object" && "total" in raw) {
          return { version: 2, state: { count: (raw as { total: number }).total } };
        }
        return null;
      },
      invariants: (state) => (state.count > 100 ? ["count exceeds 100"] : []),
    });

    expect(codec.parseSave({ version: 1, total: 42 }).state).toEqual({ count: 42 });
    expect(() => codec.parseSave({ version: 2, state: { count: 101 } })).toThrow(SaveError);
    expect(() => codec.parseSave({ version: 2, state: { count: -1 } })).toThrow(SaveError);
  });

  test("LogWatch ignores initial load, undo rewinds, and non-live seeks, returning only entries logged since the previous live step", () => {
    const watch = new LogWatch<Entry>();
    const log: Entry[] = [
      { seq: 0, t: "inc", delta: 1 },
      { seq: 1, t: "inc", delta: 2 },
    ];
    expect(watch.take(log, true)).toBeNull();

    const next = [...log, { seq: 2, t: "inc" as const, delta: 3 }];
    expect(watch.take(next, true)).toEqual([{ seq: 2, t: "inc", delta: 3 }]);
    // Undo rewind back to seq 1 returns null and resets watermark.
    expect(watch.take(log, true)).toBeNull();
    // Non-live jump (replay seek) returns null and updates watermark.
    expect(watch.take(next, false)).toBeNull();
    expect(watch.take([...next, { seq: 3, t: "inc", delta: 4 }], true)).toEqual([
      { seq: 3, t: "inc", delta: 4 },
    ]);
  });
});
