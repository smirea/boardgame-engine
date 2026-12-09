<script
  lang="ts"
  generics="ShotId extends string = string, ShotMeta = Record<string, unknown>, CuePayload = Record<string, unknown>, SpanPayload = Record<string, unknown>"
>
  import { onDestroy, type Snippet } from "svelte";
  import type { TrailerAudioPlayer } from "../browser/video-player.ts";
  import type { VideoStemToggles } from "../core/video-audio.ts";
  import {
    formatVideoTimecode,
    type CompiledVideoShot,
    type CompiledVideoTimeline,
  } from "../core/video-timeline.ts";
  import { pingableFromComponent } from "./pingable.ts";

  type Shot = CompiledVideoShot<ShotId, ShotMeta>;

  type Props = {
    timeline: CompiledVideoTimeline<ShotId, ShotMeta, CuePayload, SpanPayload>;
    audio?: TrailerAudioPlayer | null;
    hasSfxStem?: boolean;
    captureMode?: boolean;
    initialMs?: number;
    stageReady?: boolean;
    title?: string;
    lede?: string;
    backHref?: string;
    backLabel?: string;
    cinemaHref?: string;
    exportCmd?: string;
    exportNpmScript?: string;
    disposeAudio?: boolean;
    header?: Snippet;
    stage: Snippet<[{ timeMs: number; captureMode: boolean; seekTo: (ms: number) => void }]>;
    telemetry?: Snippet<[{ shot: Shot; timeMs: number }]>;
    beatNotes?: Snippet<[{ shot: Shot; timeMs: number }]>;
    ontimechange?: (timeMs: number) => void;
  };

  let {
    timeline,
    audio = null,
    hasSfxStem = true,
    captureMode = false,
    initialMs = 0,
    stageReady = true,
    title = "Launch Trailer Director",
    lede = "",
    backHref = "/debug",
    backLabel = "← All debug tools",
    cinemaHref = "/debug/trailer?capture=1",
    exportCmd = "./scripts/export-trailer.ts",
    exportNpmScript = "bun run trailer:export",
    disposeAudio = true,
    header,
    stage,
    telemetry,
    beatNotes,
    ontimechange,
  }: Props = $props();

  let timeMs = $state(0);
  let playing = $state(false);
  let muted = $state(false);
  let loopShot = $state(false);
  let rate = $state<0.5 | 1>(1);
  let stems = $state<VideoStemToggles>({ music: true, voice: true, sfx: true });
  let scrubbing = $state(false);
  let timelineEl = $state<HTMLElement>();
  let appliedInitial = false;

  $effect(() => {
    if (!appliedInitial && initialMs > 0) {
      appliedInitial = true;
      timeMs = Math.max(0, Math.min(timeline.durationMs, initialMs));
    }
  });

  $effect(() => {
    ontimechange?.(timeMs);
  });

  let rafId = 0;
  let playOriginWall = 0;
  let playOriginMs = 0;
  let loopBounds = { start: 0, end: 0 };

  function stopPlayback() {
    playing = false;
    audio?.stop();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  async function startPlayback(fromMs = timeMs) {
    const startAt = fromMs >= timeline.durationMs - 40 ? 0 : fromMs;
    const current = timeline.shotAt(startAt);
    loopBounds = loopShot
      ? { start: current.startMs, end: current.endMs }
      : { start: 0, end: timeline.durationMs };

    timeMs = startAt;
    playing = true;
    playOriginMs = startAt;
    playOriginWall = performance.now();

    if (!captureMode && audio) {
      audio.setMuted(muted);
      audio.setStems(stems);
      audio.setRate(rate);
      await audio.playFrom(startAt);
      if (!playing) return;
      playOriginWall = performance.now();
    }

    const tickFrame = (now: number) => {
      if (!playing) return;
      const next = playOriginMs + (now - playOriginWall) * rate;
      if (loopShot && next >= loopBounds.end) {
        void startPlayback(loopBounds.start);
        return;
      }
      if (next >= timeline.durationMs) {
        timeMs = timeline.durationMs;
        stopPlayback();
        return;
      }
      timeMs = next;
      rafId = requestAnimationFrame(tickFrame);
    };
    rafId = requestAnimationFrame(tickFrame);
  }

  function togglePlay() {
    if (playing) stopPlayback();
    else void startPlayback(timeMs);
  }

  function seekTo(ms: number) {
    const clamped = Math.max(0, Math.min(timeline.durationMs, ms));
    timeMs = clamped;
    if (playing) void startPlayback(clamped);
  }

  function toggleMute() {
    muted = !muted;
    audio?.setMuted(muted);
  }

  function toggleStem(key: keyof VideoStemToggles) {
    stems = { ...stems, [key]: !stems[key] };
    audio?.setStems(stems);
  }

  function toggleRate() {
    rate = rate === 1 ? 0.5 : 1;
    audio?.setRate(rate);
    if (playing) {
      playOriginMs = timeMs;
      playOriginWall = performance.now();
    }
  }

  function jumpShot(delta: -1 | 1) {
    const current = timeline.shotAt(timeMs);
    const nextIdx = Math.max(0, Math.min(timeline.shots.length - 1, current.index - 1 + delta));
    const target = timeline.shots[nextIdx];
    if (target) seekTo(target.startMs + 20);
  }

  function stepFrame(delta: -1 | 1) {
    stopPlayback();
    seekTo(timeMs + delta * (1000 / timeline.fps));
  }

  function seekFromPointer(event: PointerEvent) {
    if (!timelineEl) return;
    const rect = timelineEl.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    seekTo(frac * timeline.durationMs);
  }

  function onTimelineDown(event: PointerEvent) {
    if (event.button !== 0) return;
    scrubbing = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    seekFromPointer(event);
  }

  function onTimelineMove(event: PointerEvent) {
    if (!scrubbing) return;
    seekFromPointer(event);
  }

  function onTimelineUp() {
    scrubbing = false;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (captureMode || event.metaKey || event.ctrlKey || event.altKey) return;
    const el = event.target as HTMLElement | null;
    const tag = el?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
    if (event.key === " ") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      void startPlayback(0);
    } else if (event.key === "m" || event.key === "M") {
      event.preventDefault();
      toggleMute();
    } else if (event.key === "l" || event.key === "L") {
      event.preventDefault();
      loopShot = !loopShot;
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      jumpShot(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      jumpShot(1);
    } else if (event.key === ",") {
      event.preventDefault();
      stepFrame(-1);
    } else if (event.key === ".") {
      event.preventDefault();
      stepFrame(1);
    }
  }

  onDestroy(() => {
    stopPlayback();
    if (disposeAudio) audio?.dispose();
  });

  const activeShot = $derived(timeline.shotAt(timeMs));
  const currentFrameIndex = $derived(
    Math.min(timeline.totalFrames - 1, Math.floor((timeMs / 1000) * timeline.fps)),
  );
  const playheadPct = $derived((timeMs / Math.max(1, timeline.durationMs)) * 100);
  const hasVoices = $derived(timeline.voices.length > 0);
  const hasCues = $derived(timeline.cues.length > 0);
  const hasSupers = $derived(timeline.supers.length > 0);
  const currentVoice = $derived(hasVoices ? (timeline.activeVoices(timeMs)[0] ?? null) : null);

  const trackRows = $derived(
    [
      "26px",
      ...(hasVoices ? ["26px"] : []),
      ...(hasCues ? ["18px"] : []),
      ...(hasSupers ? ["22px"] : []),
    ].join(" "),
  );

  const pct = (ms: number) => (ms / Math.max(1, timeline.durationMs)) * 100;
  const ping = (target: string, name: string, data?: () => unknown) =>
    pingableFromComponent("TrailerWorkbench.svelte", { target, name, data });
</script>

<svelte:window onkeydown={handleKeydown} />

{#if captureMode}
  {@render stage({ timeMs, captureMode: true, seekTo: (ms) => (timeMs = ms) })}
{:else}
  <main
    class="bge-trailer-page"
    {@attach ping("trailer:workbench", "TrailerWorkbench", () => ({
      shot: activeShot.id,
      timeMs: Math.round(timeMs),
      playing,
      rate,
      stems,
    }))}
  >
    {#if header}
      {@render header()}
    {:else}
      <header class="page-head" {@attach ping("trailer:header", "TrailerHeader")}>
        <div>
          {#if backHref}
            <a class="back-link" href={backHref}>{backLabel}</a>
          {/if}
          <h1>{title}</h1>
          {#if lede}
            <p class="lede">{lede}</p>
          {/if}
        </div>
        {#if cinemaHref}
          <a class="btn cinema-link" href={cinemaHref} target="_blank" rel="noreferrer">
            Full-Bleed Cinema ↗
          </a>
        {/if}
      </header>
    {/if}

    <section class="monitor-shell" {@attach ping("trailer:monitor", "TrailerMonitor")}>
      <div class="stage-frame">
        {@render stage({ timeMs, captureMode: false, seekTo })}
      </div>

      {#if hasVoices}
        <div
          class="voice-caption-bar"
          {@attach ping("trailer:voice-caption", "ActiveVoiceMonitor", () => ({
            voice: currentVoice?.id ?? null,
          }))}
        >
          {#if currentVoice}
            <span class="voice-speaker" style:color={currentVoice.accentColor}>
              {currentVoice.speakerLabel}
            </span>
            <span class="voice-quote">“{currentVoice.quote}”</span>
            <code class="voice-splice">
              {currentVoice.src.split("/").pop()} [{currentVoice.clipStartSec.toFixed(2)}s–{currentVoice.clipEndSec.toFixed(2)}s]
            </code>
          {:else}
            <span class="voice-idle">
              SCORE &amp; FOLEY · No active voice splice at {formatVideoTimecode(timeMs)}
            </span>
          {/if}
        </div>
      {/if}

      <div class="transport" {@attach ping("trailer:transport", "TrailerTransport")}>
        <div class="transport-row">
          <div class="btn-group">
            <button type="button" class="btn primary" disabled={!stageReady} onclick={togglePlay}>
              {playing ? "Pause" : timeMs >= timeline.durationMs - 40 ? "Replay" : "Play Trailer"}
            </button>
            <button type="button" class="btn" disabled={!stageReady} onclick={() => void startPlayback(0)}>
              Restart
            </button>
            <button type="button" class="btn" onclick={() => jumpShot(-1)}>Prev</button>
            <button type="button" class="btn" onclick={() => jumpShot(1)}>Next</button>
            <button type="button" class="btn" onclick={() => stepFrame(-1)}>-1f</button>
            <button type="button" class="btn" onclick={() => stepFrame(1)}>+1f</button>
            <button type="button" class="btn" aria-pressed={loopShot} onclick={() => (loopShot = !loopShot)}>
              Loop Shot
            </button>
            <button type="button" class="btn" aria-pressed={rate === 0.5} onclick={toggleRate}>
              {rate}×
            </button>
          </div>

          <div class="btn-group stems">
            {#if audio}
              {#if hasSfxStem || hasVoices}
                <span class="stems-label">STEMS</span>
                <button type="button" class="btn stem" aria-pressed={stems.music} onclick={() => toggleStem("music")}>
                  Music
                </button>
                {#if hasVoices}
                  <button type="button" class="btn stem" aria-pressed={stems.voice} onclick={() => toggleStem("voice")}>
                    Voices
                  </button>
                {/if}
                {#if hasSfxStem}
                  <button type="button" class="btn stem" aria-pressed={stems.sfx} onclick={() => toggleStem("sfx")}>
                    SFX
                  </button>
                {/if}
              {/if}
              <button type="button" class="btn" aria-pressed={muted} onclick={toggleMute}>
                {muted ? "Unmute" : "Mute"}
              </button>
            {/if}
            {#if header && cinemaHref}
              <a class="btn" href={cinemaHref} target="_blank" rel="noreferrer">Full-Bleed ↗</a>
            {/if}
          </div>
        </div>

        <div class="timecode">
          <span class="shot-pill">{activeShot.code} · {activeShot.title}</span>
          <span class="digits">{formatVideoTimecode(timeMs)} / {formatVideoTimecode(timeline.durationMs)}</span>
          <span class="digits muted">
            FRAME {String(currentFrameIndex).padStart(3, "0")} / {timeline.totalFrames} ({timeline.fps} fps)
          </span>
        </div>

        <div class="nle" {@attach ping("trailer:timeline", "MultiTrackTimeline")}>
          <div class="nle-labels" style:grid-template-rows={trackRows} aria-hidden="true">
            <span>SHOTS</span>
            {#if hasVoices}
              <span>VOICES</span>
            {/if}
            {#if hasCues}
              <span>FX</span>
            {/if}
            {#if hasSupers}
              <span>TITLES</span>
            {/if}
          </div>

          <div
            class="nle-tracks"
            style:grid-template-rows={trackRows}
            bind:this={timelineEl}
            role="slider"
            tabindex="0"
            aria-label="Multi-track trailer timeline"
            aria-valuemin={0}
            aria-valuemax={timeline.durationMs}
            aria-valuenow={Math.round(timeMs)}
            onpointerdown={onTimelineDown}
            onpointermove={onTimelineMove}
            onpointerup={onTimelineUp}
            onpointercancel={onTimelineUp}
          >
            <div class="track-lane shots-lane">
              {#each timeline.shots as shot (shot.id)}
                <button
                  type="button"
                  class="track-block shot-block"
                  class:active={shot.id === activeShot.id}
                  style:left={`${pct(shot.startMs)}%`}
                  style:width={`${pct(shot.durationMs)}%`}
                  aria-label={`${shot.code}: ${shot.title}`}
                  onclick={(e) => {
                    e.stopPropagation();
                    seekTo(shot.startMs + 25);
                  }}
                >
                  <span>{shot.code.replace(/^SHOT\s+/i, "")}</span>
                </button>
              {/each}
            </div>

            {#if hasVoices}
              <div class="track-lane voices-lane">
                {#each timeline.voices as v (v.id)}
                  <button
                    type="button"
                    class="track-block voice-block"
                    class:active={timeMs >= v.startMs && timeMs <= v.endMs}
                    style:left={`${pct(v.startMs)}%`}
                    style:width={`${pct(v.durationMs)}%`}
                    style:--vcol={v.accentColor}
                    aria-label={`${v.speakerLabel}: ${v.quote}`}
                    onclick={(e) => {
                      e.stopPropagation();
                      seekTo(v.startMs + 15);
                    }}
                  >
                    <span>{v.label}</span>
                  </button>
                {/each}
              </div>
            {/if}

            {#if hasCues}
              <div class="track-lane fx-lane">
                {#each timeline.cues as cue (cue.id)}
                  <button
                    type="button"
                    class="fx-diamond"
                    class:heavy={cue.shake > 0 || cue.flash >= 0.45}
                    data-kind={cue.kind}
                    style:left={`${pct(cue.startMs)}%`}
                    style:background={cue.color}
                    aria-label={`${cue.kind} at ${(cue.startMs / 1000).toFixed(2)}s`}
                    onclick={(e) => {
                      e.stopPropagation();
                      seekTo(cue.startMs + 20);
                    }}
                  ></button>
                {/each}
              </div>
            {/if}

            {#if hasSupers}
              <div class="track-lane super-lane">
                {#each timeline.supers as s (s.id)}
                  <button
                    type="button"
                    class="track-block super-block"
                    class:active={timeMs >= s.startMs && timeMs < s.endMs}
                    style:left={`${pct(s.startMs)}%`}
                    style:width={`${pct(s.durationMs)}%`}
                    aria-label={s.headline}
                    onclick={(e) => {
                      e.stopPropagation();
                      seekTo(s.startMs + 180);
                    }}
                  >
                    <span>{s.headline}</span>
                  </button>
                {/each}
              </div>
            {/if}

            <div class="playhead" style:left={`${playheadPct}%`} aria-hidden="true"></div>
          </div>
        </div>
      </div>
    </section>

    <section class="monitor-meta" class:single={!telemetry}>
      {#if telemetry}
        <div
          class="meta-card"
          {@attach ping("trailer:telemetry", "EngineTelemetryCard", () => ({ shot: activeShot.id }))}
        >
          {@render telemetry({ shot: activeShot, timeMs })}
        </div>
      {/if}

      <div class="meta-card" {@attach ping("trailer:notes", "DirectorNotesCard")}>
        {#if beatNotes}
          {@render beatNotes({ shot: activeShot, timeMs })}
        {:else}
          <h2>Director's Beat Notes &amp; Export</h2>
          {#if activeShot.surfaceLabel}
            <p class="beat-note"><strong>Surface:</strong> {activeShot.surfaceLabel}</p>
          {/if}
          {#if activeShot.cameraNote}
            <p class="beat-note"><strong>Camera:</strong> {activeShot.cameraNote}</p>
          {/if}
          {#if activeShot.actionSummary}
            <p class="beat-note"><strong>Action:</strong> {activeShot.actionSummary}</p>
          {/if}
          {#if activeShot.audioNote}
            <p class="beat-note"><strong>Audio:</strong> {activeShot.audioNote}</p>
          {/if}
          {#if exportCmd}
            <p class="export-cmd">
              Export 1080p MP4: <code>{exportCmd}</code>
              {#if exportNpmScript}(or <code>{exportNpmScript}</code>){/if}
            </p>
          {/if}
        {/if}
      </div>
    </section>

    <section class="storyboard-section" {@attach ping("trailer:storyboard", "StoryboardGrid")}>
      <h2>
        Blockbuster Storyboard ({timeline.shots.length} Shots · {(timeline.durationMs / 1000).toFixed(1)}s)
      </h2>
      <div class="storyboard-grid">
        {#each timeline.shots as shot (shot.id)}
          <button
            type="button"
            class="shot-card"
            class:active={shot.id === activeShot.id}
            onclick={() => seekTo(shot.startMs + 40)}
          >
            <div class="shot-card-top">
              <span class="shot-code">{shot.code}</span>
              <span class="shot-range">
                {(shot.startMs / 1000).toFixed(2)}s–{(shot.endMs / 1000).toFixed(2)}s
              </span>
            </div>
            <strong>{shot.title}</strong>
            {#if shot.surfaceLabel}
              <span class="shot-surface">{shot.surfaceLabel}</span>
            {/if}
            {#if shot.actionSummary}
              <p>{shot.actionSummary}</p>
            {/if}
          </button>
        {/each}
      </div>
    </section>
  </main>
{/if}

<style>
  .bge-trailer-page {
    min-height: 100vh;
    padding: 1.4rem max(1.5rem, calc(50vw - 40rem)) 3rem;
    display: grid;
    gap: 1.2rem;
    align-content: start;
    background: var(--surface-desk, var(--table, #12100d));
    color: var(--ink-primary, var(--ink, #e7dcc6));
  }

  .page-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .back-link {
    display: inline-block;
    margin-bottom: 0.35rem;
    font-size: 0.82rem;
    color: var(--ink-muted, var(--muted, #9e937d));
    text-decoration: none;
  }

  .back-link:hover {
    color: var(--surface-paper, var(--paper, #f4ead6));
  }

  h1 {
    margin: 0;
    font-family: var(--font-display, inherit);
    font-size: 2.15rem;
    font-weight: 400;
    color: var(--surface-manila, var(--paper, #f4ead6));
  }

  .lede {
    margin: 0.35rem 0 0;
    max-width: 72ch;
    font-size: 0.92rem;
    line-height: 1.45;
    color: var(--ink-muted, var(--muted, #9e937d));
  }

  .monitor-shell {
    display: grid;
    gap: 0.65rem;
  }

  .stage-frame {
    width: 100%;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.34)));
    box-shadow: var(--shadow-document, 0 20px 54px rgb(0 0 0 / 0.65));
    overflow: hidden;
  }

  .voice-caption-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.7rem;
    padding: 0.55rem 0.85rem;
    background: var(--surface-chrome, #171410);
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    font-size: 0.88rem;
  }

  .voice-speaker {
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .voice-quote {
    font-family: var(--font-display, inherit);
    font-style: italic;
    font-size: 1rem;
    color: var(--surface-manila, #f4ebd8);
  }

  .voice-splice {
    margin-left: auto;
    font-size: 0.76rem;
    color: var(--ink-muted, var(--muted, #9e937d));
  }

  .voice-idle {
    color: var(--ink-muted, var(--muted, #9e937d));
    font-size: 0.82rem;
    letter-spacing: 0.06em;
  }

  .transport {
    display: grid;
    gap: 0.7rem;
    padding: 0.85rem 1rem;
    background: var(--surface-chrome, var(--chrome, #1a1712));
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
  }

  .transport-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
  }

  .btn-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }

  .stems-label {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: var(--ink-muted, var(--muted, #9e937d));
    margin-right: 0.2rem;
  }

  .btn {
    padding: 0.36rem 0.72rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.34)));
    background: var(--surface-desk, var(--table, #12100d));
    color: var(--ink-primary, var(--ink, #e7dcc6));
    font-family: var(--font-typewriter, inherit);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    text-decoration: none;
  }

  .btn:hover:not(:disabled) {
    border-color: var(--signal-attention, var(--paper, #f4ead6));
    color: var(--surface-manila, #fff6e5);
  }

  .btn.primary {
    background: var(--signal-espionage, #b6432b);
    border-color: var(--signal-espionage, #cf5b3e);
    color: var(--surface-manila, #fff5ea);
  }

  .btn.primary:hover:not(:disabled) {
    filter: brightness(1.12);
  }

  .btn[aria-pressed="true"] {
    border-color: var(--signal-attention, var(--warn, #d6a549));
    background: color-mix(in srgb, var(--signal-attention, var(--warn, #d6a549)) 18%, transparent);
    color: var(--surface-manila, #f7deb0);
  }

  .btn.stem[aria-pressed="false"] {
    opacity: 0.45;
    text-decoration: line-through;
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .cinema-link {
    flex: none;
    align-self: center;
  }

  .timecode {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.84rem;
  }

  .shot-pill {
    color: var(--signal-attention, var(--warn, #d6a549));
    font-weight: 700;
  }

  .digits {
    font-family: var(--font-typewriter, var(--font-mono, ui-monospace, monospace));
    font-variant-numeric: tabular-nums;
  }

  .digits.muted {
    color: var(--ink-muted, var(--muted, #9e937d));
  }

  .nle {
    display: grid;
    grid-template-columns: 4.5rem minmax(0, 1fr);
    gap: 0.5rem;
    padding-top: 0.25rem;
  }

  .nle-labels {
    display: grid;
    gap: 4px;
    align-items: center;
    font-family: var(--font-typewriter, var(--font-mono, ui-monospace, monospace));
    font-size: 0.65rem;
    letter-spacing: 0.1em;
    color: var(--ink-muted, var(--muted, #9e937d));
  }

  .nle-tracks {
    position: relative;
    display: grid;
    gap: 4px;
    cursor: ew-resize;
    touch-action: none;
  }

  .track-lane {
    position: relative;
    background: rgb(10 9 7 / 0.75);
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    overflow: hidden;
  }

  .track-block {
    position: absolute;
    top: 1px;
    bottom: 1px;
    padding: 0 0.25rem;
    border: 1px solid rgb(231 220 198 / 0.22);
    background: rgb(231 220 198 / 0.08);
    color: var(--ink-primary, var(--ink, #e7dcc6));
    font-size: 0.68rem;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .shot-block.active {
    background: color-mix(in srgb, var(--signal-espionage, #cf5b3e) 36%, transparent);
    border-color: var(--signal-espionage, #cf5b3e);
    color: #fff3e4;
  }

  .voice-block {
    background: color-mix(in srgb, var(--vcol) 22%, #181410);
    border-color: color-mix(in srgb, var(--vcol) 65%, transparent);
    color: #f6efe2;
    font-size: 0.64rem;
  }

  .voice-block.active {
    background: color-mix(in srgb, var(--vcol) 48%, #181410);
    border-color: var(--vcol);
  }

  .super-block {
    background: rgb(141 181 156 / 0.14);
    border-color: rgb(141 181 156 / 0.4);
    color: #d6ebe0;
    font-size: 0.62rem;
    justify-content: flex-start;
  }

  .super-block.active {
    background: rgb(141 181 156 / 0.36);
    border-color: #8db59c;
  }

  .fx-diamond {
    position: absolute;
    top: 50%;
    width: 9px;
    height: 9px;
    padding: 0;
    border: 1px solid #14120e;
    background: var(--signal-attention, var(--warn, #d6a549));
    transform: translate(-50%, -50%) rotate(45deg);
    cursor: pointer;
  }

  .fx-diamond.heavy {
    background: var(--signal-espionage, #ef5b3a);
    width: 11px;
    height: 11px;
  }

  .playhead {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 2px;
    background: #ff6a47;
    box-shadow: 0 0 10px rgb(255 106 71 / 0.9);
    pointer-events: none;
    z-index: 10;
  }

  .monitor-meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
  .monitor-meta.single { grid-template-columns: 1fr; }

  .meta-card {
    padding: 0.95rem 1.05rem;
    background: var(--surface-chrome, var(--chrome, #1a1712));
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    display: grid;
    gap: 0.5rem;
    align-content: start;
  }

  .meta-card :global(h2),
  .storyboard-section h2 {
    margin: 0;
    font-family: var(--font-display, inherit);
    font-size: 1.15rem;
    font-weight: 500;
    color: var(--surface-manila, #f4ead6);
  }

  .beat-note {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.42;
    color: var(--ink-muted, var(--muted, #9e937d));
  }

  .beat-note strong {
    color: var(--ink-primary, var(--ink, #e7dcc6));
  }

  .export-cmd {
    margin: 0.25rem 0 0;
    padding: 0.45rem 0.65rem;
    background: var(--surface-desk, var(--table, #12100d));
    border-left: 3px solid var(--signal-attention, var(--warn, #d6a549));
    font-family: var(--font-typewriter, var(--font-mono, ui-monospace, monospace));
    font-size: 0.76rem;
    color: var(--surface-manila, #f1dfbd);
  }

  .storyboard-section { display: grid; gap: 0.75rem; }
  .storyboard-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; }

  .shot-card {
    text-align: left;
    padding: 0.75rem 0.85rem;
    background: var(--surface-chrome, var(--chrome, #1a1712));
    border: 1px solid var(--border-subtle, var(--line, rgb(231 220 198 / 0.16)));
    color: var(--ink-primary, var(--ink, #e7dcc6));
    display: grid;
    gap: 0.28rem;
    cursor: pointer;
  }

  .shot-card:hover {
    border-color: var(--border-strong, var(--line-strong, rgb(231 220 198 / 0.34)));
  }

  .shot-card.active {
    border-color: var(--signal-attention, var(--warn, #d6a549));
    background: color-mix(
      in srgb,
      var(--signal-attention, var(--warn, #d6a549)) 11%,
      var(--surface-chrome, var(--chrome, #1a1712))
    );
  }

  .shot-card-top {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-typewriter, var(--font-mono, ui-monospace, monospace));
    font-size: 0.72rem;
  }

  .shot-code {
    font-weight: 700;
    color: var(--signal-attention, var(--warn, #d6a549));
  }

  .shot-range {
    color: var(--ink-muted, var(--muted, #9e937d));
    font-variant-numeric: tabular-nums;
  }

  .shot-card strong {
    font-family: var(--font-display, inherit);
    font-size: 1.05rem;
    font-weight: 500;
  }

  .shot-surface {
    font-family: var(--font-typewriter, var(--font-mono, ui-monospace, monospace));
    font-size: 0.72rem;
    color: var(--signal-blueprint, #8db59c);
  }

  .shot-card p {
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.38;
    color: var(--ink-muted, var(--muted, #9e937d));
  }

  @media (max-width: 900px) {
    .monitor-meta,
    .storyboard-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
