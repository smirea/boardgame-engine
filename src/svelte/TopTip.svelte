<script lang="ts">
  import type { Snippet } from "svelte";
  import { fade } from "svelte/transition";
  import { keepViewState } from "./context.ts";

  type Props = {
    name?: string;
    label: string;
    testid?: string;
    open?: boolean;
    onopen?: () => void;
    dest?: string;
    ping?: string;
    title?: string;
    width?: string;
    align?: "left" | "right";
    frame?: boolean;
    element?: HTMLElement | null;
    counter: Snippet;
    children: Snippet;
  };

  let {
    name,
    label,
    testid,
    open = $bindable(false),
    onopen,
    dest,
    ping,
    title,
    width = "19.5rem",
    align = "right",
    frame = false,
    element = $bindable(null),
    counter,
    children,
  }: Props = $props();

  // svelte-ignore state_referenced_locally
  if (name) {
    keepViewState(
      name,
      () => open,
      (value: boolean) => {
        open = value;
      },
    );
  }

  const hover = {
    onpointerenter: () => {
      open = true;
    },
    onpointerleave: () => {
      open = false;
    },
    onfocus: () => {
      open = true;
    },
    onblur: () => {
      open = false;
    },
  };
</script>

<div class="bge-toptip">
  {#if onopen}
    <button
      type="button"
      class="counter opens"
      bind:this={element}
      onclick={() => {
        open = false;
        onopen();
      }}
      data-testid={testid}
      data-dest={dest}
      data-ping={ping}
      aria-label={label}
      aria-expanded={open}
      {...hover}
    >
      {@render counter()}
    </button>
  {:else}
    <div
      class="counter"
      bind:this={element}
      role="button"
      tabindex="0"
      data-testid={testid}
      data-dest={dest}
      data-ping={ping}
      aria-label={label}
      aria-expanded={open}
      {...hover}
    >
      {@render counter()}
    </div>
  {/if}

  {#if open}
    <div
      class="tip"
      class:align-left={align === "left"}
      class:frame
      style:width={frame ? null : width}
      role="tooltip"
      data-hover-menu
      data-testid={testid ? `${testid}-tip` : undefined}
      transition:fade={{ duration: 140 }}
    >
      {#if title}<strong class="title">{title}</strong>{/if}
      {@render children()}
    </div>
  {/if}
</div>

<style>
  .bge-toptip {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex: none;
  }

  .counter {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.15rem 0.3rem;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font: inherit;
    cursor: default;
    outline: none;
  }

  .counter:focus-visible {
    outline: 1px solid var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
    outline-offset: 2px;
  }

  .opens {
    cursor: pointer;
  }

  .opens:hover {
    background: rgb(231 220 198 / 0.08);
  }

  .counter :global(strong) {
    font-size: 1.02rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .tip {
    position: absolute;
    top: calc(100% + 0.55rem);
    right: 0;
    z-index: var(--z-tooltip, 100);
    display: flex;
    flex-direction: column;
    gap: 0.38rem;
    max-height: 70vh;
    overflow: hidden;
    padding: 0.5rem 0.72rem 0.6rem;
    border-radius: 2px;
    background: var(--surface-manila, var(--slip, #e2dcc8));
    box-shadow: var(--shadow-slip, var(--slip-shadow, 0 8px 20px rgb(0 0 0 / 0.4)));
    color: var(--ink-paper, var(--slip-ink, #1c1915));
    font-size: 0.78rem;
    line-height: 1.32;
    white-space: normal;
    pointer-events: none;
  }

  .tip.align-left {
    right: auto;
    left: 0;
  }

  .tip.frame {
    align-items: center;
    gap: 0.45rem;
    max-height: none;
    overflow: visible;
    padding: 0.55rem 0.55rem 0.5rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
    border-radius: 6px;
    background: rgb(20 18 14 / 0.97);
    box-shadow: 0 1.2rem 3rem rgb(0 0 0 / 0.65);
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font-size: inherit;
    line-height: inherit;
  }

  .title {
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: 1.1rem;
    font-weight: 400;
  }
</style>
