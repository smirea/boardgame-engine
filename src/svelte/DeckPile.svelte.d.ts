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
  dest?: string;
  testid?: string;
  onclick?: () => void;
  emblem?: Snippet;
  back?: Snippet;
};

declare const DeckPile: Component<DeckPileProps>;
export default DeckPile;
