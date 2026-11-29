import type { ComponentInternals, Snippet } from "svelte";

export type HandFanProps<T> = {
  label: string;
  items: readonly T[];
  keyOf: (item: T, index: number) => string | number;
  pingOf?: (item: T, index: number) => string | undefined;
  size?: string;
  maxAngle?: number;
  maxSpread?: number;
  testid?: string;
  onhoverchange?: (hovering: boolean) => void;
  card: Snippet<[T, number]>;
};

declare const HandFan: <T>(
  this: void,
  internals: ComponentInternals,
  props: HandFanProps<T>,
) => Record<string, never>;
export default HandFan;
