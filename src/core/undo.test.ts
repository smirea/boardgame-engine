import { describe, expect, test } from "bun:test";
import {
  canCancelUndoVote,
  castUndoVote,
  markTopUndoRevealed,
  pruneUndoVote,
  pushUndoEntry,
  requestUndo,
  summarizeUndoVote,
} from "./undo.ts";

describe("multiplayer undo vote", () => {
  test("non-revealing moves undo immediately while revealing moves open a table vote", () => {
    const stack = pushUndoEntry([], {
      world: { turn: 1 },
      seat: "seat-1",
      subject: "drive",
      reveals: false,
    });
    const immediate = requestUndo(stack, ["p1", "p2"], "p1");
    expect(immediate.kind).toBe("immediate");
    if (immediate.kind === "immediate") {
      expect(immediate.entry.world).toEqual({ turn: 1 });
      expect(immediate.rest).toEqual([]);
    }

    const revealed = markTopUndoRevealed(stack);
    const voteReq = requestUndo(revealed, ["p1", "p2"], "p1");
    expect(voteReq.kind).toBe("vote");
    if (voteReq.kind === "vote") {
      expect(voteReq.vote).toEqual({
        seat: "seat-1",
        subject: "drive",
        by: "p1",
        votes: {},
      });
    }
  });

  test("unanimous yes approves, any no rejects once everyone votes (or immediately with settleOnNo), and votes are retractable", () => {
    const req = requestUndo(
      [{ world: "w0", seat: "s1", subject: "peek", reveals: true }],
      ["p1", "p2", "p3"],
      "p1",
    );
    if (req.kind !== "vote") throw new Error("expected vote");

    const v1 = castUndoVote(req.vote, ["p1", "p2", "p3"], "p1", "yes");
    expect(v1.outcome).toBe("pending");
    const v1Cleared = castUndoVote(v1.vote!, ["p1", "p2", "p3"], "p1", null);
    expect(v1Cleared.outcome).toBe("pending");
    expect(v1Cleared.vote!.votes).toEqual({});

    const v2 = castUndoVote(v1.vote!, ["p1", "p2", "p3"], "p2", "no");
    expect(v2.outcome).toBe("pending");
    const v3 = castUndoVote(v2.vote!, ["p1", "p2", "p3"], "p3", "yes");
    expect(v3.outcome).toBe("rejected");
    expect(v3.vote).toBeNull();

    const immediateFail = castUndoVote(v1.vote!, ["p1", "p2", "p3"], "p2", "no", {
      settleOnNo: true,
    });
    expect(immediateFail.outcome).toBe("rejected");
    expect(immediateFail.vote).toBeNull();

    const ok2 = castUndoVote(v1.vote!, ["p1", "p2", "p3"], "p2", "yes");
    const ok3 = castUndoVote(ok2.vote!, ["p1", "p2", "p3"], "p3", "yes");
    expect(ok3.outcome).toBe("approved");
    expect(ok3.vote).toBeNull();
  });

  test("pruning departed players settles approved/rejected votes and releases withdrawal lock when proposer leaves", () => {
    const req = requestUndo(
      [{ world: "w0", seat: "s1", subject: "peek", reveals: true }],
      ["p1", "p2", "p3"],
      "p1",
    );
    if (req.kind !== "vote") throw new Error("expected vote");
    expect(canCancelUndoVote(req.vote, "p1")).toBe(true);
    expect(canCancelUndoVote(req.vote, "p2")).toBe(false);

    const step1 = castUndoVote(req.vote, ["p1", "p2", "p3"], "p2", "yes");
    const afterProposerLeft = pruneUndoVote(step1.vote!, ["p2", "p3"]);
    expect(afterProposerLeft.outcome).toBe("pending");
    expect(afterProposerLeft.vote!.by).toBeNull();
    expect(canCancelUndoVote(afterProposerLeft.vote!, "p3")).toBe(true);

    const afterThirdLeft = pruneUndoVote(afterProposerLeft.vote!, ["p2"]);
    expect(afterThirdLeft.outcome).toBe("approved");
    expect(afterThirdLeft.vote).toBeNull();
  });

  test("summarizeUndoVote splits yes/no voters and waiting names for self and peers", () => {
    const req = requestUndo(
      [{ world: "w0", seat: "s1", subject: "peek", reveals: true }],
      ["p1", "p2", "p3"],
      "p1",
    );
    if (req.kind !== "vote") throw new Error("expected vote");
    const step = castUndoVote(req.vote, ["p1", "p2", "p3"], "p2", "no");
    const summary = summarizeUndoVote(
      step.vote!,
      [
        { player: "p1", name: "Ada", color: "#111" },
        { player: "p2", name: "Ben", color: "#222" },
        { player: "p3", name: "Cam", color: "#333" },
      ],
      "p1",
    );
    expect(summary.myVote).toBeNull();
    expect(summary.hasNo).toBe(true);
    expect(summary.waiting).toEqual(["you", "Cam"]);
    expect(summary.noVoters.find((v) => v.player === "p2")?.voted).toBe(true);
    expect(summary.yesVoters.every((v) => !v.voted)).toBe(true);
  });
});
