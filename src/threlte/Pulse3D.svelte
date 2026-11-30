<script lang="ts">
  import { T, useThrelte } from "@threlte/core";
  import { onMount } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { Tween } from "svelte/motion";
  import type { Point2D } from "../core/sketch.ts";

  type Props = {
    at: Point2D;
    color: string;
    size?: number;
    duration?: number;
    delay?: number;
    elevation?: number;
  };

  let {
    at,
    color,
    size = 8,
    duration = 1200,
    delay = 0,
    elevation = 0.7,
  }: Props = $props();

  const { invalidate } = useThrelte();
  const progress = new Tween(0, { easing: cubicOut });
  let started = $state(false);

  $effect(() => {
    void progress.current;
    invalidate();
  });

  onMount(() => {
    const timer = setTimeout(() => {
      started = true;
      void progress.set(1, { duration });
    }, delay);
    return () => clearTimeout(timer);
  });
</script>

{#if started && progress.current < 1}
  <T.Mesh
    position={[at.x, elevation, at.y]}
    rotation.x={-Math.PI / 2}
    scale={0.2 + progress.current * size}
  >
    <T.RingGeometry args={[0.82, 1, 48]} />
    <T.MeshBasicMaterial
      {color}
      transparent
      opacity={(1 - progress.current) * 0.95}
      depthWrite={false}
    />
  </T.Mesh>
{/if}
