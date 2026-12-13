<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import { fade } from "svelte/transition";
  import { DEFAULT_REPLAY_KEYS } from "../core/replay.ts";
  import type { ReplayMarker } from "../core/replay.ts";

  type MarkerShape = "diamond" | "star" | "circle" | "flag";

  type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
    frame: number;
    total: number;
    turn: number;
    clock?: string;
    markers?: readonly ReplayMarker[];
    markerDescriptions?: Readonly<Record<string, string>>;
    markerColors?: Readonly<Record<string, string>>;
    markerShapes?: Readonly<Record<string, MarkerShape>>;
    turnKind?: string;
    playing: boolean;
    speed: number;
    bubbles?: boolean;
    panel?: boolean;
    follow?: string | null;
    keysOpen?: boolean;
    shortcuts?: readonly [string, string][];
    onseek: (frame: number) => void;
    onplay: () => void;
    onspeed: () => void;
    onturn: (direction: -1 | 1) => void;
    onbubbles?: () => void;
    onpanel?: () => void;
    onkeys?: () => void;
    onunfollow?: () => void;
  };

  let {
    frame,
    total,
    turn,
    clock = "",
    markers = [],
    markerDescriptions = {},
    markerColors = {},
    markerShapes = {},
    turnKind = "turn",
    playing,
    speed,
    bubbles,
    panel,
    follow = null,
    keysOpen = false,
    shortcuts = DEFAULT_REPLAY_KEYS,
    onseek,
    onplay,
    onspeed,
    onturn,
    onbubbles,
    onpanel,
    onkeys,
    onunfollow,
    class: className = "",
    ...rest
  }: Props = $props();

  const at = (value: number) => `${(value / Math.max(1, total)) * 100}%`;
  const turns = $derived(markers.filter((marker) => marker.kind === turnKind));
  const events = $derived(markers.filter((marker) => marker.kind !== turnKind));

  let highlighted = $state.raw<ReplayMarker | null>(null);
  const hint = $derived.by(() => {
    const marker = highlighted;
    if (!marker) return null;
    const group = marker.kind === turnKind ? turns : events;
    const entries = group.filter((other) => other.frame === marker.frame);
    if (!entries.some((entry) => entry.kind === marker.kind && entry.label === marker.label)) return null;
    return { frame: marker.frame, entries };
  });

  $effect(() => {
    if (!hint) highlighted = null;
  });
</script>

<footer class="bge-transport {className}" data-testid="transport" {...rest}>
  <div class="buttons">
    <button type="button" onclick={() => onseek(0)} aria-label="Start"><i class="icon first"></i></button>
    <button type="button" onclick={() => onturn(-1)} aria-label="Previous turn"
      ><i class="icon back2"></i></button
    >
    <button type="button" onclick={() => onseek(frame - 1)} aria-label="Step back" data-testid="step-back"
      ><i class="icon back"></i></button
    >
    <button
      type="button"
      class="play"
      onclick={onplay}
      aria-label={playing ? "Pause" : "Play"}
      data-testid="play"
      ><i class="icon" class:pause={playing} class:forward={!playing}></i></button
    >
    <button
      type="button"
      onclick={() => onseek(frame + 1)}
      aria-label="Step forward"
      data-testid="step-forward"><i class="icon forward"></i></button
    >
    <button
      type="button"
      onclick={() => onturn(1)}
      aria-label="Next turn"
      data-testid="next-turn"><i class="icon fwd2"></i></button
    >
    <button type="button" onclick={() => onseek(total)} aria-label="End"><i class="icon last"></i></button>
    <button type="button" class="speed" onclick={onspeed} data-testid="speed">{speed}×</button>
  </div>

  <div class="scrubber">
    <div class="pins">
      {#each events as marker (`${marker.frame}:${marker.kind}:${marker.label}`)}
        <button
          type="button"
          class="pin shape-{markerShapes[marker.kind] ?? 'diamond'}"
          class:passed={marker.frame <= frame}
          style:left={at(marker.frame)}
          style:background={markerColors[marker.kind]}
          aria-label={marker.label}
          onclick={() => onseek(marker.frame)}
          onpointerenter={() => (highlighted = marker)}
          onpointerleave={() => (highlighted = null)}
          onfocus={() => (highlighted = marker)}
          onblur={() => (highlighted = null)}
          data-testid="marker-{marker.kind}"
        ></button>
      {/each}
    </div>
    <div class="rail">
      <div class="filled" style:width={at(frame)}></div>
      {#each turns as marker (marker.frame)}
        <button
          type="button"
          class="tick"
          style:left={at(marker.frame)}
          aria-label={marker.label}
          onclick={() => onseek(marker.frame)}
          onpointerenter={() => (highlighted = marker)}
          onpointerleave={() => (highlighted = null)}
          onfocus={() => (highlighted = marker)}
          onblur={() => (highlighted = null)}
          data-testid="marker-turn"
        ></button>
      {/each}
      <input
        type="range"
        min="0"
        max={total}
        value={frame}
        oninput={(event) => onseek(Number(event.currentTarget.value))}
        aria-label="Position in the game"
        data-testid="scrub"
      />
    </div>
    {#if hint}
      <div
        class="hint"
        style:left={at(hint.frame)}
        style:--shift={`${-Math.min(100, Math.max(0, ((hint.frame / Math.max(1, total)) * 100 - 10) * 1.25))}%`}
        role="tooltip"
        data-testid="marker-hint"
        in:fade={{ duration: 90 }}
      >
        {#each hint.entries as entry (`${entry.kind}:${entry.label}`)}
          <p>
            <i
              class="pin shape-{markerShapes[entry.kind] ?? 'diamond'}"
              style:background={markerColors[entry.kind]}
            ></i>
            <strong>{entry.label}</strong>
            {#if markerDescriptions[entry.kind]}
              <span>{markerDescriptions[entry.kind]}</span>
            {/if}
          </p>
        {/each}
        <small>Click to jump here</small>
      </div>
    {/if}
  </div>

  <div class="where" data-testid="where">
    <strong>{frame} / {total}</strong>
    <span>{turn ? `Turn ${turn}` : "Setup"}{clock ? `, ${clock}` : ""}</span>
  </div>

  <div class="toggles">
    {#if follow && onunfollow}
      <button type="button" class="chip on" onclick={onunfollow}>Following {follow}</button>
    {/if}
    {#if onbubbles && bubbles !== undefined}
      <button
        type="button"
        class="chip"
        class:on={bubbles}
        onclick={onbubbles}
        data-testid="toggle-bubbles">Bubbles</button
      >
    {/if}
    {#if onpanel && panel !== undefined}
      <button
        type="button"
        class="chip"
        class:on={panel}
        onclick={onpanel}
        data-testid="toggle-panel">Panel</button
      >
    {/if}
    {#if onkeys}
      <button
        type="button"
        class="chip key"
        class:on={keysOpen}
        onclick={onkeys}
        aria-label="Keyboard shortcuts">?</button
      >
    {/if}
  </div>

  {#if keysOpen}
    <dl class="keys" transition:fade={{ duration: 120 }} data-testid="keys">
      {#each shortcuts as [key, what] (key)}
        <dt>{key}</dt>
        <dd>{what}</dd>
      {/each}
    </dl>
  {/if}
</footer>

<style>
  .bge-transport {
    position: absolute;
    inset: auto 0 0 0;
    height: var(--bge-transport-height, var(--bar, 3.4rem));
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0 0.9rem;
    border-top: 1px solid var(--border-subtle, var(--line, rgb(255 255 255 / 0.14)));
    background: var(--surface-chrome, var(--chrome, #181d22));
    color: var(--ink-primary, var(--ink, #e2dcc8));
    z-index: var(--z-host, 90);
  }

  .buttons,
  .toggles {
    display: flex;
    align-items: center;
    gap: 0.2rem;
  }

  button {
    border: 1px solid var(--border-subtle, var(--line, rgb(255 255 255 / 0.14)));
    border-radius: 2px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .buttons button {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
  }

  button:hover {
    border-color: var(--border-strong, var(--line-strong, rgb(255 255 255 / 0.3)));
    background: var(--wash-subtle, var(--wash, rgb(255 255 255 / 0.06)));
  }

  .buttons .play {
    width: 2.6rem;
    height: 2.3rem;
    margin: 0 0.15rem;
    border-color: var(--surface-paper, var(--paper, #e2dcc8));
    background: var(--surface-paper, var(--paper, #e2dcc8));
    color: var(--ink-paper, var(--paper-ink, #1c1915));
  }

  .buttons .speed {
    width: 2.9rem;
    margin-left: 0.4rem;
    font-size: var(--font-size-control, 0.85rem);
    font-weight: 600;
  }

  .icon {
    position: relative;
    display: block;
    width: 0.7rem;
    height: 0.7rem;
    background: currentColor;
  }

  .icon.forward {
    clip-path: polygon(0 0, 100% 50%, 0 100%);
  }

  .icon.back {
    clip-path: polygon(100% 0, 0 50%, 100% 100%);
  }

  .icon.pause {
    border-inline: 0.24rem solid currentColor;
    background: none;
  }

  .icon.fwd2 {
    width: 0.9rem;
    clip-path: polygon(0 0, 50% 50%, 50% 0, 100% 50%, 50% 100%, 50% 50%, 0 100%);
  }

  .icon.back2 {
    width: 0.9rem;
    clip-path: polygon(100% 0, 50% 50%, 50% 0, 0 50%, 50% 100%, 50% 50%, 100% 100%);
  }

  .icon.last {
    clip-path: polygon(0 0, 75% 50%, 75% 0, 100% 0, 100% 100%, 75% 100%, 75% 50%, 0 100%);
  }

  .icon.first {
    clip-path: polygon(100% 0, 25% 50%, 25% 0, 0 0, 0 100%, 25% 100%, 25% 50%, 100% 100%);
  }

  .scrubber {
    position: relative;
    flex: 1;
    min-width: 8rem;
    height: 100%;
  }

  .pins {
    position: absolute;
    inset: 0.35rem 0 auto;
    height: 0.9rem;
  }

  .pin {
    position: absolute;
    top: 0;
    width: 0.7rem;
    height: 0.7rem;
    padding: 0;
    border: 0;
    background: var(--ink-muted, var(--muted, #939da6));
    translate: -50% 0;
    clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
    opacity: 0.55;
    transition:
      opacity 150ms ease,
      scale 150ms ease;
  }

  .pin.passed,
  .pin:hover {
    opacity: 1;
  }

  .pin:hover {
    scale: 1.4;
  }

  .pin.shape-star {
    width: 0.85rem;
    height: 0.85rem;
    clip-path: polygon(
      50% 0,
      62% 35%,
      100% 38%,
      70% 60%,
      80% 100%,
      50% 78%,
      20% 100%,
      30% 60%,
      0 38%,
      38% 35%
    );
  }

  .pin.shape-circle {
    clip-path: circle(45%);
  }

  .pin.shape-flag {
    width: 0.8rem;
    height: 0.9rem;
    clip-path: polygon(0 0, 100% 25%, 18% 50%, 18% 100%, 0 100%);
  }

  .rail {
    position: absolute;
    inset: auto 0 0.9rem;
    height: 0.8rem;
  }

  .rail::before,
  .filled {
    content: "";
    position: absolute;
    left: 0;
    top: 50%;
    height: 3px;
    translate: 0 -50%;
    border-radius: 2px;
    pointer-events: none;
  }

  .rail::before {
    right: 0;
    background: var(--border-strong, var(--line-strong, rgb(255 255 255 / 0.28)));
  }

  .filled {
    background: var(--surface-paper, var(--paper, #e2dcc8));
  }

  .tick {
    position: absolute;
    top: 0.85rem;
    width: 0.6rem;
    height: 0.7rem;
    padding: 0;
    border: 0;
    background: linear-gradient(
        var(--ink-muted, var(--muted, #939da6)),
        var(--ink-muted, var(--muted, #939da6))
      )
      center / 2px 0.45rem no-repeat;
    translate: -50% 0;
  }

  .tick:hover,
  .tick:focus-visible {
    background-image: linear-gradient(currentColor, currentColor);
    background-size: 2px 0.65rem;
  }

  .hint {
    position: absolute;
    bottom: calc(100% - 0.2rem);
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    width: max-content;
    max-width: 17rem;
    padding: 0.45rem 0.6rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(255 255 255 / 0.28)));
    border-radius: 3px;
    background: var(--surface-panel-solid, var(--panel-solid, #181d22));
    box-shadow: 0 0.6rem 1.6rem rgb(0 0 0 / 0.5);
    font-size: var(--font-size-label, 0.78rem);
    line-height: 1.3;
    translate: var(--shift) 0;
    pointer-events: none;
  }

  .hint p {
    display: grid;
    grid-template-columns: 0.9rem 1fr;
    gap: 0.1rem 0.4rem;
    align-items: center;
    margin: 0;
  }

  .hint .pin {
    position: static;
    translate: none;
    opacity: 1;
  }

  .hint strong {
    font-weight: 600;
  }

  .hint span {
    grid-column: 2;
    color: var(--ink-muted, var(--muted, #939da6));
  }

  .hint small {
    color: var(--ink-muted, var(--muted, #939da6));
    font-size: var(--font-size-label, 0.7rem);
    font-style: italic;
  }

  input[type="range"] {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    background: none;
    appearance: none;
    cursor: pointer;
  }

  input[type="range"]::-webkit-slider-runnable-track {
    height: 100%;
    background: none;
  }

  input[type="range"]::-webkit-slider-thumb {
    width: 0.85rem;
    height: 0.85rem;
    margin-top: -0.02rem;
    border: 2px solid var(--surface-chrome, var(--chrome, #181d22));
    border-radius: 50%;
    background: var(--surface-paper, var(--paper, #e2dcc8));
    appearance: none;
  }

  input[type="range"]::-moz-range-thumb {
    width: 0.85rem;
    height: 0.85rem;
    border: 2px solid var(--surface-chrome, var(--chrome, #181d22));
    border-radius: 50%;
    background: var(--surface-paper, var(--paper, #e2dcc8));
  }

  .where {
    display: flex;
    flex-direction: column;
    min-width: 7.5rem;
    font-size: var(--font-size-telemetry, 0.74rem);
    line-height: 1.25;
    font-variant-numeric: tabular-nums;
  }

  .where span {
    color: var(--ink-muted, var(--muted, #939da6));
  }

  .chip {
    padding: 0.25rem 0.6rem;
    color: var(--ink-muted, var(--muted, #939da6));
    font-size: var(--font-size-label, 0.78rem);
  }

  .chip.on {
    border-color: var(--border-strong, var(--line-strong, rgb(255 255 255 / 0.28)));
    color: var(--ink-primary, var(--ink, #e2dcc8));
  }

  .chip.key {
    width: 1.8rem;
    padding: 0.25rem 0;
    font-weight: 700;
  }

  .keys {
    position: absolute;
    right: 0.9rem;
    bottom: calc(100% + 0.5rem);
    display: grid;
    grid-template-columns: auto auto;
    gap: 0.25rem 0.9rem;
    margin: 0;
    padding: 0.7rem 0.9rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(255 255 255 / 0.28)));
    border-radius: 3px;
    background: var(--surface-panel-solid, var(--panel-solid, #181d22));
    box-shadow: 0 1rem 2.5rem rgb(0 0 0 / 0.5);
    font-size: var(--font-size-control, 0.8rem);
  }

  .keys dt {
    color: var(--surface-paper, var(--paper, #e2dcc8));
    font-weight: 600;
    text-align: right;
  }

  .keys dd {
    margin: 0;
    color: var(--ink-muted, var(--muted, #939da6));
  }
</style>
