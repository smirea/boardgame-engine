import { describe, expect, test } from "bun:test";
import {
  createStackEngine,
  emitFrames,
  peekFrame,
  stackFromSequence,
  withFrameScope,
} from "./stack.ts";

type Frame =
  | { readonly t: "wait" }
  | { readonly t: "wait-done" }
  | { readonly t: "parent" }
  | { readonly t: "child-a" }
  | { readonly t: "child-b" }
  | { readonly t: "tail" }
  | { readonly t: "loop" }
  | { readonly t: "ended" };

type State = {
  stack: Frame[];
  order: string[];
  over: boolean;
  skipDoneWait: boolean;
};

type Cmd = { type: "GO" } | { type: "LOOP" } | { type: "END" };

function makeEngine() {
  return createStackEngine<State, Frame, Cmd, string, string>({
    getStack: (s) => s.stack,
    isWait: (f) => f.t === "wait" || f.t === "wait-done" || f.t === "ended",
    interrupt: (draft) => {
      if (draft.over && peekFrame(draft.stack)?.t !== "ended") {
        draft.stack = [{ t: "ended" }];
        return true;
      }
      return false;
    },
    pruneWait: (draft, frame) => frame.t === "wait-done" && draft.skipDoneWait,
    runAuto: (draft, frame) => {
      draft.order.push(frame.t);
      if (frame.t === "parent") {
        emitFrames(draft.stack, { t: "child-a" });
        emitFrames(draft.stack, { t: "child-b" });
      } else if (frame.t === "loop") {
        emitFrames(draft.stack, { t: "loop" });
      }
    },
    check: (state, cmd) => {
      if (peekFrame(state.stack)?.t === "ended") return "Game is over";
      if (cmd.type === "GO" && peekFrame(state.stack)?.t !== "wait") return "Not waiting";
      return null;
    },
    apply: (draft, cmd) => {
      if (cmd.type === "GO") {
        draft.stack.pop();
        emitFrames(draft.stack, { t: "parent" }, { t: "wait-done" }, { t: "tail" });
      } else if (cmd.type === "LOOP") {
        draft.stack.pop();
        emitFrames(draft.stack, { t: "loop" });
      } else if (cmd.type === "END") {
        draft.over = true;
      }
    },
    deriveEvents: (before, after) => after.order.slice(before.order.length),
    maxSteps: 20,
  });
}

describe("stack engine", () => {
  test("withFrameScope flushes emitted frames in FIFO order ahead of paused parent frames", () => {
    const stack: Frame[] = stackFromSequence({ t: "tail" });
    withFrameScope(stack, () => {
      emitFrames(stack, { t: "child-a" });
      emitFrames(stack, { t: "child-b" });
    });
    expect(stack.map((f) => f.t)).toEqual(["tail", "child-b", "child-a"]);
  });

  test("pruneWait pops wait frames whose stop condition is already satisfied before yielding", () => {
    const engine = makeEngine();
    const initial: State = {
      stack: [{ t: "wait" }],
      order: [],
      over: false,
      skipDoneWait: true,
    };
    const result = engine.step(initial, { type: "GO" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.order).toEqual(["parent", "child-a", "child-b", "tail"]);
    expect(result.trace.map((f) => f.t)).toEqual([
      "parent",
      "child-a",
      "child-b",
      "wait-done",
      "tail",
    ]);
  });

  test("an interrupt hook preempts remaining automatic frames and replaces the stack", () => {
    const engine = makeEngine();
    const initial: State = {
      stack: stackFromSequence({ t: "wait" }, { t: "tail" }),
      order: [],
      over: false,
      skipDoneWait: false,
    };
    const result = engine.step(initial, { type: "END" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.stack).toEqual([{ t: "ended" }]);
    expect(engine.check(result.state, { type: "GO" })).toBe("Game is over");
  });

  test("an infinite automatic frame loop aborts at maxSteps instead of hanging", () => {
    const engine = makeEngine();
    const initial: State = {
      stack: [{ t: "wait" }],
      order: [],
      over: false,
      skipDoneWait: false,
    };
    expect(() => engine.step(initial, { type: "LOOP" })).toThrow(/exceeded 20 steps/);
  });
});
