export type TurnDirection = 1 | -1;

export type FinalRoundState<SeatId extends string = string> = {
  triggeredBy: SeatId;
  remaining: number;
};

export type TurnState<SeatId extends string = string> = {
  seats: SeatId[];
  activeIndex: number;
  turnNumber: number;
  roundNumber: number;
  direction: TurnDirection;
  skipped: SeatId[];
  passed: SeatId[];
  extraTurns: SeatId[];
  finalRound: FinalRoundState<SeatId> | null;
};

export function createTurnState<SeatId extends string>(
  seats: readonly SeatId[],
  options?: { startingSeat?: SeatId; direction?: TurnDirection },
): TurnState<SeatId> {
  if (seats.length === 0) {
    throw new Error("createTurnState requires at least one seat");
  }
  const startIndex = options?.startingSeat ? seats.indexOf(options.startingSeat) : 0;
  if (startIndex < 0) {
    throw new Error(`Starting seat "${String(options?.startingSeat)}" is not in seats`);
  }
  return {
    seats: [...seats],
    activeIndex: startIndex,
    turnNumber: 1,
    roundNumber: 1,
    direction: options?.direction ?? 1,
    skipped: [],
    passed: [],
    extraTurns: [],
    finalRound: null,
  };
}

export function activeSeat<SeatId extends string>(turns: Readonly<TurnState<SeatId>>): SeatId {
  return turns.seats[turns.activeIndex]!;
}

export function seatOrderFrom<SeatId extends string>(
  seats: readonly SeatId[],
  anchor: SeatId | undefined,
  direction: TurnDirection = 1,
): SeatId[] {
  if (seats.length === 0) return [];
  const start = Math.max(0, anchor !== undefined ? seats.indexOf(anchor) : 0);
  const len = seats.length;
  return Array.from({ length: len }, (_, i) => seats[(start + i * direction + len * len) % len]!);
}

function stepCursor(
  cursor: number,
  direction: TurnDirection,
  count: number,
): { cursor: number; wrapped: boolean } {
  const next = (cursor + direction + count) % count;
  const wrapped = (direction === 1 && next <= cursor) || (direction === -1 && next >= cursor);
  return { cursor: next, wrapped };
}

export function peekNextTurn<SeatId extends string>(
  turns: Readonly<TurnState<SeatId>>,
): { seat: SeatId; index: number; isExtra: boolean; wrappedRound: boolean } | null {
  if (turns.finalRound && turns.finalRound.remaining <= 0) return null;
  const count = turns.seats.length;
  if (count === 0) return null;

  for (const extra of turns.extraTurns) {
    const idx = turns.seats.indexOf(extra);
    if (idx !== -1) {
      return { seat: extra, index: idx, isExtra: true, wrappedRound: false };
    }
  }

  let cursor = turns.activeIndex;
  let wrappedRound = false;
  const skipped = new Set(turns.skipped);
  const passed = new Set(turns.passed);

  for (let step = 0; step < count; step++) {
    const moved = stepCursor(cursor, turns.direction, count);
    cursor = moved.cursor;
    if (moved.wrapped) wrappedRound = true;
    const candidate = turns.seats[cursor]!;
    if (passed.has(candidate) || skipped.has(candidate)) continue;
    return { seat: candidate, index: cursor, isExtra: false, wrappedRound };
  }

  return null;
}

export function advanceTurn<SeatId extends string>(
  turns: TurnState<SeatId>,
): { seat: SeatId; wrappedRound: boolean; finalRoundOver: boolean } | null {
  if (turns.finalRound && turns.finalRound.remaining <= 0) {
    return null;
  }

  while (turns.extraTurns.length > 0) {
    const extra = turns.extraTurns.shift()!;
    const idx = turns.seats.indexOf(extra);
    if (idx !== -1) {
      turns.activeIndex = idx;
      turns.turnNumber += 1;
      return { seat: extra, wrappedRound: false, finalRoundOver: false };
    }
  }

  const count = turns.seats.length;
  if (count === 0) return null;
  let cursor = turns.activeIndex;
  let wrappedRound = false;

  for (let step = 0; step < count; step++) {
    const moved = stepCursor(cursor, turns.direction, count);
    cursor = moved.cursor;
    if (moved.wrapped) wrappedRound = true;
    const candidate = turns.seats[cursor]!;
    if (turns.passed.includes(candidate)) continue;
    const skipIdx = turns.skipped.indexOf(candidate);
    if (skipIdx !== -1) {
      turns.skipped.splice(skipIdx, 1);
      continue;
    }

    turns.activeIndex = cursor;
    turns.turnNumber += 1;
    if (wrappedRound) turns.roundNumber += 1;

    let finalRoundOver = false;
    if (turns.finalRound) {
      turns.finalRound.remaining = Math.max(0, turns.finalRound.remaining - 1);
      finalRoundOver = turns.finalRound.remaining === 0;
    }
    return { seat: candidate, wrappedRound, finalRoundOver };
  }

  return null;
}

export function grantExtraTurn<SeatId extends string>(turns: TurnState<SeatId>, seat: SeatId): void {
  if (!turns.seats.includes(seat)) throw new Error(`Unknown seat "${seat}"`);
  turns.extraTurns.push(seat);
}

export function skipNextTurn<SeatId extends string>(turns: TurnState<SeatId>, seat: SeatId): void {
  if (!turns.seats.includes(seat)) throw new Error(`Unknown seat "${seat}"`);
  if (!turns.skipped.includes(seat)) turns.skipped.push(seat);
}

export function passSeat<SeatId extends string>(turns: TurnState<SeatId>, seat: SeatId): void {
  if (!turns.seats.includes(seat)) throw new Error(`Unknown seat "${seat}"`);
  if (!turns.passed.includes(seat)) turns.passed.push(seat);
}

export function resetPassed<SeatId extends string>(turns: TurnState<SeatId>): void {
  turns.passed = [];
}

export function reverseDirection<SeatId extends string>(turns: TurnState<SeatId>): void {
  turns.direction = turns.direction === 1 ? -1 : 1;
}

export function triggerFinalRound<SeatId extends string>(
  turns: TurnState<SeatId>,
  triggeredBy: SeatId,
  remaining = turns.seats.length,
): void {
  if (turns.finalRound !== null) return;
  turns.finalRound = { triggeredBy, remaining };
}

export function isFinalRoundOver<SeatId extends string>(
  turns: Readonly<TurnState<SeatId>>,
): boolean {
  return turns.finalRound !== null && turns.finalRound.remaining <= 0;
}

export type SeatCorner = "br" | "bl" | "tl" | "tr";

const CLOCKWISE_CORNERS: readonly SeatCorner[] = ["br", "bl", "tl", "tr"];

// Seats players clockwise around tabletop corners, anchoring the local player at bottom-right.
export function placeSeats<SeatId extends string>(
  seats: readonly SeatId[],
  anchor?: SeatId,
): Map<SeatCorner, SeatId> {
  if (seats.length === 0) return new Map();
  const start = Math.max(0, anchor !== undefined ? seats.indexOf(anchor) : 0);
  const count = Math.min(seats.length, CLOCKWISE_CORNERS.length);
  const placed = new Map<SeatCorner, SeatId>();
  for (let index = 0; index < count; index++) {
    placed.set(CLOCKWISE_CORNERS[index]!, seats[(start + index) % seats.length]!);
  }
  return placed;
}
