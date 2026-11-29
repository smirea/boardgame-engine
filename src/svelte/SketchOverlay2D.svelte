<script lang="ts">
  import type { CursorTool, Point2D, Stroke } from "../core/sketch.ts";
  import { inkOn } from "../core/tokens.ts";

  export type DrawingLayer2D = {
    id: string;
    color: string;
    strokes: readonly Stroke[];
  };

  export type MapPing2D = {
    id: string;
    x: number;
    y: number;
    color: string;
    name: string | null;
    createdAt: number;
    duration: number;
  };

  export type RemoteCursor2D = {
    id: string;
    x: number;
    y: number;
    color: string;
    name: string;
    tool?: CursorTool;
    resting?: boolean;
  };

  type Props = {
    viewBox: string;
    drawings?: readonly DrawingLayer2D[];
    pings?: readonly MapPing2D[];
    cursors?: readonly RemoteCursor2D[];
    strokeWidth?: number;
    outlineWidth?: number;
    eraserPreview?: { x: number; y: number; radius: number } | null;
  };

  let {
    viewBox,
    drawings = [],
    pings = [],
    cursors = [],
    strokeWidth = 3,
    outlineWidth = 5,
    eraserPreview = null,
  }: Props = $props();

  function strokePath(points: readonly Point2D[]): string {
    if (points.length < 2) return "";
    let d = `M ${points[0]!.x} ${points[0]!.y}`;
    if (points.length === 2) {
      return `${d} L ${points[1]!.x} ${points[1]!.y}`;
    }
    for (let i = 1; i < points.length - 1; i++) {
      const curr = points[i]!;
      const next = points[i + 1]!;
      const mx = (curr.x + next.x) / 2;
      const my = (curr.y + next.y) / 2;
      d += ` Q ${curr.x} ${curr.y} ${mx} ${my}`;
    }
    const last = points[points.length - 1]!;
    return `${d} L ${last.x} ${last.y}`;
  }
</script>

<svg class="bge-sketch-2d" {viewBox} aria-hidden="true">
  {#each drawings as layer (layer.id)}
    <g class="layer" data-player={layer.id}>
      {#each layer.strokes as stroke (stroke.id)}
        {#if stroke.points.length === 1}
          {@const pt = stroke.points[0]!}
          <circle cx={pt.x} cy={pt.y} r={outlineWidth * 0.55} fill="rgb(26 20 14 / 0.55)" />
          <circle cx={pt.x} cy={pt.y} r={strokeWidth * 0.55} fill={layer.color} />
        {:else if stroke.points.length >= 2}
          {@const d = strokePath(stroke.points)}
          <path
            {d}
            fill="none"
            stroke="rgb(26 20 14 / 0.55)"
            stroke-width={outlineWidth}
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path
            {d}
            fill="none"
            stroke={layer.color}
            stroke-width={strokeWidth}
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        {/if}
      {/each}
    </g>
  {/each}

  {#if eraserPreview}
    <circle
      cx={eraserPreview.x}
      cy={eraserPreview.y}
      r={eraserPreview.radius}
      fill="rgb(26 20 14 / 0.18)"
      stroke="#f5ecd8"
      stroke-width={Math.max(1, strokeWidth * 0.5)}
      stroke-dasharray="4 3"
    />
  {/if}

  {#each pings as ping (ping.id)}
    <g class="map-ping" transform={`translate(${ping.x} ${ping.y})`} style:--ping-color={ping.color}>
      <circle class="ping-ring r1" r={strokeWidth * 3} />
      <circle class="ping-ring r2" r={strokeWidth * 3} />
      <circle r={strokeWidth * 1.4} fill="rgb(26 20 14 / 0.85)" />
      <circle r={strokeWidth * 1.05} fill={ping.color} />
      {#if ping.name}
        <g transform={`translate(0 ${-strokeWidth * 4.2})`}>
          <rect
            x={-(ping.name.length * strokeWidth * 1.15 + strokeWidth * 2)}
            y={-strokeWidth * 2.2}
            width={ping.name.length * strokeWidth * 2.3 + strokeWidth * 4}
            height={strokeWidth * 4.2}
            rx={strokeWidth * 0.8}
            fill={ping.color}
            stroke="rgb(26 20 14 / 0.8)"
            stroke-width={strokeWidth * 0.35}
          />
          <text
            text-anchor="middle"
            dominant-baseline="central"
            fill={inkOn(ping.color)}
            font-size={strokeWidth * 2.8}
            font-weight="700"
          >
            {ping.name}
          </text>
        </g>
      {/if}
    </g>
  {/each}

  {#each cursors as cursor (cursor.id)}
    <g
      class="remote-cursor"
      class:resting={cursor.resting}
      transform={`translate(${cursor.x} ${cursor.y})`}
    >
      {#if cursor.tool === "eraser"}
        <circle
          r={strokeWidth * 3.2}
          fill="rgb(26 20 14 / 0.2)"
          stroke="#f5ecd8"
          stroke-width={strokeWidth * 0.55}
        />
      {:else if cursor.tool === "pen"}
        <circle
          r={strokeWidth * 1.5}
          fill="none"
          stroke={cursor.color}
          stroke-width={strokeWidth * 0.5}
        />
        <polygon
          points={`0,0 ${strokeWidth * 1.8},${-strokeWidth * 4.6} ${strokeWidth * 3.6},${-strokeWidth * 3.2}`}
          fill={cursor.color}
          stroke="rgb(26 20 14 / 0.8)"
          stroke-width={strokeWidth * 0.35}
        />
      {:else}
        <polygon
          points={`0,0 ${strokeWidth * 3.2},${strokeWidth * 1.4} ${strokeWidth * 1.3},${strokeWidth * 3.4}`}
          fill={cursor.color}
          stroke="rgb(26 20 14 / 0.85)"
          stroke-width={strokeWidth * 0.4}
        />
      {/if}
      <g class="cursor-label" transform={`translate(${strokeWidth * 2.6} ${strokeWidth * 4.2})`}>
        <rect
          x={-strokeWidth}
          y={-strokeWidth * 2}
          width={cursor.name.length * strokeWidth * 2.1 + strokeWidth * 3}
          height={strokeWidth * 3.8}
          rx={strokeWidth * 0.7}
          fill={cursor.color}
          stroke="rgb(26 20 14 / 0.75)"
          stroke-width={strokeWidth * 0.3}
        />
        <text
          x={strokeWidth * 0.5}
          dominant-baseline="central"
          fill={inkOn(cursor.color)}
          font-size={strokeWidth * 2.5}
          font-weight="600"
        >
          {cursor.name}
        </text>
      </g>
    </g>
  {/each}
</svg>

<style>
  .bge-sketch-2d {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    overflow: visible;
    z-index: var(--z-draw, 42);
    font-family: var(--font-ui, ui-sans-serif, system-ui, sans-serif);
  }

  .ping-ring {
    fill: none;
    stroke: var(--ping-color);
    stroke-width: 2;
    transform-box: fill-box;
    transform-origin: center;
    animation: bge-map-ping 1.5s cubic-bezier(0.16, 0.84, 0.44, 1) infinite;
  }

  .ping-ring.r2 {
    animation-delay: -0.75s;
  }

  .remote-cursor {
    transition: transform 60ms linear;
  }

  .cursor-label {
    transition: opacity 400ms ease;
  }

  .remote-cursor.resting .cursor-label {
    opacity: 0;
  }

  @keyframes bge-map-ping {
    0% {
      transform: scale(0.45);
      opacity: 0.95;
    }
    100% {
      transform: scale(3.4);
      opacity: 0;
    }
  }
</style>
