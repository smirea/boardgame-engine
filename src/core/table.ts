export type SeatedPlayer<PlayerId extends string = string, SeatId extends string = string> = {
  seat: SeatId;
  player: PlayerId;
  name: string;
};

export type VoteChoice = "yes" | "no";
export type VotePolicy = "unanimous" | "majority";

export type TableVote<PlayerId extends string = string> = {
  id: string;
  kind: string;
  by: PlayerId | null;
  votes: Record<string, VoteChoice>;
  policy: VotePolicy;
};

export type TableState<PlayerId extends string = string, SeatId extends string = string> = {
  seats: SeatedPlayer<PlayerId, SeatId>[];
  ready: Record<string, string | boolean>;
  votes: Record<string, TableVote<PlayerId>>;
};

export type Voter<PlayerId extends string = string> = {
  player: PlayerId;
  name: string;
  color: string;
  voted: boolean;
};

export function createTableState<
  PlayerId extends string = string,
  SeatId extends string = string,
>(): TableState<PlayerId, SeatId> {
  return {
    seats: [],
    ready: {},
    votes: {},
  };
}

export function validatePlayerName(name: string, maxLength = 24): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0 || name.length > maxLength) {
    return `Names run from 1 to ${maxLength} characters`;
  }
  return null;
}

export function sortSeats<PlayerId extends string, SeatId extends string>(
  seats: SeatedPlayer<PlayerId, SeatId>[],
  seatOrder: readonly SeatId[],
): void {
  seats.sort((a, b) => seatOrder.indexOf(a.seat) - seatOrder.indexOf(b.seat));
}

export function tablePlayers<PlayerId extends string, SeatId extends string>(
  table: Readonly<Pick<TableState<PlayerId, SeatId>, "seats">>,
  seatOrder?: readonly SeatId[],
): PlayerId[] {
  const ordered = seatOrder
    ? table.seats.toSorted((a, b) => seatOrder.indexOf(a.seat) - seatOrder.indexOf(b.seat))
    : table.seats;
  return [...new Set(ordered.map((entry) => entry.player))];
}

export function freeSeat<PlayerId extends string, SeatId extends string>(
  table: Readonly<Pick<TableState<PlayerId, SeatId>, "seats">>,
  seatOrder: readonly SeatId[],
): SeatId | undefined {
  return seatOrder.find((seat) => !table.seats.some((entry) => entry.seat === seat));
}

export function isPlayerSeated<PlayerId extends string, SeatId extends string>(
  table: Readonly<Pick<TableState<PlayerId, SeatId>, "seats">>,
  player: PlayerId,
): boolean {
  return table.seats.some((entry) => entry.player === player);
}

export function seatsOfPlayer<PlayerId extends string, SeatId extends string>(
  table: Readonly<Pick<TableState<PlayerId, SeatId>, "seats">>,
  player: PlayerId,
): SeatId[] {
  return table.seats.filter((entry) => entry.player === player).map((entry) => entry.seat);
}

export function joinTable<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  seatOrder: readonly SeatId[],
  player: PlayerId,
  name: string,
  preferredSeat?: SeatId,
): string | null {
  const bad = validatePlayerName(name);
  if (bad) return bad;
  const trimmed = name.trim();
  if (isPlayerSeated(table, player)) {
    for (const entry of table.seats) {
      if (entry.player === player) entry.name = trimmed;
    }
    return null;
  }
  const seat =
    preferredSeat &&
    seatOrder.includes(preferredSeat) &&
    !table.seats.some((entry) => entry.seat === preferredSeat)
      ? preferredSeat
      : freeSeat(table, seatOrder);
  if (!seat) return "The table is full";
  table.seats.push({ seat, player, name: trimmed });
  sortSeats(table.seats, seatOrder);
  table.ready = {};
  return null;
}

export function addSeat<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  seatOrder: readonly SeatId[],
  player: PlayerId,
): string | null {
  const existing = table.seats.find((entry) => entry.player === player);
  if (!existing) return "Sit down first";
  const seat = freeSeat(table, seatOrder);
  if (!seat) return "The table is full";
  table.seats.push({ seat, player, name: existing.name });
  sortSeats(table.seats, seatOrder);
  table.ready = {};
  return null;
}

export function takeSeat<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  seatOrder: readonly SeatId[],
  player: PlayerId,
  name: string,
  seat: SeatId,
): string | null {
  const bad = validatePlayerName(name);
  if (bad) return bad;
  if (!seatOrder.includes(seat)) return "No such seat in this game";
  if (table.seats.some((entry) => entry.seat === seat && entry.player === player)) {
    return "You already sit there";
  }
  table.seats = table.seats.filter((entry) => entry.seat !== seat);
  table.seats.push({ seat, player, name: name.trim() });
  sortSeats(table.seats, seatOrder);
  pruneAfterSeatingChange(table, seatOrder);
  return null;
}

export function leaveTable<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  seatOrder: readonly SeatId[],
  player: PlayerId,
  seat?: SeatId,
): boolean {
  const before = table.seats.length;
  table.seats = table.seats.filter(
    (entry) => entry.player !== player || (seat !== undefined && entry.seat !== seat),
  );
  if (table.seats.length === before) return false;
  pruneAfterSeatingChange(table, seatOrder);
  return true;
}

function pruneAfterSeatingChange<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  seatOrder: readonly SeatId[],
): void {
  const players = tablePlayers(table, seatOrder);
  const present = new Set<string>(players);
  for (const readyPlayer of Object.keys(table.ready)) {
    if (!present.has(readyPlayer)) delete table.ready[readyPlayer];
  }
  for (const [id, vote] of Object.entries(table.votes)) {
    for (const voter of Object.keys(vote.votes)) {
      if (!present.has(voter)) delete vote.votes[voter];
    }
    if (vote.by !== null && !present.has(vote.by)) {
      vote.by = null;
    }
    if (players.length === 0) {
      delete table.votes[id];
    }
  }
}

export function setReady<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  player: PlayerId,
  value: string | boolean | null,
): string | null {
  if (!isPlayerSeated(table, player)) return "Sit down first";
  if (value === null || value === false) delete table.ready[player];
  else table.ready[player] = value;
  return null;
}

export function allReady<PlayerId extends string, SeatId extends string>(
  table: Readonly<TableState<PlayerId, SeatId>>,
  options?: { minSeats?: number; value?: string | boolean },
): boolean {
  const minSeats = options?.minSeats ?? 1;
  if (table.seats.length < minSeats) return false;
  const players = tablePlayers(table);
  if (players.length === 0) return false;
  return players.every((player) => {
    const entry = table.ready[player];
    return options?.value !== undefined ? entry === options.value : Boolean(entry);
  });
}

export function startVote<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  options: {
    id: string;
    kind: string;
    by: PlayerId | null;
    policy?: VotePolicy;
    autoYesByProposer?: boolean;
  },
): TableVote<PlayerId> {
  const votes: Record<string, VoteChoice> = {};
  if (options.by !== null && options.autoYesByProposer !== false) {
    votes[options.by] = "yes";
  }
  const vote: TableVote<PlayerId> = {
    id: options.id,
    kind: options.kind,
    by: options.by,
    votes,
    policy: options.policy ?? "unanimous",
  };
  table.votes[options.id] = vote;
  return vote;
}

export type VoteOutcome = "pending" | "passed" | "rejected";

export function voteOutcome<PlayerId extends string, SeatId extends string>(
  table: Readonly<TableState<PlayerId, SeatId>>,
  vote: Readonly<TableVote<PlayerId>>,
): VoteOutcome {
  const players = tablePlayers(table);
  if (players.length === 0) return "rejected";
  let yes = 0;
  let no = 0;
  for (const player of players) {
    const choice = vote.votes[player];
    if (choice === "yes") yes++;
    else if (choice === "no") no++;
  }
  if (vote.policy === "unanimous") {
    if (no > 0) return "rejected";
    return yes === players.length ? "passed" : "pending";
  }
  const threshold = Math.floor(players.length / 2) + 1;
  if (yes >= threshold) return "passed";
  if (no > players.length - threshold) return "rejected";
  return "pending";
}

export function castVote<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  voteId: string,
  player: PlayerId,
  choice: VoteChoice | null,
): { error: string | null; outcome: VoteOutcome | null } {
  const vote = table.votes[voteId];
  if (!vote) return { error: "No vote is open", outcome: null };
  if (!isPlayerSeated(table, player)) return { error: "Sit down first", outcome: null };
  if (choice === null) delete vote.votes[player];
  else vote.votes[player] = choice;
  const outcome = voteOutcome(table, vote);
  if (outcome !== "pending") delete table.votes[voteId];
  return { error: null, outcome };
}

export function cancelVote<PlayerId extends string, SeatId extends string>(
  table: TableState<PlayerId, SeatId>,
  voteId: string,
  player: PlayerId,
): string | null {
  const vote = table.votes[voteId];
  if (!vote) return "No vote is open";
  if (vote.by !== null && vote.by !== player) {
    return "Only the player who started the vote can withdraw it";
  }
  delete table.votes[voteId];
  return null;
}

export function tableVoters<PlayerId extends string, SeatId extends string>(
  table: Readonly<Pick<TableState<PlayerId, SeatId>, "seats">>,
  options: {
    seatOrder?: readonly SeatId[];
    colorOfSeat: (seat: SeatId) => string;
    hasVoted: (player: PlayerId) => boolean;
  },
): Voter<PlayerId>[] {
  return tablePlayers(table, options.seatOrder).map((player) => {
    const entry = table.seats.find((item) => item.player === player)!;
    return {
      player,
      name: entry.name,
      color: options.colorOfSeat(entry.seat),
      voted: options.hasVoted(player),
    };
  });
}

export function waitingOn<PlayerId extends string>(
  voters: readonly Voter<PlayerId>[],
  self: PlayerId,
): string[] {
  return voters
    .filter((voter) => !voter.voted)
    .map((voter) => (voter.player === self ? "you" : voter.name));
}

export type PlayerDirectory = {
  readonly selfId: string;
  readonly peers: readonly { readonly id: string; readonly name: string }[];
};

// Resolves a consistent display color for a player's cursor, drawings, and pings across lobby and play.
export function resolvePlayerColor<SeatId extends string = string>(options: {
  player: string;
  seats: readonly SeatedPlayer<string, SeatId>[];
  activeSeats?: readonly SeatId[] | null;
  directory: PlayerDirectory;
  colorOfSeat: (seat: SeatId) => string;
  fallbackPalette: readonly string[];
}): string {
  const seat = options.seats.find((entry) => entry.player === options.player)?.seat;
  if (seat && (!options.activeSeats || options.activeSeats.includes(seat))) {
    return options.colorOfSeat(seat);
  }
  if (options.fallbackPalette.length === 0) return "#8a9aa8";
  if (options.player === options.directory.selfId) return options.fallbackPalette[0]!;
  const peerIndex = options.directory.peers.findIndex((entry) => entry.id === options.player);
  return options.fallbackPalette[(Math.max(0, peerIndex) + 1) % options.fallbackPalette.length]!;
}

export function resolvePlayerName(options: {
  player: string;
  seats: readonly SeatedPlayer<string, string>[];
  directory: PlayerDirectory;
  fallback?: string;
}): string {
  return (
    options.seats.find((entry) => entry.player === options.player)?.name ??
    options.directory.peers.find((peer) => peer.id === options.player)?.name ??
    options.fallback ??
    "Player"
  );
}
