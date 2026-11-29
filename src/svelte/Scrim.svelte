<script lang="ts">
  import type { Snippet } from "svelte";
  import { fade, fly } from "svelte/transition";
  import { closeOnEscape } from "./context.ts";

  type Kind = "cover" | "table" | "reveal" | "beside" | "open" | "high" | "top";

  type Props = {
    label: string;
    kind?: Kind;
    modal?: boolean;
    aside?: boolean;
    onclose?: () => void;
    clickaway?: boolean;
    rise?: boolean;
    drops?: boolean;
    element?: HTMLElement | null;
    children: Snippet;
  };

  let {
    label,
    kind = "cover",
    modal = true,
    aside = false,
    onclose,
    clickaway = false,
    rise = false,
    drops = false,
    element = $bindable(null),
    children,
  }: Props = $props();

  // svelte-ignore state_referenced_locally
  if (onclose) closeOnEscape(() => onclose?.());

  const ms = $derived(kind === "high" || kind === "top" ? 180 : 200);
  const leave = (node: Element) =>
    drops ? fly(node, { y: 120, duration: 360, opacity: 0 }) : fade(node, { duration: ms });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
<div
  class="bge-scrim {kind}"
  class:aside
  role="dialog"
  aria-modal={modal}
  aria-label={label}
  tabindex="-1"
  bind:this={element}
  in:fade|global={{ duration: ms }}
  out:leave|global
  onclick={(event) => clickaway && event.target === event.currentTarget && onclose?.()}
>
  {#if rise}
    <div class="rise" in:fly|global={{ y: 24, duration: 300 }}>{@render children()}</div>
  {:else}
    {@render children()}
  {/if}
</div>

<style>
  .bge-scrim {
    position: absolute;
    inset: 0;
    z-index: var(--z-cover, 60);
    display: grid;
    place-items: center;
    padding: 1rem;
    overflow: hidden;
    background: rgb(12 10 8 / 0.62);
    outline: none;
    transition: opacity 200ms ease;
  }

  .rise {
    display: flex;
    max-width: 100%;
    max-height: 100%;
    min-height: 0;
  }

  .table,
  .reveal {
    display: block;
    padding: 0;
    background: radial-gradient(ellipse at 50% 45%, rgb(12 10 8 / 0.3), rgb(10 8 6 / 0.68));
  }

  .reveal {
    display: grid;
    place-items: center;
    padding: 1rem;
    z-index: calc(var(--z-cover, 60) + 4);
  }

  .high {
    z-index: calc(var(--z-cover, 60) + 10);
  }

  .top {
    z-index: calc(var(--z-cover, 60) + 15);
    background: rgb(14 9 8 / 0.84);
  }

  .open {
    padding: 0;
    background: none;
  }

  .beside {
    place-items: start center;
    padding-top: 3.2rem;
    background: none;
    pointer-events: none;
  }

  :global(.peeking) .bge-scrim,
  .bge-scrim.aside {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity 200ms ease,
      visibility 0s 200ms;
  }
</style>
