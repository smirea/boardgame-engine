<script lang="ts" module>
  const maskUrlCache = new Map<string, string>();
  function buildMaskUrl(viewBox: string, d: string, strokeWidth: number): string {
    const quantized = Math.round(strokeWidth * 4) / 4;
    const key = `${viewBox}|${quantized.toFixed(2)}|${d}`;
    const hit = maskUrlCache.get(key);
    if (hit) return hit;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="white" stroke-width="${quantized.toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
    const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    if (maskUrlCache.size >= 128) {
      const oldest = maskUrlCache.keys().next().value;
      if (oldest !== undefined) maskUrlCache.delete(oldest);
    }
    maskUrlCache.set(key, url);
    return url;
  }
</script>

<script lang="ts">
  import {
    beaconDefaults,
    beaconIntents,
    beaconOutline,
    beaconPresets,
    targetElement,
    traceElements,
  } from "./beacon.ts";
  import type { BeaconProps } from "./Beacon.svelte.d.ts";

  let { preset, intensity: overrideIntensity, ...overrides }: BeaconProps = $props();
  const treatment: BeaconProps = $derived(
    typeof preset === "string" ? beaconPresets[preset] : (preset ?? {}),
  );
  const intensity = $derived(overrideIntensity ?? treatment.intensity ?? beaconDefaults.intensity);
  const {
    shape = "circle",
    targets,
    intent = "highlight",
    tone,
    color,
    secondary,
    glint,
    motion,
    turns,
    speed = 1,
    gap = beaconDefaults.gap,
    width = beaconDefaults.width,
    radius = beaconDefaults.radius,
    glow = beaconDefaults.glow,
    progress = 1,
    dashed = false,
    fixedSize,
  }: BeaconProps = $derived({ ...treatment, ...overrides });
  const base = $derived(beaconIntents[intent]);
  const mode = $derived(motion ?? base.motion);
  const cycles = $derived(turns ?? "infinite");
  const strength = $derived(0.5 + intensity);
  const stroke = $derived(width * strength);
  const duration = $derived.by(() => {
    if (!(speed > 0 && Number.isFinite(speed)) || (turns !== undefined && (!Number.isInteger(turns) || turns < 0)) ||
        !(intensity >= 0 && intensity <= 1) || ![gap, width, radius, glow].every(n => Number.isFinite(n) && n >= 0)) {
      throw new Error("Invalid beacon speed, turns, intensity or dimensions");
    }
    return (motion && motion !== base.motion ? { sweep: 1800, draw: 1500, pulse: 720, still: 0 }[motion] : base.duration) / (speed * strength);
  });
  let host = $state<HTMLSpanElement>();
  let measuredW = $state(0);
  let measuredH = $state(0);
  let perimeter = $state("");
  const needsMeasure = $derived(shape !== "bar" && (!!targets || (typeof shape !== "object" || fixedSize === undefined)));
  const w = $derived(needsMeasure ? measuredW : (fixedSize ?? 56));
  const h = $derived(needsMeasure ? measuredH : (fixedSize ?? 56));
  const outline = $derived(shape === "bar" ? null : targets ? { d: perimeter, viewBox: `0 0 ${w} ${h}` } : beaconOutline(shape, w, h, radius));
  const id = $props.id();

  $effect(() => {
    const root = host;
    if (!root || !needsMeasure) return;
    const sync = () => {
      measuredW = root.clientWidth;
      measuredH = root.clientHeight;
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(root);
    return () => ro.disconnect();
  });

  $effect(() => {
    const root = host;
    const group = targets;
    if (!root || !group) return;
    const padding = gap + stroke / 2;
    const update = () => { perimeter = traceElements(group, root.getBoundingClientRect(), padding); };
    const resize = new ResizeObserver(update);
    const changes = new MutationObserver(update);
    resize.observe(root);
    for (const target of group) {
      const element = targetElement(target);
      resize.observe(element);
      changes.observe(element, { attributes: true });
    }
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    update();
    return () => {
      resize.disconnect();
      changes.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  });

  // Build an expanded stroke mask so the sweeping highlight animates solely via GPU transform: rotate().
  const sweepMask = $derived.by(() => {
    if (mode !== "sweep" || cycles === 0 || progress < 1 || !outline?.d || !w || !h) return null;
    const parts = outline.viewBox.split(/[ ,]+/).map(Number);
    const vx = parts[0] ?? 0;
    const vy = parts[1] ?? 0;
    const vw = parts[2] || w;
    const vh = parts[3] || h;
    const padPx = Math.ceil(stroke);
    const padX = (padPx * vw) / w;
    const padY = (padPx * vh) / h;
    const expandedVb = `${vx - padX} ${vy - padY} ${vw + padX * 2} ${vh + padY * 2}`;
    const strokeUnits = stroke * ((vw / w + vh / h) / 2);
    return {
      url: buildMaskUrl(expandedVb, outline.d, strokeUnits),
      pad: `${padPx}px`,
      rotor: `${Math.ceil(Math.hypot(w + padPx * 2, h + padPx * 2) * 1.1)}px`,
    };
  });
</script>

<span bind:this={host} data-beacon={typeof preset === "string" ? preset : intent} data-intensity={intensity} data-ambient-animation aria-hidden="true"
  class:bar={shape === "bar"} class={tone ?? base.tone} style:--bleed={targets ? "0px" : gap + stroke / 2 + "px"}
  style:--glint={glint} style:--paint={color} style:--stroke={stroke + "px"} style:--blur={glow * strength + "px"}
  style:--duration={duration + "ms"} style:--cycles={cycles}>
  {#if shape === "bar"}
    <i class:running={mode !== "still" && cycles !== 0}></i>
  {:else if w && h && outline?.d}
    {#key [intent, mode, cycles, speed].join("/")}
      <svg class="base" class:pulse={mode === "pulse"} viewBox={outline.viewBox} preserveAspectRatio="none">
        {#if secondary}
          <defs><linearGradient id={id} x2="0" y2="1">
            <stop offset="50%" stop-color="currentColor" /><stop offset="50%" stop-color={secondary} />
          </linearGradient></defs>
        {/if}
        <g class:draw={mode === "draw"} stroke-dasharray={progress < 1 ? `${100 * progress} 100` : undefined}>
          <path class="edge" d={outline.d} pathLength="100" />
          <path class="line" d={outline.d} pathLength="100" stroke={secondary ? `url(#${id})` : "currentColor"} stroke-dasharray={dashed ? "6 4" : undefined} />
        </g>
      </svg>
      {#if sweepMask}
        <span
          class="sweep-mask"
          style:--mask-pad={sweepMask.pad}
          style:mask-image={sweepMask.url}
          style:-webkit-mask-image={sweepMask.url}
        >
          <svg
            class="sweep-rotor"
            style:width={sweepMask.rotor}
            style:height={sweepMask.rotor}
            viewBox="-50 -50 100 100"
          >
            <path d="M0 0 L-19 -75 L19 -75 Z M0 0 L19 75 L-19 75 Z" fill="currentColor" opacity="0.32" />
            <path d="M0 0 L-12 -75 L12 -75 Z M0 0 L12 75 L-12 75 Z" fill="currentColor" opacity="0.62" />
            <path d="M0 0 L-6 -75 L6 -75 Z M0 0 L6 75 L-6 75 Z" fill="currentColor" />
          </svg>
        </span>
      {/if}
    {/key}
  {/if}
</span>

<style>
  span { position: absolute; inset: calc(-1 * var(--bleed)); z-index: 1; pointer-events: none; color: var(--paint, var(--tone)); }
  .bar {
    inset: auto 0 0; height: var(--stroke); border-radius: var(--stroke);
    background: currentColor; box-shadow: 0 0 0 1px var(--bge-beacon-edge, var(--ink-paper, #101d26)), 0 0 var(--blur) currentColor;
  }
  i { display: block; height: 100%; width: 25%; border-radius: inherit; will-change: transform; }
  .attention { --tone: var(--bge-beacon-attention, var(--signal-attention, #ffc93a)); }
  .info { --tone: var(--bge-beacon-info, var(--signal-info, #5cc9b8)); }
  .accent { --tone: var(--bge-beacon-accent, var(--signal-accent, #a97ee0)); }
  .danger { --tone: var(--bge-beacon-danger, var(--signal-danger, #e8402a)); }
  .warn { --tone: var(--bge-beacon-warn, var(--signal-warning, #f2c230)); }
  .muted { --tone: var(--bge-beacon-muted, var(--ink-muted, #a8a296)); }
  svg.base { display: block; width: 100%; height: 100%; overflow: visible; fill: none; }
  svg.base path { vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; stroke-width: var(--stroke); }
  .edge { stroke: var(--bge-beacon-edge, var(--ink-paper, #101d26)); stroke-width: calc(var(--stroke) + 2px); }
  .line { filter: drop-shadow(0 0 var(--blur) currentColor); }
  .sweep-mask {
    position: absolute;
    inset: calc(-1 * var(--mask-pad));
    overflow: hidden;
    color: var(--glint, var(--bge-beacon-glint, var(--surface-sticker, #f2ede1)));
    mask-size: 100% 100%;
    -webkit-mask-size: 100% 100%;
    mask-repeat: no-repeat;
    -webkit-mask-repeat: no-repeat;
    mask-position: center;
    -webkit-mask-position: center;
  }
  .sweep-rotor {
    position: absolute;
    left: 50%;
    top: 50%;
    transform-origin: center;
    transform: translate(-50%, -50%) rotate(0deg);
    opacity: 0;
    will-change: transform;
  }
  @media (prefers-reduced-motion: no-preference) {
    i.running { background: var(--glint, var(--bge-beacon-glint, var(--surface-sticker, #f2ede1))); animation: bounce var(--duration) ease-in-out var(--cycles) alternate; }
    .sweep-rotor { opacity: 1; animation: sweep-spin var(--duration) linear var(--cycles); }
    .pulse { transform-origin: center; will-change: transform, opacity; animation: ping var(--duration) ease-out var(--cycles); }
    .draw { animation: trace var(--duration) ease-out var(--cycles); }
    :global(html[data-window-inactive]) :is(.sweep-rotor, .pulse, .draw, i.running) { animation-play-state: paused; }
  }
  @keyframes bounce { to { transform: translateX(300%); } }
  @keyframes sweep-spin { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
  @keyframes ping { 0%, 100% { opacity: 1; } 65% { transform: scale(1.12); opacity: 0.34; } }
  @keyframes trace { from { stroke-dasharray: 0 100; } to { stroke-dasharray: 100 100; } }
</style>
