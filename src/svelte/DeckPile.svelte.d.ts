import type { Component, Snippet } from "svelte";

export type DeckPileProps = {
  label: string;
  count: number;
  shuffleKey?: number;
  shuffleCards?: number;
  maxRiffleCards?: number;
  ready?: boolean;
  disabled?: boolean;
  beaconTurns?: number;
  pingTarget?: string;
  pingFallback?: string | readonly string[];
  feedbackName?: string;
  feedbackSource?: string;
  feedbackData?: () => unknown;
  dest?: string;
  testid?: string;
  onclick?: () => void;
  emblem?: Snippet;
  back?: Snippet;
};

declare const DeckPile: Component<DeckPileProps>;
export default DeckPile;
