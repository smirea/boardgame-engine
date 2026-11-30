import { describe, expect, test } from "bun:test";
import {
  castVote,
  createTableState,
  joinTable,
  leaveTable,
  setReady,
  startVote,
  takeSeat,
  voteOutcome,
} from "./table.ts";
import {
  activeSeat,
  advanceTurn,
  createTurnState,
  grantExtraTurn,
  isFinalRoundOver,
  passSeat,
  peekNextTurn,
  placeSeats,
  reverseDirection,
  skipNextTurn,
  triggerFinalRound,
} from "./turns.ts";

describe("turns and table consensus", () => {
  test("advanceTurn honors extra turns, single-turn skips, passed seats, reversed direction, and final round countdown", () => {
    const turns = createTurnState(["s1", "s2", "s3"] as const);
    grantExtraTurn(turns, "s1");
    skipNextTurn(turns, "s2");

    expect(advanceTurn(turns)?.seat).toBe("s1");
    expect(advanceTurn(turns)?.seat).toBe("s3");
    expect(activeSeat(turns)).toBe("s3");

    reverseDirection(turns);
    passSeat(turns, "s2");
    const wrapped = advanceTurn(turns);
    expect(wrapped?.seat).toBe("s1");

    triggerFinalRound(turns, "s1", 2);
    expect(advanceTurn(turns)?.finalRoundOver).toBe(false);
    expect(advanceTurn(turns)?.finalRoundOver).toBe(true);
    expect(isFinalRoundOver(turns)).toBe(true);
    expect(peekNextTurn(turns)).toBeNull();
    expect(advanceTurn(turns)).toBeNull();
  });

  test("placeSeats arranges players clockwise starting with the local anchor at bottom-right", () => {
    const placed = placeSeats(["s1", "s2", "s3", "s4"] as const, "s3");
    expect(Object.fromEntries(placed)).toEqual({
      br: "s3",
      bl: "s4",
      tl: "s1",
      tr: "s2",
    });
  });

  test("leaving a seated table removes the absent player from open consensus votes so votes never deadlock", () => {
    const seatOrder = ["s1", "s2", "s3"] as const;
    const table = createTableState<string, (typeof seatOrder)[number]>();
    expect(joinTable(table, seatOrder, "p1", "Alice")).toBeNull();
    expect(joinTable(table, seatOrder, "p2", "Bob")).toBeNull();
    expect(joinTable(table, seatOrder, "p3", "Cara")).toBeNull();

    const vote = startVote(table, { id: "undo", kind: "undo", by: "p1", policy: "unanimous" });
    expect(castVote(table, "undo", "p2", "yes")).toEqual({ error: null, outcome: "pending" });
    expect(voteOutcome(table, vote)).toBe("pending");

    leaveTable(table, seatOrder, "p3");
    expect(voteOutcome(table, table.votes["undo"]!)).toBe("passed");

    setReady(table, "p2", true);
    expect(takeSeat(table, seatOrder, "p4", "Dana", "s2")).toBeNull();
    expect(table.ready["p2"]).toBeUndefined();
  });
});
