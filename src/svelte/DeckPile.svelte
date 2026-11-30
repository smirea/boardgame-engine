<script lang="ts">
  import type { Snippet } from "svelte";
  import Beacon from "./Beacon.svelte";
  import { pingableFromComponent } from "./pingable.ts";

  type Props = {
    label: string;
    count: number;
    /** Increment (e.g. `deck.shuffleCount`) whenever the deck shuffles to play the two-half riffle animation. */
    shuffleKey?: number;
    /** Number of cards shuffled (clamped internally to a legible riffle stack). */
    shuffleCards?: number;
    /** Maximum card backs shown during a riffle animation. */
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

  let {
    label,
    count,
    shuffleKey = 0,
    shuffleCards = 8,
    maxRiffleCards = 8,
    ready = false,
    disabled = false,
    beaconTurns = 5,
    pingTarget,
    pingFallback,
    feedbackName,
    feedbackSource,
    feedbackData,
    dest,
    testid,
    onclick,
    emblem,
    back,
  }: Props = $props();

  let playedKey = $state(0);
  let activeShuffle = $state<{ key: number; cards: number } | null>(null);

  // Trigger a riffle only when `shuffleKey` advances after initial mount (not on initial page load).
  let initialized = false;
  $effect(() => {
    const key = shuffleKey;
    const cards = shuffleCards;
    if (!initialized) {
      initialized = true;
      playedKey = key;
      return;
    }
    if (key > playedKey) {
      playedKey = key;
      const countClamped = Math.min(maxRiffleCards, Math.max(2, cards));
      activeShuffle = { key, cards: countClamped };
      const timer = setTimeout(() => {
        if (activeShuffle?.key === key) activeShuffle = null;
      }, 1550 + countClamped * 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  });

  const interactive = $derived(ready && !disabled && onclick !== undefined);
</script>

<div class="bge-deck-well" data-dest={dest}>
  <button
    type="button"
    class="bge-deck"
    class:ready={interactive}
    disabled={!interactive}
    onclick={() => interactive && onclick?.()}
    data-testid={testid}
    aria-label={`${label} (${count})`}
    {@attach pingableFromComponent(
      "@stefan.inc/boardgame-engine/svelte/DeckPile.svelte",
      pingTarget
        ? {
            target: pingTarget,
            fallback: pingFallback,
            name: feedbackName ?? (label || undefined),
            source: feedbackSource,
            data: () => {
              const extra = feedbackData?.();
              const base = {
                label,
                count,
                ready: interactive,
                ...(activeShuffle ? { shuffling: true } : {}),
                ...(disabled ? { disabled: true } : {}),
              };
              if (extra && typeof extra === "object" && !Array.isArray(extra)) {
                return { ...base, ...(extra as Record<string, unknown>) };
              }
              return extra !== undefined ? { ...base, value: extra } : base;
            },
          }
        : null,
    )}
  >
    <span class="pile">
      {#if back}
        {@render back()}
      {:else}
        {#if emblem}
          <span class="emblem" aria-hidden="true">{@render emblem()}</span>
        {:else}
          <span class="emblem" aria-hidden="true">✦</span>
        {/if}
        <span class="label">{label}</span>
        <strong class="count">{count}</strong>
      {/if}
      {#if interactive}
        <Beacon turns={beaconTurns} gap="0.3rem" />
      {/if}
    </span>
  </button>

  {#if activeShuffle}
    {#key activeShuffle.key}
      <span
        class="riffle"
        aria-hidden="true"
        data-testid="deck-riffle"
        data-cards={activeShuffle.cards}
      >
        {#each { length: activeShuffle.cards } as _, index (index)}
          <i class={index % 2 ? "odd" : "even"} style:--i={index}></i>
        {/each}
      </span>
    {/key}
  {/if}
</div>

<style>
  .bge-deck-well {
    position: relative;
    display: grid;
    place-items: center;
  }

  .bge-deck {
    grid-area: 1 / 1;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    cursor: default;
  }

  .pile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    width: var(--bge-deck-width, 5.6rem);
    height: var(--bge-deck-height, 7.6rem);
    padding: 0.7rem 0.4rem 0.55rem;
    border: 2px solid var(--bge-deck-border, rgb(244 232 205 / 0.55));
    border-radius: var(--bge-deck-radius, 0.5rem);
    background: var(
      --bge-deck-bg,
      radial-gradient(circle at 50% 38%, rgb(255 244 214 / 0.14), transparent 62%),
      repeating-linear-gradient(135deg, #5d5446 0 0.4rem, #544b3e 0.4rem 0.8rem)
    );
    color: var(--bge-deck-ink, #f4e8cd);
    box-shadow:
      0.18rem 0.18rem 0 var(--bge-deck-edge-1, #3f382e),
      0.36rem 0.36rem 0 var(--bge-deck-edge-2, #2f2a23),
      0 0.9rem 1.8rem rgb(0 0 0 / 0.5);
    transition:
      transform 180ms ease,
      box-shadow 180ms ease;
  }

  .bge-deck.ready {
    cursor: pointer;
  }

  .bge-deck.ready .pile {
    animation: bge-beckon 1.5s ease-in-out 6;
  }

  .bge-deck.ready:hover .pile,
  .bge-deck.ready:focus-visible .pile {
    transform: translateY(-0.25rem) scale(1.04);
  }

  .emblem {
    width: 2.2rem;
    height: 2.2rem;
    font-size: 1.9rem;
    line-height: 2.2rem;
    text-align: center;
  }

  .label {
    font-size: 0.66rem;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  .count {
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: 1.5rem;
    font-weight: 400;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .riffle {
    position: relative;
    grid-area: 1 / 1;
    z-index: 3;
    width: var(--bge-deck-width, 5.6rem);
    height: var(--bge-deck-height, 7.6rem);
    pointer-events: none;
  }

  .riffle i {
    position: absolute;
    inset: 0;
    border: 2px solid var(--bge-deck-border, rgb(244 232 205 / 0.65));
    border-radius: var(--bge-deck-radius, 0.5rem);
    background: var(
      --bge-deck-riffle-bg,
      repeating-linear-gradient(135deg, #5d5446 0 0.4rem, #544b3e 0.4rem 0.8rem)
    );
    box-shadow: 0 0.3rem 0.7rem rgb(0 0 0 / 0.5);
    opacity: 0;
    animation: bge-riffle-even 1500ms cubic-bezier(0.4, 0, 0.3, 1) calc(var(--i) * 55ms) 1 both;
  }

  .riffle i.odd {
    animation-name: bge-riffle-odd;
  }

  @keyframes bge-beckon {
    0%,
    100% {
      transform: none;
    }
    50% {
      transform: translateY(-0.2rem) scale(1.05);
    }
  }

  @keyframes bge-riffle-even {
    0% {
      opacity: 0;
      transform: translate(-7rem, -3rem) rotate(-24deg);
    }
    22%,
    52% {
      opacity: 1;
      transform: translate(-2.4rem, calc(-1.4rem - var(--i) * 0.14rem)) rotate(-11deg);
    }
    80% {
      opacity: 1;
      transform: translate(0, -0.5rem) rotate(0deg);
    }
    92% {
      opacity: 1;
      transform: none;
    }
    100% {
      opacity: 0;
      transform: none;
    }
  }

  @keyframes bge-riffle-odd {
    0% {
      opacity: 0;
      transform: translate(7rem, -3rem) rotate(24deg);
    }
    22%,
    52% {
      opacity: 1;
      transform: translate(2.4rem, calc(-1.4rem - var(--i) * 0.14rem)) rotate(11deg);
    }
    80% {
      opacity: 1;
      transform: translate(0, -0.5rem) rotate(0deg);
    }
    92% {
      opacity: 1;
      transform: none;
    }
    100% {
      opacity: 0;
      transform: none;
    }
  }

  :global(html[data-window-inactive]) .bge-deck.ready .pile,
  :global(html[data-window-inactive]) .riffle i {
    animation-play-state: paused;
  }

  @media (prefers-reduced-motion: reduce) {
    .bge-deck.ready .pile,
    .riffle i {
      animation: none;
    }
  }
</style>
