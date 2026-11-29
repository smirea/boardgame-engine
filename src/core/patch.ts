export type Patch = {
  p: (string | number)[];
  v?: unknown;
  del?: true;
  len?: number;
  shift?: number;
};

type JsonContainer = Record<string, unknown> | unknown[];

const isJsonContainer = (value: unknown): value is JsonContainer =>
  typeof value === "object" && value !== null;

export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!isJsonContainer(a) || !isJsonContainer(b) || Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return a.length === other.length && a.every((item, index) => jsonEqual(item, other[index]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => key in right && jsonEqual(left[key], right[key]))
  );
}

function shifted(before: unknown[], after: unknown[]): number {
  if (before.length < 2 || after.length === 0 || jsonEqual(before[0], after[0])) return 0;
  for (let dropped = 1; dropped < before.length; dropped++) {
    const kept = before.length - dropped;
    if (kept > after.length || !jsonEqual(before[dropped], after[0])) continue;
    let same = true;
    for (let index = 1; index < kept && same; index++) {
      same = jsonEqual(before[dropped + index], after[index]);
    }
    if (same) return dropped;
  }
  return 0;
}

function walk(before: unknown, after: unknown, path: (string | number)[], out: Patch[]): void {
  if (before === after) return;
  if (
    !isJsonContainer(before) ||
    !isJsonContainer(after) ||
    Array.isArray(before) !== Array.isArray(after)
  ) {
    if (!jsonEqual(before, after)) out.push({ p: path, v: after });
    return;
  }
  if (Array.isArray(before)) {
    const next = after as unknown[];
    const dropped = shifted(before, next);
    const base = dropped ? before.slice(dropped) : before;
    const changes: Patch[] = [];
    if (dropped) changes.push({ p: path, shift: dropped });
    const shared = Math.min(base.length, next.length);
    for (let index = 0; index < shared; index++) {
      walk(base[index], next[index], [...path, index], changes);
    }
    for (let index = shared; index < next.length; index++) {
      changes.push({ p: [...path, index], v: next[index] });
    }
    if (next.length < base.length) changes.push({ p: path, len: next.length });
    // Removing an element from the middle of a sorted list shifts every trailing index; send primitives whole when smaller.
    const whole: Patch = { p: path, v: next };
    const plain =
      changes.length > 1 && next.every((item) => typeof item !== "object" || item === null);
    if (plain && JSON.stringify(whole).length < JSON.stringify(changes).length) {
      out.push(whole);
    } else {
      out.push(...changes);
    }
    return;
  }
  const left = before as Record<string, unknown>;
  const right = after as Record<string, unknown>;
  for (const key of Object.keys(left)) {
    if (!(key in right)) out.push({ p: [...path, key], del: true });
  }
  for (const key of Object.keys(right)) {
    if (key in left) walk(left[key], right[key], [...path, key], out);
    else out.push({ p: [...path, key], v: right[key] });
  }
}

export function diff(before: unknown, after: unknown): Patch[] {
  const out: Patch[] = [];
  walk(before, after, [], out);
  return out;
}

function applyOne(value: unknown, patch: Patch, depth: number): unknown {
  if (depth === patch.p.length) {
    if (patch.shift !== undefined) return (value as unknown[]).slice(patch.shift);
    if (patch.len !== undefined) return (value as unknown[]).slice(0, patch.len);
    return patch.v;
  }
  const key = patch.p[depth]!;
  if (Array.isArray(value)) {
    const copy = [...value];
    copy[key as number] = applyOne(copy[key as number], patch, depth + 1);
    return copy;
  }
  const copy = { ...(value as Record<string, unknown>) };
  if (depth === patch.p.length - 1 && patch.del) delete copy[key];
  else copy[key] = applyOne(copy[key], patch, depth + 1);
  return copy;
}

export function applyPatches<T>(base: T, patches: readonly Patch[]): T {
  let next: unknown = base;
  for (const patch of patches) next = applyOne(next, patch, 0);
  return next as T;
}

// Skips branches already frozen, so freezing a structurally shared state visits only what changed.
export function frozen<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) frozen(child);
  return Object.freeze(value);
}

const isPlain = (value: unknown): value is Record<string, unknown> | unknown[] =>
  typeof value === "object" &&
  value !== null &&
  (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype);

// Returns `next` reusing unchanged object/array references from `previous` so reactive views avoid needless redraws.
export function reconcile<T>(previous: T | undefined, next: T): T {
  if (Object.is(previous, next) || !isPlain(previous) || !isPlain(next)) return next;
  if (Array.isArray(previous) !== Array.isArray(next)) return next;
  if (Array.isArray(next)) {
    const before = previous as unknown[];
    let same = before.length === next.length;
    const merged = next.map((item, index) => {
      const kept = reconcile(before[index], item);
      if (kept !== before[index]) same = false;
      return kept;
    });
    return (same ? previous : merged) as T;
  }
  const before = previous as Record<string, unknown>;
  const keys = Object.keys(next);
  let same = keys.length === Object.keys(before).length;
  const merged: Record<string, unknown> = {};
  for (const key of keys) {
    const kept = reconcile(before[key], (next as Record<string, unknown>)[key]);
    if (kept !== before[key] || !(key in before)) same = false;
    merged[key] = kept;
  }
  return (same ? previous : merged) as T;
}

export function reconciler<T>(): (next: T) => T {
  let previous: T | undefined;
  return (next) => {
    previous = reconcile(previous, next);
    return previous;
  };
}
