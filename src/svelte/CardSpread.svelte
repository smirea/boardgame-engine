<script lang="ts" generics="T">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";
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
    cols?: number;
    /** Aspect ratio factor used to auto-size columns when `cols` is omitted (e.g. 1.5 for portrait cards, 0.7 for landscape). */
    aspectFactor?: number;
    beside?: "left" | "right";
    size?: string;
    from?: number;
    class?: string;
    testid?: string;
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
    cols,
    aspectFactor = 1.5,
    beside,
    size = beside ? "0.6rem" : "0.78rem",
    from = 10,
    class: className = "",
    testid,
    card,
    ...rest
  }: Props = $props();

  let flipped = $state(false);
  const side = $derived(flipped ? (beside === "left" ? "right" : "left") : beside);
  const keepOnScreen = (node: HTMLElement) => {
    const box = node.getBoundingClientRect();
    if (box.left < 0 || box.right > window.innerWidth) flipped = true;
  };

  const count = $derived(items.length);
  const fitted = $derived(
    Math.min(9, Math.max(3, Math.ceil(Math.sqrt(count * aspectFactor)))),
  );
</script>

{#if count}
  <div
    class="bge-spread {className}"
    class:beside={beside !== undefined}
    class:right={side === "right"}
    {@attach beside ? keepOnScreen : undefined}
    style:--bge-cols={Math.max(1, Math.min(cols ?? (beside ? fitted : 3), count))}
    style:--bge-card-size={size}
    role="group"
    aria-label={label}
    data-testid={testid}
    transition:fly={{ y: from, duration: 180, easing: cubicOut }}
    {...rest}
  >
    {#each items as item, index (keyOf(item, index))}
      {#if pingOf}
        {@const target = pingOf(item, index)}
        <div
          class="card-slot"
          {@attach pingableFromComponent(
            "@stefan.inc/boardgame-engine/svelte/CardSpread.svelte",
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
      {:else}
        {@render card(item, index)}
      {/if}
    {/each}
  </div>
{/if}

<style>
  .bge-spread {
    position: absolute;
    z-index: 10;
    display: grid;
    grid-template-columns: repeat(var(--bge-cols), max-content);
    gap: 0.35rem;
    padding: 0.35rem;
    border-radius: 4px;
    background: rgb(20 12 4 / 0.6);
    box-shadow: var(--shadow-slip, var(--slip-shadow, 0 8px 20px rgb(0 0 0 / 0.45)));
    --card-size: var(--bge-card-size);
  }

  .beside {
    top: 0;
    right: calc(100% + 0.5rem);
    max-height: calc(100vh - 5rem);
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .beside.right {
    right: auto;
    left: calc(100% + 0.5rem);
  }
</style>
