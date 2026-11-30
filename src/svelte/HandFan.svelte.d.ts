import type {
  ComponentConstructorOptions,
  ComponentInternals,
  Snippet,
  SvelteComponent,
} from "svelte";
import type { HTMLAttributes } from "svelte/elements";

export type HandFanProps<T> = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  label: string;
  items: readonly T[];
  keyOf: (item: NoInfer<T>, index: number) => string | number;
  pingOf?: (item: NoInfer<T>, index: number) => string | undefined;
  pingFallback?: string | readonly string[];
  feedbackNameOf?: (item: NoInfer<T>, index: number) => string | undefined;
  feedbackSource?: string;
  feedbackOf?: (item: NoInfer<T>, index: number) => unknown;
  size?: string;
  maxAngle?: number;
  maxSpread?: number;
  testid?: string;
  onhoverchange?: (hovering: boolean) => void;
  card: Snippet<[NoInfer<T>, number]>;
};

interface HandFanComponent {
  new <T>(
    options: ComponentConstructorOptions<HandFanProps<T>>,
  ): SvelteComponent<HandFanProps<T>, Record<string, never>, Record<string, never>> & {
    $$bindings?: "";
  };
  <T>(this: void, internals: ComponentInternals, props: HandFanProps<T>): Record<string, never>;
  z_$$bindings?: "";
}

declare const HandFan: HandFanComponent;
export default HandFan;
