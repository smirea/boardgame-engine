<script lang="ts">
  type Props = {
    round?: boolean;
    turns?: number;
    gap?: string;
    width?: string;
    glow?: string;
    color?: string;
    hotColor?: string;
    edgeColor?: string;
    fillColor?: string;
    haloRgb?: string;
    tone?: "attention" | "danger" | "warn" | "muted" | "accent" | "info";
  };

  let {
    round = false,
    turns,
    gap = "0.2rem",
    width = "0.17rem",
    glow = "0.8rem",
    color,
    hotColor,
    edgeColor,
    fillColor,
    haloRgb,
    tone = "attention",
  }: Props = $props();
</script>

<span
  class="bge-beacon {tone}"
  class:round
  style:--bge-gap={gap}
  style:--bge-width={width}
  style:--bge-glow={glow}
  style:--bge-turns={turns ?? "infinite"}
  style:--bge-breaths={turns === undefined ? "infinite" : turns * 2}
  style:--bge-beacon-color={color}
  style:--bge-beacon-hot={hotColor}
  style:--bge-beacon-edge={edgeColor}
  style:--bge-beacon-fill={fillColor}
  style:--bge-beacon-halo={haloRgb}
  aria-hidden="true"
  data-beacon
  data-ambient-animation
>
  <span class="sweep"></span>
</span>

<style>
  .bge-beacon {
    --gold: var(--bge-beacon-color, var(--signal-attention, #ffc93a));
    --hot: var(--bge-beacon-hot, #fffbe6);
    --edge: var(--bge-beacon-edge, var(--signal-attention-halo, rgb(28 16 4 / 0.62)));
    --fill: var(--bge-beacon-fill, color-mix(in srgb, var(--gold) 62%, transparent));
    --halo: var(--bge-beacon-halo, 255 186 48);
    position: absolute;
    inset: calc(-1 * var(--bge-gap));
    z-index: 3;
    border-radius: inherit;
    pointer-events: none;
    box-shadow:
      0 0 0 1px var(--edge),
      inset 0 0 0 calc(var(--bge-width) + 1px) var(--edge);
  }

  .bge-beacon::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: 0 0 calc(var(--bge-glow) * 1.4) calc(var(--bge-glow) * 0.3) rgb(var(--halo) / 0.8);
    opacity: 0.55;
    animation: bge-breathe 0.9s ease-in-out var(--bge-breaths) alternate;
  }

  .round {
    border-radius: 50%;
  }

  .danger {
    --gold: var(--bge-beacon-color, var(--signal-danger, #e8402a));
    --hot: var(--bge-beacon-hot, #ffd9cf);
    --halo: var(--bge-beacon-halo, 230 60 36);
  }

  .warn {
    --gold: var(--bge-beacon-color, var(--signal-warning, #f2c230));
    --hot: var(--bge-beacon-hot, #fff6d6);
    --halo: var(--bge-beacon-halo, 236 186 40);
  }

  .muted {
    --gold: var(--bge-beacon-color, var(--ink-muted, #a8a296));
    --hot: var(--bge-beacon-hot, #f1eee8);
    --halo: var(--bge-beacon-halo, 150 144 134);
  }

  .accent {
    --gold: var(--bge-beacon-color, var(--signal-accent, #a97ee0));
    --hot: var(--bge-beacon-hot, #f1e6ff);
    --halo: var(--bge-beacon-halo, 150 100 220);
  }

  .info {
    --gold: var(--bge-beacon-color, var(--signal-info, #5cc9b8));
    --hot: var(--bge-beacon-hot, #e6fffb);
    --halo: var(--bge-beacon-halo, 80 205 190);
  }

  .sweep {
    position: absolute;
    inset: 0;
    padding: var(--bge-width);
    overflow: hidden;
    border-radius: inherit;
    background: linear-gradient(var(--fill), var(--fill));
    mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    mask-composite: exclude;
    container-type: size;
  }

  .sweep::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: calc(hypot(100cqw, 100cqh) + 4 * var(--bge-width));
    aspect-ratio: 1;
    translate: -50% -50%;
    background: conic-gradient(
      transparent 0 0.28turn,
      var(--gold) 0.44turn,
      var(--hot) 0.5turn,
      transparent 0.5turn 0.78turn,
      var(--gold) 0.94turn,
      var(--hot) 1turn
    );
    animation: bge-turn 1.8s linear var(--bge-turns);
  }

  :global(html[data-window-inactive]) .bge-beacon::before,
  :global(html[data-window-inactive]) .sweep::before {
    animation-play-state: paused;
  }

  @media (prefers-reduced-motion: reduce) {
    .bge-beacon::before,
    .sweep::before {
      animation: none;
    }
  }

  @keyframes bge-turn {
    to {
      rotate: 1turn;
    }
  }

  @keyframes bge-breathe {
    to {
      opacity: 1;
    }
  }
</style>
