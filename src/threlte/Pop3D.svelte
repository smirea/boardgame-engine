<script lang="ts">
  import { T, useThrelte } from "@threlte/core";
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";
  import { Spring } from "svelte/motion";
  import type { Pop3DProps } from "./Pop3D.svelte.d.ts";

  let { position, delay = 0, stiffness = 0.16, damping = 0.38, children }: Pop3DProps = $props();
  const { invalidate } = useThrelte();

  // svelte-ignore state_referenced_locally
  const size = new Spring(0, { stiffness, damping });

  $effect(() => {
    void size.current;
    invalidate();
  });

  onMount(() => {
    const timer = setTimeout(() => {
      size.target = 1;
    }, delay);
    return () => clearTimeout(timer);
  });
</script>

<T.Group {position} scale={Math.max(0.001, size.current)}>
  {@render children()}
</T.Group>
