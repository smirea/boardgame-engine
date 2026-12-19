<script lang="ts" generics="T">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { touchPreview } from "../browser/touch-preview.ts";
  import { pingableFromComponent } from "./pingable.ts";

  type Props = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
    label: string;
    items: readonly T[];
    keyOf: (item: T, index: number) => string | number;
    pingOf?: (item: T, index: number) => string | undefined;
    pingFallback?: string | readonly string[];
    feedbackNameOf?: (item: T, index: number) => string | undefined;
    feedbackSource?: string;
    feedbackOf?: (item: T, index: number) => unknown;
    size?: string;
    maxAngle?: number;
    maxSpread?: number;
    testid?: string;
    onhoverchange?: (hovering: boolean) => void;
    card: Snippet<[T, number]>;
  };

  let {
    label,
    items,
    keyOf,
    pingOf,
    pingFallback,
    feedbackNameOf,
    feedbackSource,
    feedbackOf,
    size = "1rem",
    maxAngle = 4.5,
    maxSpread = 22,
    testid,
    onhoverchange,
    class: className = "",
    card,
    ...rest
  }: Props = $props();

  const angle = (index: number) =>
    items.length <= 1
      ? 0
      : (index - (items.length - 1) / 2) * Math.min(maxAngle, maxSpread / items.length);

  const overlap = $derived(`${Math.max(0.6, Math.min(4, (items.length - 2) * 0.7))}em`);
</script>

{#if items.length}
  <div
    class="bge-hand-fan {className}"
    style:--bge-card-size={size}
    style:--bge-overlap={overlap}
    role="group"
    aria-label={label}
    data-testid={testid}
    onpointerenter={(event) => event.pointerType !== "touch" && onhoverchange?.(true)}
    onpointerleave={(event) => event.pointerType !== "touch" && onhoverchange?.(false)}
    {@attach touchPreview(".slot", (slot) => onhoverchange?.(!!slot))}
    {...rest}
  >
    {#each items as item, index (keyOf(item, index))}
      {@const deg = angle(index)}
      {@const target = pingOf?.(item, index)}
      <div class="slot">
        <div
          class="lift"
          style:--angle={`${deg}deg`}
          style:--drop={`${Math.abs(deg) * 0.06}rem`}
          {@attach pingableFromComponent(
            "@stefan.inc/boardgame-engine/svelte/HandFan.svelte",
            target
              ? {
                  target,
                  fallback: pingFallback,
                  name: feedbackNameOf?.(item, index),
                  source: feedbackSource,
                  data: () => (feedbackOf ? feedbackOf(item, index) : item),
                }
              : null,
          )}
        >
          {@render card(item, index)}
        </div>
      </div>
    {/each}
  </div>
{/if}

<style>
  .bge-hand-fan {
    display: flex;
    justify-content: center;
    padding-inline: calc(var(--bge-overlap) / 2);
    font-size: var(--bge-card-size);
    --card-size: var(--bge-card-size);
    pointer-events: none;
  }

  .slot {
    position: relative;
    margin-inline: calc(var(--bge-overlap) / -2);
    pointer-events: auto;
  }

  .slot[data-touch-preview],
  .slot:has(:focus-visible),
  .slot:has(:global(.focus-only):focus) {
    z-index: 5;
  }

  .lift {
    --raised: translateY(-0.65rem) rotate(calc(var(--angle) * 0.15)) scale(1.22);
    position: relative;
    border-radius: 0.4rem;
    filter: drop-shadow(0 0.45rem 0.7rem rgb(0 0 0 / 0.5));
    transform: translateY(var(--drop)) rotate(var(--angle));
    transform-origin: 50% 140%;
    transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .slot[data-touch-preview] .lift,
  .slot:has(:focus-visible) .lift,
  .slot:has(:global(.focus-only):focus) .lift {
    transform: var(--raised);
  }

  @media (hover: hover) {
    .slot:hover {
      z-index: 6;
    }

    .slot:hover .lift {
      transform: var(--raised);
    }
  }
</style>
