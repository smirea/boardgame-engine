<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { fade } from "svelte/transition";
  import { anchoredTopLayer } from "../browser/top-layer.ts";
  import { touchPreview } from "../browser/touch-preview.ts";
  import { keepViewState } from "./context.ts";
  import { pingableFromComponent } from "./pingable.ts";

  type Props = Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> & {
    name?: string;
    label: string;
    testid?: string;
    open?: boolean;
    onopen?: () => void;
    dest?: string;
    ping?: string;
    pingFallback?: string | readonly string[];
    feedbackName?: string;
    feedbackSource?: string;
    feedbackData?: () => unknown;
    title?: string;
    width?: string;
    align?: "left" | "right";
    frame?: boolean;
    topLayer?: boolean;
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
    pingFallback,
    feedbackName,
    feedbackSource,
    feedbackData,
    title,
    width = "19.5rem",
    align = "right",
    frame = false,
    topLayer = false,
    element = $bindable<HTMLElement | null | undefined>(undefined),
    class: className = "",
    counter,
    children,
    ...rest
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

  let inspecting = $state(false);
  const preview = touchPreview(".counter", (node) => {
    inspecting = !!node;
    open = inspecting;
  });
  const hover = {
    onpointerenter: (event: PointerEvent) => {
      if (event.pointerType !== "touch") open = true;
    },
    onpointerleave: (event: PointerEvent) => {
      if (event.pointerType !== "touch") open = false;
    },
    onfocus: () => {
      open = true;
    },
    onblur: () => {
      if (!inspecting) open = false;
    },
  };
  const pingAttachment = $derived(
    pingableFromComponent(
      "@stefan.inc/boardgame-engine/svelte/TopTip.svelte",
      ping
        ? {
            target: ping,
            fallback: pingFallback,
            name: feedbackName ?? (title || label || name),
            source: feedbackSource,
            data: () => {
              const extra = feedbackData?.();
              const base = {
                ...(name ? { name } : {}),
                label,
                open,
              };
              if (extra && typeof extra === "object" && !Array.isArray(extra)) {
                return { ...base, ...(extra as Record<string, unknown>) };
              }
              return extra !== undefined ? { ...base, value: extra } : base;
            },
          }
        : null,
    ),
  );
</script>

<div class="bge-toptip {className}" {@attach preview} {...rest}>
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
      aria-label={label}
      aria-expanded={open}
      {@attach pingAttachment}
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
      aria-label={label}
      aria-expanded={open}
      {@attach pingAttachment}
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
      class:top-layer={topLayer || inspecting}
      class:inspecting
      style:width={frame ? null : width}
      role="tooltip"
      data-hover-menu
      data-testid={testid ? `${testid}-tip` : undefined}
      transition:fade={{ duration: 140 }}
      {@attach topLayer || inspecting ? anchoredTopLayer(() => element, { align }) : undefined}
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
    font-size: var(--font-size-body, 1.02rem);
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
    background: var(--surface-paper, var(--slip, #e2dcc8));
    box-shadow: var(--shadow-slip, var(--slip-shadow, 0 8px 20px rgb(0 0 0 / 0.4)));
    color: var(--ink-paper, var(--slip-ink, #1c1915));
    font-size: var(--font-size-label, 0.78rem);
    line-height: 1.32;
    white-space: normal;
    pointer-events: none;
  }

  .tip.top-layer {
    position: fixed;
    top: auto;
    right: auto;
    margin: 0;
    border: 0;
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

  .tip.inspecting {
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 5rem);
    overflow: auto;
    overscroll-behavior: contain;
    pointer-events: auto;
  }

  @media (pointer: coarse) {
    .counter {
      min-width: 36px;
      min-height: 36px;
      justify-content: center;
    }
  }

  .title {
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--font-size-card-title, 1.1rem);
    font-weight: 400;
  }
</style>
