import type { Component, Snippet } from "svelte";
import type { VoteChoice, Voter } from "../core/table.ts";

export type UndoTribunalProps = {
  stamp?: string;
  headline: string;
  detail: string;
  yesLabel?: string;
  yesCaption?: string;
  noLabel?: string;
  noCaption?: string;
  yesVoters: readonly Voter[];
  noVoters: readonly Voter[];
  waiting: readonly string[];
  myVote: VoteChoice | null;
  hasNo: boolean;
  canVote?: boolean;
  canWithdraw?: boolean;
  withdrawLabel?: string;
  onvote: (choice: VoteChoice | null) => void;
  onwithdraw?: () => void;
  ping?: string;
  pingFallback?: string | readonly string[];
  feedbackName?: string;
  feedbackSource?: string;
  feedbackData?: () => unknown;
  testid?: string;
  voterList?: Snippet<[readonly Voter[], VoteChoice]>;
};

declare const UndoTribunal: Component<UndoTribunalProps>;
export default UndoTribunal;
