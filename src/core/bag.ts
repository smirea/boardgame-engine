import type { RngState } from "./rng.ts";
import { nextInt } from "./rng.ts";

export type BagState<T> = {
  items: T[];
  drawn: T[];
  drawCount: number;
  refillCount: number;
};

export type BagOptions = {
  autoRefill?: boolean;
};

// Random draw bag operating over plain JSON-serializable `BagState<T>` (Immer-draft compatible).
export class Bag<T> {
  readonly state: BagState<T>;
  readonly #autoRefill: boolean;

  constructor(state: BagState<T>, options?: BagOptions) {
    this.state = state;
    this.#autoRefill = options?.autoRefill ?? false;
  }

  static create<T>(items: readonly T[] = [], options?: BagOptions): Bag<T> {
    return new Bag(
      {
        items: [...items],
        drawn: [],
        drawCount: 0,
        refillCount: 0,
      },
      options,
    );
  }

  static fromState<T>(state: BagState<T>, options?: BagOptions): Bag<T> {
    return new Bag(state, options);
  }

  get size(): number {
    return this.state.items.length;
  }

  get drawnCount(): number {
    return this.state.drawn.length;
  }

  get isEmpty(): boolean {
    return this.state.items.length === 0;
  }

  get drawCount(): number {
    return this.state.drawCount;
  }

  get refillCount(): number {
    return this.state.refillCount;
  }

  add(...items: T[]): void {
    if (items.length === 0) return;
    this.state.items.push(...items);
  }

  addMany(item: T, count: number): void {
    if (!Number.isInteger(count) || count < 0) {
      throw new RangeError(`addMany requires a non-negative integer, got ${count}`);
    }
    for (let i = 0; i < count; i++) {
      this.state.items.push(item);
    }
  }

  draw(rng: RngState): T | undefined {
    if (this.state.items.length === 0) {
      if (!this.#autoRefill || this.state.drawn.length === 0) return undefined;
      this.refill();
    }
    const index = nextInt(rng, this.state.items.length);
    const [picked] = this.state.items.splice(index, 1);
    const item = picked!;
    this.state.drawn.push(item);
    this.state.drawCount += 1;
    return item;
  }

  drawMany(rng: RngState, count: number): T[] {
    if (!Number.isInteger(count) || count < 0) {
      throw new RangeError(`drawMany requires a non-negative integer, got ${count}`);
    }
    const picked: T[] = [];
    for (let i = 0; i < count; i++) {
      const item = this.draw(rng);
      if (item === undefined) break;
      picked.push(item);
    }
    return picked;
  }

  peekRandom(rng: RngState): T | undefined {
    if (this.state.items.length === 0) return undefined;
    return this.state.items[nextInt(rng, this.state.items.length)];
  }

  returnItems(...items: T[]): void {
    for (const item of items) {
      const idx = this.state.drawn.indexOf(item);
      if (idx !== -1) this.state.drawn.splice(idx, 1);
      this.state.items.push(item);
    }
  }

  refill(): number {
    const moved = this.state.drawn.splice(0);
    if (moved.length === 0) return 0;
    this.state.items.push(...moved);
    this.state.refillCount += 1;
    return moved.length;
  }

  remove(predicate: (item: T) => boolean): T | undefined {
    const idx = this.state.items.findIndex(predicate);
    if (idx === -1) return undefined;
    return this.state.items.splice(idx, 1)[0];
  }

  probabilityOf(predicate: (item: T) => boolean): number {
    if (this.state.items.length === 0) return 0;
    let hits = 0;
    for (const item of this.state.items) {
      if (predicate(item)) hits++;
    }
    return hits / this.state.items.length;
  }

  counts<K extends string>(keyOf: (item: T) => K): Partial<Record<K, number>> {
    const map: Partial<Record<K, number>> = {};
    for (const item of this.state.items) {
      const key = keyOf(item);
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }

  toState(): BagState<T> {
    return this.state;
  }

  toFeedback(): Record<string, unknown> {
    return {
      size: this.size,
      drawnCount: this.drawnCount,
      drawCount: this.drawCount,
      refillCount: this.refillCount,
    };
  }
}
