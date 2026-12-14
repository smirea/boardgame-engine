import type { VoteChoice, Voter } from "./table.ts";

export type UndoEntry<World, Subject = unknown, SeatId extends string = string> = {
  world: World;
  seat: SeatId;
  subject: Subject;
  reveals: boolean;
};

export type UndoVote<
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
> = {
  seat: SeatId;
  subject: Subject;
  by: PlayerId | null;
  votes: Record<string, VoteChoice>;
};

export type UndoVoteOutcome = "pending" | "approved" | "rejected";

export type UndoRequestResult<
  World,
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
> =
  | { kind: "empty" }
  | {
      kind: "immediate";
      entry: UndoEntry<World, Subject, SeatId>;
      rest: UndoEntry<World, Subject, SeatId>[];
    }
  | {
      kind: "vote";
      vote: UndoVote<Subject, PlayerId, SeatId>;
    };

export function pushUndoEntry<World, Subject = unknown, SeatId extends string = string>(
  undo: readonly UndoEntry<World, Subject, SeatId>[],
  entry: UndoEntry<World, Subject, SeatId>,
  maxDepth = 50,
): UndoEntry<World, Subject, SeatId>[] {
  const next = [...undo, entry];
  return next.length > maxDepth ? next.slice(next.length - maxDepth) : next;
}

export function markTopUndoRevealed<World, Subject = unknown, SeatId extends string = string>(
  undo: readonly UndoEntry<World, Subject, SeatId>[],
): UndoEntry<World, Subject, SeatId>[] {
  if (undo.length === 0) return [...undo];
  const top = undo[undo.length - 1]!;
  if (top.reveals) return [...undo];
  return [...undo.slice(0, -1), { ...top, reveals: true }];
}

export function startUndoVote<
  World,
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
>(
  entry: Pick<UndoEntry<World, Subject, SeatId>, "seat" | "subject">,
  by: PlayerId | null,
  options?: { autoYesByProposer?: boolean | undefined },
): UndoVote<Subject, PlayerId, SeatId> {
  const votes: Record<string, VoteChoice> = {};
  if (by !== null && options?.autoYesByProposer) {
    votes[by] = "yes";
  }
  return {
    seat: entry.seat,
    subject: entry.subject,
    by,
    votes,
  };
}

export function requestUndo<
  World,
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
>(
  undo: readonly UndoEntry<World, Subject, SeatId>[],
  voters: readonly PlayerId[],
  by: PlayerId | null,
  options?: { minVotersForVote?: number | undefined; autoYesByProposer?: boolean | undefined },
): UndoRequestResult<World, Subject, PlayerId, SeatId> {
  if (undo.length === 0) return { kind: "empty" };
  const entry = undo[undo.length - 1]!;
  const minVoters = options?.minVotersForVote ?? 1;
  if (entry.reveals && voters.length >= minVoters) {
    return {
      kind: "vote",
      vote: startUndoVote(entry, by, options),
    };
  }
  return {
    kind: "immediate",
    entry,
    rest: undo.slice(0, -1),
  };
}

export function undoVoteOutcome<
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
>(
  vote: Readonly<UndoVote<Subject, PlayerId, SeatId>>,
  voters: readonly PlayerId[],
  options?: { settleOnNo?: boolean },
): UndoVoteOutcome {
  if (voters.length === 0) return "rejected";
  let yes = 0;
  let no = 0;
  for (const player of voters) {
    const choice = vote.votes[player];
    if (choice === "yes") yes++;
    else if (choice === "no") no++;
  }
  if (options?.settleOnNo && no > 0) return "rejected";
  if (yes + no < voters.length) return "pending";
  return no === 0 && yes === voters.length ? "approved" : "rejected";
}

export function castUndoVote<
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
>(
  vote: Readonly<UndoVote<Subject, PlayerId, SeatId>>,
  voters: readonly PlayerId[],
  player: PlayerId,
  choice: VoteChoice | null,
  options?: { settleOnNo?: boolean },
): { vote: UndoVote<Subject, PlayerId, SeatId> | null; outcome: UndoVoteOutcome } {
  const votes: Record<string, VoteChoice> = { ...vote.votes };
  if (choice === null) delete votes[player];
  else votes[player] = choice;
  const next: UndoVote<Subject, PlayerId, SeatId> = { ...vote, votes };
  const outcome = undoVoteOutcome(next, voters, options);
  return {
    vote: outcome === "pending" ? next : null,
    outcome,
  };
}

export function pruneUndoVote<
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
>(
  vote: Readonly<UndoVote<Subject, PlayerId, SeatId>>,
  remainingVoters: readonly PlayerId[],
  options?: { settleOnNo?: boolean },
): { vote: UndoVote<Subject, PlayerId, SeatId> | null; outcome: UndoVoteOutcome } {
  const present = new Set<string>(remainingVoters);
  const votes: Record<string, VoteChoice> = {};
  for (const [voter, choice] of Object.entries(vote.votes)) {
    if (present.has(voter)) votes[voter] = choice;
  }
  const by = vote.by !== null && present.has(vote.by) ? vote.by : null;
  const next: UndoVote<Subject, PlayerId, SeatId> = { ...vote, by, votes };
  const outcome = undoVoteOutcome(next, remainingVoters, options);
  return {
    vote: outcome === "pending" ? next : null,
    outcome,
  };
}

export function canCancelUndoVote<
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
>(vote: Readonly<UndoVote<Subject, PlayerId, SeatId>>, player: PlayerId): boolean {
  return vote.by === null || vote.by === player;
}

export type UndoVoteSummary<PlayerId extends string = string> = {
  myVote: VoteChoice | null;
  hasNo: boolean;
  yesVoters: Voter<PlayerId>[];
  noVoters: Voter<PlayerId>[];
  waiting: string[];
};

export function summarizeUndoVote<
  Subject = unknown,
  PlayerId extends string = string,
  SeatId extends string = string,
>(
  vote: Readonly<UndoVote<Subject, PlayerId, SeatId>>,
  voters: readonly Omit<Voter<PlayerId>, "voted">[],
  self: PlayerId,
): UndoVoteSummary<PlayerId> {
  const yesVoters: Voter<PlayerId>[] = [];
  const noVoters: Voter<PlayerId>[] = [];
  const waiting: string[] = [];
  let hasNo = false;
  for (const voter of voters) {
    const choice = vote.votes[voter.player];
    yesVoters.push({ ...voter, voted: choice === "yes" });
    noVoters.push({ ...voter, voted: choice === "no" });
    if (choice === "no") hasNo = true;
    if (choice === undefined) {
      waiting.push(voter.player === self ? "you" : voter.name);
    }
  }
  return {
    myVote: vote.votes[self] ?? null,
    hasNo,
    yesVoters,
    noVoters,
    waiting,
  };
}
