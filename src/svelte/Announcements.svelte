<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import type { Banner, Toast } from "./announcement-store.svelte.js";

  type Props = {
    toasts: readonly Toast[];
    banner?: Banner | null;
    showBanner?: boolean;
    showFlash?: boolean;
  };

  let { toasts, banner = null, showBanner = true, showFlash = true }: Props = $props();
</script>

<div class="bge-toasts" aria-live="polite">
  {#each toasts as entry (entry.id)}
    <div class={entry.tone} in:fly={{ y: -16, duration: 220 }} out:fade={{ duration: 300 }}>
      {entry.text}
    </div>
  {/each}
</div>

{#if banner && showBanner}
  {#key banner.id}
    <div class="bge-banner" role="status" out:fade={{ duration: 450 }}>
      <strong>{banner.title}</strong>
      <span>{banner.text}</span>
    </div>
  {/key}
{/if}

{#if banner && showFlash}
  {#key banner.id}<div class="bge-flash" aria-hidden="true" out:fade={{ duration: 200 }}></div>{/key}
{/if}

<style>
  .bge-toasts {
    position: absolute;
    top: 5.6rem;
    left: 50%;
    z-index: calc(var(--z-show, 45) + 7);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.3rem;
    transform: translateX(-50%);
    pointer-events: none;
  }

  .bge-toasts div {
    padding: 0.3rem 0.8rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(226 220 200 / 0.16)));
    border-radius: 2px;
    background: var(--surface-panel-solid, var(--panel-solid, #181d22));
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font-size: var(--font-size-label, 0.82rem);
  }

  .bge-toasts .good {
    border-color: var(--signal-positive, var(--good, #7dc7a6));
    color: var(--signal-positive, var(--good, #7dc7a6));
  }

  .bge-toasts .bad {
    border-color: var(--signal-danger, var(--danger, #c93b27));
    color: var(--signal-danger, var(--danger, #c93b27));
  }

  .bge-toasts .warn {
    border-color: var(--signal-warning, var(--warn, #d8a94e));
    color: var(--signal-warning, var(--warn, #d8a94e));
  }

  .bge-banner {
    position: absolute;
    top: 6%;
    left: 50%;
    z-index: calc(var(--z-show, 45) + 2);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.15rem;
    padding: 0.7rem 2.6rem 0.8rem;
    border: 3px double var(--bge-banner-border, rgb(176 48 28 / 0.9));
    background: var(--bge-banner-bg, rgb(28 12 8 / 0.82));
    color: var(--bge-banner-ink, #e46a4c);
    translate: -50% 0;
    rotate: -3deg;
    pointer-events: none;
    animation: bge-stamp 520ms cubic-bezier(0.2, 1.4, 0.4, 1) both;
  }

  .bge-banner strong {
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--font-size-poster, 3rem);
    font-weight: 400;
    line-height: 1;
    letter-spacing: 0.04em;
  }

  .bge-banner span {
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font-size: var(--font-size-body, 0.9rem);
  }

  @keyframes bge-stamp {
    from {
      opacity: 0;
      scale: 1.7;
    }
    60% {
      opacity: 1;
    }
    to {
      scale: 1;
    }
  }

  .bge-flash {
    position: absolute;
    inset: 0;
    z-index: var(--z-show, 45);
    box-shadow: inset 0 0 10rem 2rem var(--bge-flash-color, rgb(140 28 18 / 0.6));
    animation: bge-flash 1.6s ease-out forwards;
    pointer-events: none;
  }

  @keyframes bge-flash {
    0% {
      opacity: 0;
    }
    12% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }

  :global(html[data-window-inactive]) .bge-banner,
  :global(html[data-window-inactive]) .bge-flash {
    animation-play-state: paused;
  }

  @media (prefers-reduced-motion: reduce) {
    .bge-banner,
    .bge-flash {
      animation: none;
    }
  }
</style>
