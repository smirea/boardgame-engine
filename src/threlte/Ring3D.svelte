<script lang="ts">
  import { T, useThrelte } from "@threlte/core";
  import { onMount } from "svelte";
  import { backOut } from "svelte/easing";
  import { Tween } from "svelte/motion";
  import type { Point2D } from "../core/sketch.ts";

  type Props = {
    at: Point2D;
    color: string;
    elevation?: number;
    innerRadius?: number;
    outerRadius?: number;
    duration?: number;
  };

  let {
    at,
    color,
    elevation = 0.18,
    innerRadius = 3.8,
    outerRadius = 4.8,
    duration = 650,
  }: Props = $props();

  const { invalidate } = useThrelte();
  // svelte-ignore state_referenced_locally
  const close = new Tween(0, { duration, easing: backOut });

  $effect(() => {
    void close.current;
    invalidate();
  });

  onMount(() => {
    void close.set(1);
  });

  const scale = $derived(3.2 - close.current * 2.2);
</script>

<T.Group position={[at.x, elevation, at.y]} rotation.x={-Math.PI / 2} {scale}>
  <T.Mesh>
    <T.CircleGeometry args={[outerRadius, 48]} />
    <T.MeshBasicMaterial
      {color}
      transparent
      opacity={Math.min(1, close.current) * 0.22}
      depthWrite={false}
    />
  </T.Mesh>
  <T.Mesh position.z={0.01}>
    <T.RingGeometry args={[innerRadius, outerRadius, 48]} />
    <T.MeshBasicMaterial
      {color}
      transparent
      opacity={Math.min(1, close.current)}
      depthWrite={false}
    />
  </T.Mesh>
</T.Group>
