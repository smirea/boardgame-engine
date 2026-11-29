export type RngState = { state: number };

export function hashSeed(seed: string | number): number {
  if (typeof seed === "number") {
    const normalized = seed >>> 0;
    return normalized === 0 ? 0x9e3779b9 : normalized;
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const normalized = h >>> 0;
  return normalized === 0 ? 0x9e3779b9 : normalized;
}

export function createRng(seed: number | string): RngState {
  return { state: hashSeed(seed) };
}

// Mulberry32 step; mutates `rng.state` in place so it works inside Immer drafts and plain JSON saves.
export function nextFloat(rng: RngState): number {
  let t = (rng.state = (rng.state + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextInt(rng: RngState, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`nextInt requires a positive integer bound, got ${maxExclusive}`);
  }
  return Math.floor(nextFloat(rng) * maxExclusive);
}

export function nextBool(rng: RngState, probability = 0.5): boolean {
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
    throw new RangeError(`nextBool probability must be within [0, 1], got ${probability}`);
  }
  if (probability === 0) return false;
  if (probability === 1) return true;
  return nextFloat(rng) < probability;
}

export function shuffle<T>(rng: RngState, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function pickOne<T>(rng: RngState, items: readonly T[]): T {
  if (items.length === 0) throw new Error("pickOne called on empty list");
  return items[nextInt(rng, items.length)]!;
}

export function weightedPick<T>(
  rng: RngState,
  entries: readonly { item: T; weight: number }[],
): T {
  let total = 0;
  for (const entry of entries) {
    if (!Number.isFinite(entry.weight) || entry.weight < 0) {
      throw new RangeError(`weightedPick weight must be non-negative finite, got ${entry.weight}`);
    }
    total += entry.weight;
  }
  if (total <= 0) throw new Error("weightedPick requires positive total weight");
  let roll = nextFloat(rng) * total;
  for (const entry of entries) {
    if (entry.weight <= 0) continue;
    roll -= entry.weight;
    if (roll < 0) return entry.item;
  }
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i]!.weight > 0) return entries[i]!.item;
  }
  throw new Error("weightedPick failed to select an item");
}
