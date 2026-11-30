<script lang="ts">
  import { T, useThrelte } from "@threlte/core";
  import { onDestroy } from "svelte";
  import { CatmullRomCurve3, TubeGeometry, Vector3 } from "three";
  import type { DrawingLayer, Point2D } from "../core/sketch.ts";

  type Props = {
    drawings: readonly DrawingLayer[];
    y?: number;
    radius?: number;
    outlineRadius?: number;
    radialSegments?: number;
    outlineColor?: string;
  };

  let {
    drawings,
    y = 0.65,
    radius = 0.24,
    outlineRadius = 0.35,
    radialSegments = 6,
    outlineColor = "#1a140e",
  }: Props = $props();

  const { invalidate } = useThrelte();

  type CachedStroke = {
    key: string;
    color: string;
    points: readonly Point2D[];
    elevation: number;
    tubeRadius: number;
    outRadius: number;
    radial: number;
    dot: Point2D | null;
    tube: TubeGeometry | null;
    outline: TubeGeometry | null;
  };

  const cache = new Map<string, CachedStroke>();

  function buildStroke(
    key: string,
    color: string,
    points: readonly Point2D[],
    elevation: number,
    tubeRadius: number,
    outRadius: number,
    radial: number,
  ): CachedStroke {
    const clean: Point2D[] = [];
    for (const point of points) {
      const prev = clean[clean.length - 1];
      if (!prev || Math.hypot(point.x - prev.x, point.y - prev.y) > 1e-4) clean.push(point);
    }
    if (clean.length < 2) {
      return {
        key,
        color,
        points,
        elevation,
        tubeRadius,
        outRadius,
        radial,
        dot: clean[0] ?? null,
        tube: null,
        outline: null,
      };
    }
    const curve = new CatmullRomCurve3(
      clean.map((point) => new Vector3(point.x, elevation, point.y)),
      false,
      "centripetal",
    );
    const length = curve.getLength();
    const segments = Math.max(8, Math.min(260, Math.round(length * 2.5)));
    return {
      key,
      color,
      points,
      elevation,
      tubeRadius,
      outRadius,
      radial,
      dot: null,
      tube: new TubeGeometry(curve, segments, tubeRadius, radial),
      outline: new TubeGeometry(curve, segments, outRadius, radial),
    };
  }

  function disposeItem(item: CachedStroke) {
    item.tube?.dispose();
    item.outline?.dispose();
  }

  let rendered = $state.raw<CachedStroke[]>([]);

  $effect(() => {
    const elevation = y;
    const tubeRadius = radius;
    const outRadius = outlineRadius;
    const radial = radialSegments;
    const seen = new Set<string>();
    const next: CachedStroke[] = [];
    for (const entry of drawings) {
      for (const stroke of entry.strokes) {
        const key = `${entry.id}:${stroke.id}`;
        seen.add(key);
        const prev = cache.get(key);
        if (
          prev &&
          prev.points === stroke.points &&
          prev.color === entry.color &&
          prev.elevation === elevation &&
          prev.tubeRadius === tubeRadius &&
          prev.outRadius === outRadius &&
          prev.radial === radial
        ) {
          next.push(prev);
          continue;
        }
        if (prev) disposeItem(prev);
        const built = buildStroke(
          key,
          entry.color,
          stroke.points,
          elevation,
          tubeRadius,
          outRadius,
          radial,
        );
        cache.set(key, built);
        next.push(built);
      }
    }
    for (const [key, item] of cache) {
      if (!seen.has(key)) {
        disposeItem(item);
        cache.delete(key);
      }
    }
    rendered = next;
    invalidate();
  });

  onDestroy(() => {
    for (const item of cache.values()) disposeItem(item);
    cache.clear();
    invalidate();
  });
</script>

{#each rendered as item (item.key)}
  {#if item.tube && item.outline}
    <T.Mesh geometry={item.outline} renderOrder={8}>
      <T.MeshBasicMaterial color={outlineColor} transparent opacity={0.5} depthWrite={false} />
    </T.Mesh>
    <T.Mesh geometry={item.tube} renderOrder={9}>
      <T.MeshBasicMaterial color={item.color} />
    </T.Mesh>
  {:else if item.dot}
    <T.Mesh position={[item.dot.x, y, item.dot.y]} renderOrder={8}>
      <T.SphereGeometry args={[outlineRadius * 1.1, 10, 10]} />
      <T.MeshBasicMaterial color={outlineColor} transparent opacity={0.5} depthWrite={false} />
    </T.Mesh>
    <T.Mesh position={[item.dot.x, y, item.dot.y]} renderOrder={9}>
      <T.SphereGeometry args={[radius * 1.15, 10, 10]} />
      <T.MeshBasicMaterial color={item.color} />
    </T.Mesh>
  {/if}
{/each}
