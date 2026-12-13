<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import { fly } from "svelte/transition";
  import type { ReplayCaptionStep } from "../core/replay.ts";

  type Props = Omit<HTMLAttributes<HTMLDivElement>, "color" | "children"> & {
    step: ReplayCaptionStep | null;
    color?: string | null;
    maxResults?: number;
  };

  let {
    step,
    color = null,
    maxResults = 3,
    class: className = "",
    ...rest
  }: Props = $props();

  const results = $derived(
    (step?.results ?? [])
      .filter((line) => line.tone !== "head" && line.text !== step?.text)
      .slice(0, maxResults),
  );
</script>

{#if step}
  {#key step.frame}
    <div
      class="bge-caption {className}"
      style:--who={color ?? "var(--ink-paper-muted, var(--paper-muted, #6a6258))"}
      in:fly={{ y: 8, duration: 220 }}
      data-testid="caption"
      {...rest}
    >
      <p class="line">
        {#if step.who}<strong>{step.who}</strong>{/if}
        <span>{step.text}</span>
        {#if step.by}<small>{step.by}</small>{/if}
      </p>
      {#if results.length}
        <p class="results">
          {#each results as line, index (`${index}:${line.tone}:${line.text}`)}
            <span class={line.tone}>{line.text}</span>
          {/each}
        </p>
      {/if}
    </div>
  {/key}
{/if}

<style>
  .bge-caption {
    position: absolute;
    bottom: var(--bge-caption-bottom, 0.8rem);
    left: 50%;
    z-index: calc(var(--z-dock, 35) - 1);
    max-width: var(--bge-caption-max-width, min(36rem, calc(100% - 4rem)));
    padding: 0.4rem 0.9rem 0.45rem 0.8rem;
    border-left: 0.35rem solid var(--who);
    border-radius: 2px;
    background: var(--surface-paper, var(--slip, #e2dcc8));
    box-shadow: var(--shadow-slip, var(--slip-shadow, 0 8px 20px rgb(0 0 0 / 0.4)));
    color: var(--ink-paper, var(--slip-ink, #1c1915));
    transform: translateX(-50%);
    pointer-events: none;
  }

  .line {
    display: flex;
    align-items: baseline;
    gap: 0.45rem;
    margin: 0;
    font-size: var(--font-size-body, 0.95rem);
    line-height: 1.25;
  }

  .line span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    flex: none;
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--font-size-card-title, 1.15rem);
    font-weight: 400;
  }

  small {
    flex: none;
    margin-left: auto;
    padding-left: 0.6rem;
    color: var(--ink-paper-muted, var(--slip-muted, #575042));
    font-size: var(--font-size-label, 0.75rem);
  }

  .results {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.8rem;
    margin: 0.15rem 0 0;
    color: var(--ink-paper-muted, var(--slip-muted, #575042));
    font-size: var(--font-size-label, 0.78rem);
  }

  .results .bad {
    color: var(--signal-danger-deep, var(--ink-danger, #a63406));
  }

  .results .good {
    color: var(--signal-positive, var(--ink-good, #2f6e5c));
  }
</style>
