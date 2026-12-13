<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";
  import type { Voter } from "../core/table.ts";
  import { pingableFromComponent } from "./pingable.ts";

  type Props = Omit<HTMLButtonAttributes, "disabled" | "onclick" | "children"> & {
    label: string;
    tally: string;
    voters: readonly Voter[];
    on: boolean;
    onclick: () => void;
    caption?: string;
    disabled?: boolean;
    surface?: "solid" | "outline";
    tone?: "good" | "danger";
    warn?: boolean;
    showCheck?: boolean;
    ping?: string;
    pingFallback?: string | readonly string[];
    feedbackName?: string;
    feedbackSource?: string;
    feedbackData?: () => unknown;
    testid?: string;
  };

  let {
    label,
    tally,
    voters,
    on,
    onclick,
    caption,
    disabled = false,
    surface = "solid",
    tone = "good",
    warn = false,
    showCheck = true,
    ping,
    pingFallback,
    feedbackName,
    feedbackSource,
    feedbackData,
    testid,
    class: className = "",
    ...rest
  }: Props = $props();

  const agreed = $derived(voters.filter((voter) => voter.voted));
  const count = $derived(agreed.length);
  const summary = $derived(
    `${count} of ${voters.length} ${tally}${count ? `: ${agreed.map((voter) => voter.name).join(", ")}` : ""}`,
  );
</script>

<button
  type="button"
  class="bge-vote {surface} {tone} {className}"
  class:on
  class:warn
  aria-pressed={on}
  {disabled}
  {onclick}
  data-testid={testid}
  {...rest}
  {@attach pingableFromComponent(
    "@stefan.inc/boardgame-engine/svelte/VoteButton.svelte",
    ping
      ? {
          target: ping,
          fallback: pingFallback,
          name: feedbackName ?? label,
          source: feedbackSource,
          data: () => {
            const extra = feedbackData?.();
            const base = {
              label,
              count,
              of: voters.length,
              on,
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
  <span class="label"
    >{label}{#if on && showCheck}<span class="check" aria-hidden="true">✓</span>{/if}</span
  >
  {#if caption}<span class="caption">{caption}</span>{/if}
  {#if voters.length > 1}
    <span class="pips" role="img" aria-label={summary}>
      {#each voters as voter (voter.player)}
        <i class:voted={voter.voted} style:--seat={voter.color}></i>
      {/each}
    </span>
  {/if}
</button>

<style>
  .bge-vote {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--bge-vote-gap, 0.35rem);
    min-width: var(--bge-vote-min-width, 11rem);
    padding: var(--bge-vote-padding, 0.45rem 1.4rem);
    border-radius: var(--bge-vote-radius, 3px);
    font: inherit;
    cursor: pointer;
    transition:
      background var(--duration-fast, 150ms) var(--ease-mechanical, ease),
      border-color var(--duration-fast, 150ms) var(--ease-mechanical, ease),
      color var(--duration-fast, 150ms) var(--ease-mechanical, ease);
  }

  .bge-vote:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .solid {
    border: var(--bge-vote-border, 2px solid var(--surface-paper, var(--paper, #dccfb2)));
    background: var(--bge-vote-bg, var(--surface-paper, var(--paper, #dccfb2)));
    box-shadow: var(--bge-vote-shadow, 0 0.7rem 1.8rem rgb(0 0 0 / 0.5));
    color: var(--bge-vote-color, var(--ink-paper, var(--paper-ink, #2a2017)));
  }

  .solid:hover:not(:disabled) {
    background: var(--bge-vote-hover-bg, var(--bge-vote-bg, var(--surface-paper, var(--paper, #dccfb2))));
    border-color: var(--bge-vote-hover-border, var(--bge-vote-hover-bg, var(--surface-paper, var(--paper, #dccfb2))));
    color: var(--bge-vote-hover-color, var(--bge-vote-color, var(--ink-paper, var(--paper-ink, #2a2017))));
    filter: var(--bge-vote-hover-filter, brightness(1.06));
  }

  .outline {
    flex: 1;
    border: var(--bge-vote-outline-border, 1.5px solid var(--border-paper, rgb(42 32 23 / 0.4)));
    background: var(--bge-vote-outline-bg, rgb(42 32 23 / 0.04));
    color: var(--bge-vote-outline-color, var(--ink-paper, var(--slip-ink, #2a2017)));
  }

  .outline:hover:not(:disabled) {
    border-color: var(--ink-paper, var(--slip-ink, #2a2017));
    background: rgb(42 32 23 / 0.1);
  }

  .bge-vote.good.on {
    border-color: var(--bge-vote-on-border, var(--signal-positive, var(--ink-good, #3d6b55)));
    background: var(--bge-vote-on-bg, var(--signal-positive, var(--ink-good, #3d6b55)));
    color: var(--bge-vote-on-color, #f3ecdc);
  }

  .bge-vote.danger.on {
    border-color: var(--bge-vote-danger-border, var(--signal-danger, var(--danger, #a33126)));
    background: var(--bge-vote-danger-bg, var(--signal-danger, var(--danger, #a33126)));
    color: var(--bge-vote-danger-color, #f7efe2);
  }

  .bge-vote.warn:not(.on) {
    border-color: var(--bge-vote-warn-border, var(--signal-warning, var(--warn, #d6a549)));
    background: var(--bge-vote-warn-bg, var(--signal-warning, var(--warn, #d6a549)));
    color: var(--bge-vote-warn-color, var(--ink-paper, #1c140a));
  }

  .label {
    font-family: var(--bge-vote-font-family, var(--font-display, ui-sans-serif, system-ui, sans-serif));
    font-size: var(--bge-vote-font-size, var(--font-size-sheet-title, 1.35rem));
    font-weight: var(--bge-vote-font-weight, inherit);
    font-style: var(--bge-vote-font-style, normal);
    letter-spacing: var(--bge-vote-letter-spacing, normal);
    text-transform: var(--bge-vote-text-transform, none);
    line-height: var(--bge-vote-line-height, 1.05);
  }

  .check {
    margin-left: 0.35em;
    font-size: var(--bge-vote-check-size, 0.85em);
  }

  .caption {
    font-size: var(--bge-vote-caption-size, var(--font-size-label, 0.78rem));
    opacity: 0.8;
  }

  .pips {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
  }

  .pips i {
    flex: none;
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1.5px currentColor;
    opacity: 0.45;
    transition:
      background 220ms ease,
      box-shadow 220ms ease,
      opacity 220ms ease;
  }

  .pips i.voted {
    background: var(--seat);
    box-shadow:
      inset 0 0 0 1.5px rgb(255 252 242 / 0.75),
      0 0 0.45rem var(--seat);
    opacity: 1;
  }
</style>
