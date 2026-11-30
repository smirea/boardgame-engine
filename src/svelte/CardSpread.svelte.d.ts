import type {
  ComponentConstructorOptions,
  ComponentInternals,
  Snippet,
  SvelteComponent,
} from "svelte";
import type { HTMLAttributes } from "svelte/elements";

export type CardSpreadProps<T> = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  label: string;
  items: readonly T[];
  keyOf: (item: NoInfer<T>, index: number) => string | number;
  pingOf?: (item: NoInfer<T>, index: number) => string | undefined;
  pingFallback?: string | readonly string[];
  feedbackNameOf?: (item: NoInfer<T>, index: number) => string | undefined;
  feedbackSource?: string;
  feedbackOf?: (item: NoInfer<T>, index: number) => unknown;
  cols?: number;
  aspectFactor?: number;
  beside?: "left" | "right";
  size?: string;
  from?: number;
  class?: string;
  testid?: string;
  card: Snippet<[NoInfer<T>, number]>;
};

interface CardSpreadComponent {
  new <T>(
    options: ComponentConstructorOptions<CardSpreadProps<T>>,
  ): SvelteComponent<CardSpreadProps<T>, Record<string, never>, Record<string, never>> & {
    $$bindings?: "";
  };
  <T>(this: void, internals: ComponentInternals, props: CardSpreadProps<T>): Record<string, never>;
  z_$$bindings?: "";
}

declare const CardSpread: CardSpreadComponent;
export default CardSpread;
