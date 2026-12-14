<script lang="ts">
  import type { Snippet } from "svelte";
  import type { VoteChoice, Voter } from "../core/table.ts";
  import { pingableFromComponent } from "./pingable.ts";
  import VoteButton from "./VoteButton.svelte";

  type Props = {
    stamp?: string;
    headline: string;
    detail: string;
    yesLabel?: string;
    yesCaption?: string;
    noLabel?: string;
    noCaption?: string;
    yesVoters: readonly Voter[];
    noVoters: readonly Voter[];
    waiting: readonly string[];
    myVote: VoteChoice | null;
    hasNo: boolean;
    canVote?: boolean;
    canWithdraw?: boolean;
    withdrawLabel?: string;
    onvote: (choice: VoteChoice | null) => void;
    onwithdraw?: () => void;
    ping?: string;
    pingFallback?: string | readonly string[];
    feedbackName?: string;
    feedbackSource?: string;
    feedbackData?: () => unknown;
    testid?: string;
    voterList?: Snippet<[readonly Voter[], VoteChoice]>;
  };

  let {
    stamp = "Undo request",
    headline,
    detail,
    yesLabel = "Yes",
    yesCaption = "Allow this undo",
    noLabel = "No",
    noCaption = "Keep the move",
    yesVoters,
    noVoters,
    waiting,
    myVote,
    hasNo,
    canVote = true,
    canWithdraw = false,
    withdrawLabel = "Withdraw request",
    onvote,
    onwithdraw,
    ping = "undo-tribunal",
    pingFallback,
    feedbackName = "Undo tribunal",
    feedbackSource,
    feedbackData,
    testid = "undo-vote",
    voterList,
  }: Props = $props();

  function cast(choice: VoteChoice) {
    onvote(myVote === choice ? null : choice);
  }
</script>

<section
  class="bge-tribunal"
  data-testid={testid}
  {@attach pingableFromComponent(
    "@stefan.inc/boardgame-engine/svelte/UndoTribunal.svelte",
    ping
      ? {
          target: ping,
          fallback: pingFallback,
          name: feedbackName,
          source: feedbackSource,
          data: () => {
            const extra = feedbackData?.();
            const base = { headline, myVote, hasNo, waiting };
            if (extra && typeof extra === "object" && !Array.isArray(extra)) {
              return { ...base, ...(extra as Record<string, unknown>) };
            }
            return extra !== undefined ? { ...base, value: extra } : base;
          },
        }
      : null,
  )}
>
  {#if stamp}<span class="stamp">{stamp}</span>{/if}
  <h1>{headline}</h1>
  <p class="detail">{detail}</p>

  <div class="choices">
    <div class="option">
      <VoteButton
        label={yesLabel}
        caption={yesCaption}
        tally="voted yes"
        voters={voterList ? [] : yesVoters}
        on={myVote === "yes"}
        surface="outline"
        disabled={!canVote}
        onclick={() => cast("yes")}
        ping={ping ? `${ping}:yes` : undefined}
        testid={`${testid}-yes`}
      />
      {#if voterList}{@render voterList(yesVoters, "yes")}{/if}
    </div>
    <div class="option">
      <VoteButton
        label={noLabel}
        caption={noCaption}
        tally="voted no"
        voters={voterList ? [] : noVoters}
        on={myVote === "no"}
        surface="outline"
        tone="danger"
        disabled={!canVote}
        onclick={() => cast("no")}
        ping={ping ? `${ping}:no` : undefined}
        testid={`${testid}-no`}
      />
      {#if voterList}{@render voterList(noVoters, "no")}{/if}
    </div>
  </div>

  <p class="status" aria-live="polite">
    {#if hasNo && waiting.length}
      Someone voted no — waiting on {waiting.join(", ")} to settle.
    {:else if waiting.length}
      Unanimous agreement required. Waiting on {waiting.join(", ")}.
    {:else}
      Counting votes…
    {/if}
  </p>

  {#if canWithdraw && onwithdraw}
    <button
      type="button"
      class="withdraw"
      onclick={onwithdraw}
      data-testid={`cancel-${testid}`}
    >
      {withdrawLabel}
    </button>
  {/if}
</section>

<style>
  .bge-tribunal {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--bge-tribunal-gap, var(--space-4, 1rem));
    width: var(--bge-tribunal-width, min(36rem, 92vw));
    padding: var(--bge-tribunal-padding, 2rem 2.2rem 1.7rem);
    border: 2px solid color-mix(in srgb, var(--signal-danger, #a33126) 45%, transparent);
    border-radius: var(--bge-tribunal-radius, 3px);
    background: var(--bge-tribunal-bg, var(--surface-paper, var(--document, #e8dfc8)));
    color: var(--bge-tribunal-color, var(--ink-paper, var(--slip-ink, #1c1915)));
    box-shadow: var(--bge-tribunal-shadow, var(--shadow-document, 0 24px 56px rgb(0 0 0 / 0.6)));
    text-align: center;
    animation: bge-tribunal-slam 300ms var(--ease-mechanical, cubic-bezier(0.2, 0.9, 0.3, 1.12)) both;
  }

  @keyframes bge-tribunal-slam {
    from {
      opacity: 0;
      scale: 0.94;
      translate: 0 1rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bge-tribunal {
      animation: none;
    }
  }

  .stamp {
    padding: 0.2rem 0.65rem;
    border: 2px solid var(--signal-danger, #a33126);
    border-radius: 2px;
    color: var(--signal-danger, #a33126);
    font-size: var(--font-size-label, 0.875rem);
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    rotate: -1.5deg;
  }

  h1 {
    margin: 0;
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--bge-tribunal-title-size, var(--font-size-overlay-title, 1.75rem));
    font-weight: 700;
    line-height: 1.12;
  }

  .detail {
    max-width: 30rem;
    margin: 0;
    color: var(--ink-paper-muted, var(--slip-muted, #575042));
    font-size: var(--font-size-body, 1rem);
    line-height: 1.4;
  }

  .choices {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3, 0.75rem);
    width: 100%;
  }

  .option {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2, 0.5rem);
  }

  .status {
    margin: 0;
    color: var(--ink-paper-muted, var(--slip-muted, #575042));
    font-size: var(--font-size-label, 0.875rem);
  }

  .withdraw {
    padding: 0.25rem 0.5rem;
    border: 0;
    background: none;
    color: var(--ink-paper-muted, var(--slip-muted, #575042));
    font: inherit;
    font-size: var(--font-size-label, 0.875rem);
    text-decoration: underline;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  .withdraw:hover {
    color: var(--ink-paper, var(--slip-ink, #1c1915));
  }
</style>
