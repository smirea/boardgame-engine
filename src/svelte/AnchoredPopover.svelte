<script lang="ts">
  import { holdToInspect } from "../browser/hold-to-inspect.ts";
  import { onDestroy, untrack, type Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import {
    anchoredTopLayer,
    claimTopLayer,
    releaseTopLayer,
    type TopLayerAlign,
    type TopLayerPlacement,
  } from "../browser/top-layer.ts";

  type Props = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
    trigger?: Snippet;
    anchor?: HTMLElement | null;
    children: Snippet;
    open?: boolean;
    pinned?: boolean;
    interactive?: boolean;
    retainOnActivation?: boolean;
    focusable?: boolean;
    exclusive?: boolean;
    delay?: number;
    closeDelay?: number;
    align?: TopLayerAlign;
    placement?: TopLayerPlacement;
    gap?: number | (() => number);
    margin?: number | (() => number);
    disabled?: boolean;
    role?: "tooltip" | "status" | "dialog";
    anchorClass?: string;
    ondismiss?: () => void;
  };

  let {
    trigger,
    anchor = null,
    children,
    open = $bindable(false),
    pinned = false,
    interactive = false,
    retainOnActivation = false,
    focusable = false,
    exclusive = true,
    delay,
    closeDelay = 140,
    align = "left",
    placement = "bottom",
    gap,
    margin,
    disabled = false,
    role = "tooltip",
    anchorClass = "",
    class: className = "",
    ondismiss,
    ...rest
  }: Props = $props();

  let triggerEl = $state<HTMLElement | null>(null);
  let popoverEl = $state<HTMLElement | null>(null);
  let suppressPreview = false;
  let openTimer: ReturnType<typeof setTimeout> | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;

  const anchorEl = $derived(anchor ?? triggerEl);

  function cancelTimers() {
    if (openTimer) {
      clearTimeout(openTimer);
      openTimer = null;
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }
  onDestroy(cancelTimers);

  function clearPreview() {
    cancelTimers();
    open = false;
  }

  function dismissAll() {
    clearPreview();
    if (pinned) ondismiss?.();
  }

  function dismissInspection() {
    suppressPreview = true;
    dismissAll();
  }

  function show() {
    if (disabled || pinned) return;
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (open || (interactive && !delay) || delay === 0) {
      open = true;
      return;
    }
    if (openTimer) return;
    openTimer = setTimeout(() => {
      openTimer = null;
      if (!anchorEl?.closest("[inert]")) open = true;
    }, delay ?? 110);
  }

  function inspect() {
    if (disabled || pinned) return false;
    cancelTimers();
    open = true;
    return true;
  }

  function scheduleClose() {
    cancelTimers();
    if (!interactive) {
      open = false;
      return;
    }
    closeTimer = setTimeout(() => {
      open = false;
      closeTimer = null;
    }, closeDelay);
  }

  function leaveSheet(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    const next = event.relatedTarget;
    if (!(next instanceof Node && anchorEl?.contains(next))) scheduleClose();
  }

  const visible = $derived(!disabled && (pinned || open) && Boolean(anchorEl));

  $effect(() => {
    if (disabled) untrack(dismissAll);
    else if (pinned) {
      suppressPreview = true;
      clearPreview();
    }
  });

  $effect(() => {
    const popover = popoverEl;
    if (!popover || !exclusive) return;
    untrack(() => claimTopLayer(dismissInspection, popover));
    return () => releaseTopLayer(dismissInspection);
  });

  function isDisabledTrigger(target: EventTarget | null) {
    return (
      target instanceof Element &&
      Boolean(anchorEl?.contains(target)) &&
      Boolean(target.closest('[aria-disabled="true"]'))
    );
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (
      (open || openTimer) &&
      !interactive &&
      !pinned &&
      (event.key === "Enter" || event.key === " ")
    ) {
      if (
        isDisabledTrigger(event.target) ||
        (retainOnActivation && event.target instanceof Node && anchorEl?.contains(event.target))
      ) {
        return;
      }
      dismissAll();
      return;
    }
    if (openTimer && event.key === "Escape") dismissInspection();
  }

  function handleWindowPointerDown(event: PointerEvent) {
    if (!visible && !openTimer) return;
    const target = event.target as Element | null;
    if (target && popoverEl?.contains(target)) return;
    if (
      isDisabledTrigger(target) ||
      (target && anchorEl?.contains(target) && (interactive || pinned || retainOnActivation))
    ) {
      return;
    }
    dismissAll();
  }

  function handleFocusIn(event: FocusEvent) {
    if (!focusable || disabled || pinned) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.matches(":focus-visible")) show();
  }

  function handleFocusOut(event: FocusEvent) {
    if (!focusable) return;
    const next = event.relatedTarget;
    if (
      next instanceof Node &&
      (anchorEl?.contains(next) || popoverEl?.contains(next))
    ) {
      return;
    }
    scheduleClose();
  }
</script>

<svelte:window
  onkeydown={handleWindowKeydown}
  onpointerdown={handleWindowPointerDown}
  onblur={dismissAll}
/>

{#snippet surface()}
  {#if visible}
    <div
      bind:this={popoverEl}
      class="bge-popover {className}"
      class:passthrough={!interactive}
      {role}
      onpointerenter={interactive ? show : undefined}
      onpointerleave={interactive ? leaveSheet : undefined}
      {@attach anchoredTopLayer(() => anchorEl, { align, placement, gap, margin })}
      {...rest}
    >
      {@render children()}
    </div>
  {/if}
{/snippet}

{#if trigger}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <span
    bind:this={triggerEl}
    class="bge-popover-anchor {anchorClass}"
    onpointerenter={() => {
      suppressPreview = pinned;
    }}
    onpointermove={(event) => {
      if (!suppressPreview && event.pointerType !== "touch") show();
    }}
    {@attach holdToInspect(inspect)}
    onpointerleave={(event) => { if (event.pointerType !== "touch") scheduleClose(); }}
    onfocusin={handleFocusIn}
    onfocusout={handleFocusOut}
    onclick={(event) => {
      if (isDisabledTrigger(event.target)) show();
      else if (
        event instanceof PointerEvent && event.pointerType === "touch" &&
        event.target instanceof Element && !popoverEl?.contains(event.target) &&
        !event.target.closest("button, a, [role=button], label, input, select, textarea")
      ) inspect();
    }}
  >
    {@render trigger()}
    {@render surface()}
  </span>
{:else}
  {@render surface()}
{/if}

<style>
  .bge-popover-anchor {
    position: relative;
    display: inline-flex;
    align-items: center;
    -webkit-touch-callout: none;
  }

  .bge-popover {
    position: fixed;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    overflow: visible;
    z-index: var(--z-tooltip, 100);
    animation: bge-popover-in var(--duration-fast, 140ms) var(--ease-mechanical, ease);
  }

  .bge-popover.passthrough {
    pointer-events: none;
  }

  @keyframes bge-popover-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
</style>
