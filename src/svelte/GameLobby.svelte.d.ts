import type { Component, Snippet } from "svelte";
import type { LobbyClient } from "../browser/lobby.ts";
import type { SaveLibrary, SavedGameEntry, SavedGameSummary } from "../browser/save-library.ts";
import type { OpenRoomListing } from "../core/lobby.ts";

export type LobbyCreateRequest<Save = unknown, Meta = Record<string, unknown>> = {
  title: string;
  password?: string;
  save: SavedGameEntry<Save, Meta> | null;
  mode: "host" | "solo";
};

export type LobbyJoinRequest = {
  room: string;
  password?: string;
};

export type LobbyLabels = {
  newGame?: string;
  createOnline?: string;
  playSolo?: string;
  savedGames?: string;
  openGames?: string;
};

export type LobbyError = {
  room?: string;
  code?: string;
  message: string;
};

export type GameLobbyProps<Save = unknown, Meta = Record<string, unknown>> = {
  title: string;
  description?: string;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  connectLobby?: (name: string) => LobbyClient<Meta>;
  saveLibrary: SaveLibrary<Save, Meta>;
  inviteRoom?: string | null;
  error?: LobbyError | null;
  onClearError?: () => void;
  onCreateGame: (request: LobbyCreateRequest<Save, Meta>) => void;
  onJoinGame: (request: LobbyJoinRequest) => void;
  allowSolo?: boolean;
  labels?: LobbyLabels;
  background?: Snippet;
  roomMeta?: Snippet<[OpenRoomListing<Meta>]>;
  saveMeta?: Snippet<[SavedGameSummary<Meta>]>;
  footer?: Snippet;
};

declare const GameLobby: Component<GameLobbyProps<any, any>>;
export default GameLobby;
