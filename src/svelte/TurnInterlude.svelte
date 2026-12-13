<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { untrack } from "svelte";
  import { fade } from "svelte/transition";
  import { computeFlipTransform } from "../browser/flight.ts";
  import { prefersReducedMotion } from "../browser/motion.ts";
  import { inkOn } from "../core/tokens.ts";

  type Props = Omit<HTMLAttributes<HTMLDivElement>, "color" | "children"> & {
    name: string;
    color: string;
    mine?: boolean;
    kicker?: string;
    /** Selector for the corner seat element this card grows out of and returns into. */
    originSelector?: string;
    holdMs?: number;
    growMs?: number;
    shrinkMs?: number;
    onstart?: () => void;
    ondone: () => void;
    children?: Snippet;
  };

  let {
    name,
    color,
    mine = false,
    kicker,
    originSelector,
    holdMs = 1300,
    growMs = 300,
    shrinkMs = 220,
    onstart,
    ondone,
    class: className = "",
    children,
    ...rest
  }: Props = $props();

  const label = $derived(kicker ?? (mine ? "Your turn" : `${name}'s turn`));

  let shown = $state(true);

  const morph = (card: HTMLElement): string | null => {
    if (!originSelector) return null;
    const origin = document.querySelector<HTMLElement>(originSelector);
    if (!origin) return null;
    return computeFlipTransform(origin, card);
  };

  const grow = (card: HTMLElement) => untrack(() => play(card));

  function play(card: HTMLElement) {
    let live = true;
    onstart?.();
    const reduced = prefersReducedMotion();
    const away = reduced ? null : morph(card);
    if (!reduced) {
      card.animate(
        away
          ? [
              { transform: away, opacity: 0.4 },
              { transform: "none", opacity: 1 },
            ]
          : [{ opacity: 0 }, { opacity: 1 }],
        { duration: growMs, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.04)", fill: "backwards" },
      );
    }

    const finished = ondone;
    const done = () => {
      if (!live) return;
      live = false;
      finished();
    };

    const timer = setTimeout(
      () => {
        if (!live) return;
        shown = false;
        if (reduced) {
          done();
          return;
        }
        const back = morph(card) ?? away;
        const frames = back
          ? [
              { transform: "none", opacity: 1 },
              { transform: back, opacity: 0.4 },
            ]
          : [{ opacity: 1 }, { opacity: 0 }];
        card.animate(frames, {
          duration: shrinkMs,
          easing: "cubic-bezier(0.5, 0, 0.8, 0.4)",
          fill: "forwards",
        }).onfinish = done;
      },
      reduced ? Math.min(400, holdMs) : growMs + holdMs,
    );

    return () => {
      clearTimeout(timer);
      queueMicrotask(done);
    };
  }
</script>

<div
  class="bge-interlude {className}"
  class:shown
  style:--seat={color}
  style:--on={inkOn(color)}
  role="status"
  data-testid="turn-interlude"
  transition:fade={{ duration: 200 }}
  {...rest}
>
  <div class="card" {@attach grow}>
    <span class="kicker">{label}</span>
    {#if children}
      {@render children()}
    {:else}
      <strong>{name}</strong>
    {/if}
  </div>
</div>

<style>
  .bge-interlude {
    position: absolute;
    inset: 0;
    z-index: calc(var(--z-show, 45) + 3);
    display: grid;
    place-items: center;
    background: radial-gradient(
      ellipse at 50% 46%,
      color-mix(in srgb, var(--seat) 26%, rgb(12 9 6 / 0.55)),
      rgb(10 8 6 / 0.78)
    );
    pointer-events: none;
    transition: background 200ms ease;
  }

  .bge-interlude:not(.shown) {
    background: transparent;
  }

  .card {
    position: relative;
    width: min(44rem, 62vw, calc(72vh * 1.2));
    aspect-ratio: 1.2;
    transform-origin: center;
  }

  .kicker {
    position: absolute;
    bottom: 100%;
    left: 50%;
    z-index: 4;
    padding: 0.12rem 0.8rem;
    translate: -50% -0.4rem;
    border-radius: 2px;
    background: var(--seat);
    color: var(--on);
    font-size: var(--font-size-label, 0.85rem);
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .card > strong {
    display: grid;
    place-items: center;
    height: 100%;
    color: var(--ink-primary, #f6ebd4);
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--font-size-poster, 3.4rem);
    font-weight: 400;
  }
</style>
