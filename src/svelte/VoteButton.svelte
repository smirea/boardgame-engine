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
    >{label}{#if on}<span class="check" aria-hidden="true">✓</span>{/if}</span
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
    gap: 0.35rem;
    min-width: 11rem;
    padding: 0.45rem 1.4rem;
    border-radius: 3px;
    font: inherit;
    cursor: pointer;
    transition:
      background 150ms ease,
      border-color 150ms ease,
      color 150ms ease;
  }

  .bge-vote:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .solid {
    border: 2px solid var(--surface-paper, var(--paper, #dccfb2));
    background: var(--surface-paper, var(--paper, #dccfb2));
    box-shadow: 0 0.7rem 1.8rem rgb(0 0 0 / 0.5);
    color: var(--ink-paper, var(--paper-ink, #2a2017));
  }

  .solid:hover:not(:disabled) {
    filter: brightness(1.06);
  }

  .outline {
    flex: 1;
    border: 1.5px solid var(--border-paper, rgb(42 32 23 / 0.4));
    background: rgb(42 32 23 / 0.04);
    color: var(--ink-paper, var(--slip-ink, #2a2017));
  }

  .outline:hover:not(:disabled) {
    border-color: var(--ink-paper, var(--slip-ink, #2a2017));
    background: rgb(42 32 23 / 0.1);
  }

  .bge-vote.good.on {
    border-color: var(--signal-positive, var(--ink-good, #3d6b55));
    background: var(--signal-positive, var(--ink-good, #3d6b55));
    color: #f3ecdc;
  }

  .bge-vote.danger.on {
    border-color: var(--signal-danger, var(--danger, #a33126));
    background: var(--signal-danger, var(--danger, #a33126));
    color: #f7efe2;
  }

  .bge-vote.warn:not(.on) {
    border-color: var(--signal-warning, var(--warn, #d6a549));
    background: var(--signal-warning, var(--warn, #d6a549));
    color: #1c140a;
  }

  .label {
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: 1.35rem;
    line-height: 1.05;
  }

  .check {
    margin-left: 0.35em;
    font-size: 0.8em;
  }

  .caption {
    font-size: 0.78rem;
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
