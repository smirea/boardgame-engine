<script lang="ts">
  import { fade } from "svelte/transition";
  import type { AudioSettings } from "./audio-settings.svelte.ts";

  type Props = {
    settings: AudioSettings;
    title?: string;
    showVoice?: boolean;
    musicLabel?: string;
    sfxLabel?: string;
    voiceLabel?: string;
    onclick?: () => void;
  };

  let {
    settings,
    title = "Audio",
    showVoice = true,
    musicLabel = "Ambient music",
    sfxLabel = "Tabletop SFX",
    voiceLabel = "Voice",
    onclick,
  }: Props = $props();

  let open = $state(false);
  let wrap = $state<HTMLElement>();

  function onDocClick(event: PointerEvent) {
    if (open && wrap && !wrap.contains(event.target as Node)) open = false;
  }

  // Opens in the browser top layer (`popover="manual"`) so it never hides behind modals or covers.
  function hang(mixer: HTMLElement) {
    if (!wrap) return;
    const anchor = wrap.getBoundingClientRect();
    mixer.style.top = `${anchor.bottom + 8}px`;
    mixer.style.right = `${document.documentElement.clientWidth - anchor.right}px`;
    if (typeof mixer.showPopover === "function") mixer.showPopover();
  }
</script>

<svelte:window onpointerdown={onDocClick} />

<div class="bge-audio-wrap" bind:this={wrap}>
  <button
    type="button"
    class="audio-btn"
    class:muted={settings.muted}
    aria-label={settings.muted ? "Audio muted — open mixer" : "Audio controls"}
    aria-expanded={open}
    data-testid="audio-toggle"
    onclick={() => {
      open = !open;
      onclick?.();
    }}
  >
    {#if settings.muted}
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="M2.5 6.8h3l4-3.3v11l-4-3.3h-3Z" />
        <path d="M12.2 6.5 16 11.5M16 6.5l-3.8 5" />
      </svg>
    {:else}
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="M2.5 6.8h3l4-3.3v11l-4-3.3h-3Z" />
        <path d="M12.2 6.3a3.6 3.6 0 0 1 0 5.4M14.3 4.3a6.5 6.5 0 0 1 0 9.4" />
      </svg>
    {/if}
  </button>

  {#if open}
    <div
      class="mixer"
      popover="manual"
      role="dialog"
      aria-label={`${title} settings`}
      transition:fade={{ duration: 130 }}
      {@attach hang}
    >
      <header>
        <strong>{title}</strong>
        <button
          type="button"
          class="mute-pill"
          class:on={settings.muted}
          onclick={() => settings.toggleMute()}
          data-testid="audio-mute"
        >
          {settings.muted ? "Unmute" : "Mute all"}
        </button>
      </header>

      <label class="slider">
        <span>Master</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.master}
          oninput={(event) => settings.setMaster(Number(event.currentTarget.value))}
        />
      </label>
      <label class="slider">
        <span>{musicLabel}</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.music}
          oninput={(event) => settings.setMusic(Number(event.currentTarget.value))}
        />
      </label>
      <label class="slider">
        <span>{sfxLabel}</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.sfx}
          oninput={(event) => settings.setSfx(Number(event.currentTarget.value))}
        />
      </label>
      {#if showVoice}
        <label class="slider">
          <span>{voiceLabel}</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.voice}
            oninput={(event) => settings.setVoice(Number(event.currentTarget.value))}
          />
        </label>

        <div class="toggles">
          <button
            type="button"
            class="chip"
            class:active={settings.voiceEnabled}
            aria-pressed={settings.voiceEnabled}
            onclick={() => settings.toggleVoice()}
          >
            {voiceLabel}: {settings.voiceEnabled ? "On" : "Off"}
          </button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .bge-audio-wrap {
    position: relative;
    display: inline-flex;
  }

  .audio-btn {
    display: inline-grid;
    place-items: center;
    width: 1.9rem;
    height: 1.65rem;
    padding: 0;
    border: 1px solid var(--border-subtle, var(--line, rgb(226 220 200 / 0.16)));
    border-radius: 2px;
    background: transparent;
    color: var(--ink-primary, var(--ink, #e2dcc8));
    cursor: pointer;
  }

  .audio-btn:hover {
    border-color: var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
  }

  .audio-btn.muted {
    color: var(--ink-muted, var(--muted, #939da6));
    opacity: 0.72;
  }

  .audio-btn svg {
    width: 1rem;
    height: 1rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .mixer {
    position: fixed;
    inset: auto;
    margin: 0;
    overflow: visible;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    width: 15.5rem;
    padding: 0.75rem 0.85rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
    border-radius: 4px;
    background: var(--surface-panel-solid, var(--panel-solid, #181d22));
    box-shadow: 0 1.2rem 2.8rem rgb(0 0 0 / 0.6);
    color: var(--ink-primary, var(--ink, #e2dcc8));
    white-space: normal;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  header strong {
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: 1.05rem;
    font-weight: 400;
    color: var(--surface-manila, var(--paper, #e2dcc8));
  }

  .mute-pill {
    padding: 0.14rem 0.5rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
    border-radius: 999px;
    background: transparent;
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .mute-pill.on {
    border-color: var(--signal-espionage, var(--danger, #c93b27));
    background: rgb(180 52 40 / 0.25);
    color: #ffb8ae;
  }

  .slider {
    display: grid;
    grid-template-columns: 6.4rem 1fr;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.76rem;
    color: var(--ink-muted, var(--muted, #939da6));
  }

  .slider input {
    width: 100%;
    accent-color: var(--surface-manila, var(--paper, #e2dcc8));
    cursor: pointer;
  }

  .toggles {
    display: flex;
    gap: 0.35rem;
    padding-top: 0.25rem;
    border-top: 1px solid var(--border-subtle, var(--line, rgb(226 220 200 / 0.14)));
  }

  .chip {
    flex: 1;
    padding: 0.26rem 0.4rem;
    border: 1px solid var(--border-subtle, var(--line, rgb(226 220 200 / 0.14)));
    border-radius: 3px;
    background: var(--wash-subtle, var(--wash, rgb(226 220 200 / 0.06)));
    color: var(--ink-muted, var(--muted, #939da6));
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .chip.active {
    border-color: var(--surface-manila, var(--paper, #e2dcc8));
    color: var(--surface-manila, var(--paper, #e2dcc8));
    background: rgb(231 220 198 / 0.14);
  }
</style>
