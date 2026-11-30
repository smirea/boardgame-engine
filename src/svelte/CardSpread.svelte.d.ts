import type {
  ComponentConstructorOptions,
  ComponentInternals,
  Snippet,
  SvelteComponent,
} from "svelte";

export type CardSpreadProps<T> = {
  label: string;
  items: readonly T[];
  keyOf: (item: NoInfer<T>, index: number) => string | number;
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
