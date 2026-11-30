import type { RngState } from "./rng.ts";
import { shuffle } from "./rng.ts";

export type ShuffleKind = "full" | "restack" | "riffle";

export type ShuffleEvent = {
  count: number;
  kind: ShuffleKind;
  cards: number;
};

export type DeckState<T> = {
  /** Top of the deck first. */
  cards: T[];
  /** Most recently discarded card last. */
  discard: T[];
  /** Monotonic shuffle counter used by UI layers to trigger shuffle animations in sync. */
  shuffleCount: number;
  lastShuffle: ShuffleEvent | null;
};

export type EmptyDrawPolicy = "return-undefined" | "reshuffle-discard" | "throw";

function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  const m = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= m; i++) {
    result = (result * (n - m + i)) / i;
  }
  return result;
}

// Abstract Deck base class operating over a plain JSON-serializable `DeckState<T>` (Immer-draft compatible).
export abstract class Deck<T, S extends DeckState<T> = DeckState<T>> {
  readonly state: S;

  protected constructor(state: S) {
    this.state = state;
  }

  get count(): number {
    return this.state.cards.length;
  }

  get discardCount(): number {
    return this.state.discard.length;
  }

  get isEmpty(): boolean {
    return this.state.cards.length === 0;
  }

  get shuffleCount(): number {
    return this.state.shuffleCount;
  }

  get lastShuffle(): ShuffleEvent | null {
    return this.state.lastShuffle;
  }

  protected recordShuffle(kind: ShuffleKind, cards: number): void {
    this.state.shuffleCount += 1;
    this.state.lastShuffle = { count: this.state.shuffleCount, kind, cards };
    this.onShuffled(kind, cards);
  }

  protected abstract handleEmptyDraw(rng?: RngState): boolean;

  protected onCardDrawnFromTop(_card: T): void {}
  protected onCardDrawnFromBottom(_card: T): void {}
  protected onCardRemoved(_card: T, _index: number): void {}
  protected onShuffled(_kind: ShuffleKind, _cards: number): void {}

  draw(rng?: RngState): T | undefined {
    if (this.state.cards.length === 0) {
      if (!this.handleEmptyDraw(rng) || this.state.cards.length === 0) {
        return undefined;
      }
    }
    const card = this.state.cards.shift()!;
    this.onCardDrawnFromTop(card);
    return card;
  }

  drawMany(count: number, rng?: RngState): T[] {
    if (!Number.isInteger(count) || count < 0) {
      throw new RangeError(`drawMany requires a non-negative integer, got ${count}`);
    }
    const drawn: T[] = [];
    for (let i = 0; i < count; i++) {
      const card = this.draw(rng);
      if (card === undefined) break;
      drawn.push(card);
    }
    return drawn;
  }

  drawBottom(): T | undefined {
    if (this.state.cards.length === 0) return undefined;
    const card = this.state.cards.pop()!;
    this.onCardDrawnFromBottom(card);
    return card;
  }

  peek(count = 1): readonly T[] {
    return this.state.cards.slice(0, Math.max(0, count));
  }

  peekBottom(count = 1): readonly T[] {
    if (count <= 0) return [];
    return this.state.cards.slice(-count);
  }

  putTop(...cards: T[]): void {
    if (cards.length === 0) return;
    this.state.cards.unshift(...cards);
  }

  putBottom(...cards: T[]): void {
    if (cards.length === 0) return;
    this.state.cards.push(...cards);
  }

  insertAt(index: number, card: T): void {
    const clamped = Math.max(0, Math.min(this.state.cards.length, index));
    this.state.cards.splice(clamped, 0, card);
  }

  discard(...cards: T[]): void {
    if (cards.length === 0) return;
    this.state.discard.push(...cards);
  }

  remove(predicate: (card: T) => boolean): T | undefined {
    const index = this.state.cards.findIndex(predicate);
    if (index === -1) return undefined;
    const [removed] = this.state.cards.splice(index, 1);
    this.onCardRemoved(removed!, index);
    return removed;
  }

  shuffle(rng: RngState): void {
    this.state.cards = shuffle(rng, this.state.cards);
    this.recordShuffle("full", this.state.cards.length);
  }

  shuffleDiscardIntoDeck(rng: RngState): number {
    const recycled = this.state.discard.splice(0);
    if (recycled.length === 0) return 0;
    this.state.cards = shuffle(rng, [...this.state.cards, ...recycled]);
    this.recordShuffle("full", this.state.cards.length);
    return recycled.length;
  }

  shuffleDiscardOntoTop(rng: RngState): number {
    const recycled = this.state.discard.splice(0);
    if (recycled.length === 0) return 0;
    this.state.cards.unshift(...shuffle(rng, recycled));
    this.recordShuffle("riffle", recycled.length);
    return recycled.length;
  }

  toState(): S {
    return this.state;
  }

  toFeedback(): Record<string, unknown> {
    return {
      count: this.count,
      discardCount: this.discardCount,
      shuffleCount: this.shuffleCount,
    };
  }
}

export class StandardDeck<T> extends Deck<T, DeckState<T>> {
  readonly #emptyPolicy: EmptyDrawPolicy;

  constructor(state: DeckState<T>, options?: { emptyPolicy?: EmptyDrawPolicy }) {
    super(state);
    this.#emptyPolicy = options?.emptyPolicy ?? "return-undefined";
  }

  static create<T>(
    rng: RngState | null,
    cards: readonly T[],
    options?: { emptyPolicy?: EmptyDrawPolicy; discard?: readonly T[] },
  ): StandardDeck<T> {
    const initialCards = rng ? shuffle(rng, cards) : [...cards];
    return new StandardDeck(
      {
        cards: initialCards,
        discard: options?.discard ? [...options.discard] : [],
        shuffleCount: rng ? 1 : 0,
        lastShuffle: rng ? { count: 1, kind: "full", cards: initialCards.length } : null,
      },
      options,
    );
  }

  static fromState<T>(
    state: DeckState<T>,
    options?: { emptyPolicy?: EmptyDrawPolicy },
  ): StandardDeck<T> {
    return new StandardDeck(state, options);
  }

  protected override handleEmptyDraw(rng?: RngState): boolean {
    if (this.#emptyPolicy === "throw") {
      throw new Error("Cannot draw from an empty deck");
    }
    if (this.#emptyPolicy === "reshuffle-discard") {
      if (this.state.discard.length === 0) return false;
      if (!rng) {
        throw new Error("StandardDeck with emptyPolicy='reshuffle-discard' requires rng on draw");
      }
      this.shuffleDiscardIntoDeck(rng);
      return this.state.cards.length > 0;
    }
    return false;
  }
}

export type StratifiedDeckState<T> = DeckState<T> & {
  /** Top stratum first; each stratum is sorted so it carries no order information. */
  strata: T[][];
};

function defaultCompare<T>(a: T, b: T): number {
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

// Tracks public deck strata (e.g. Pandemic Infection / Threat decks) so UI can show exact draw odds without leaking order.
export class StratifiedDeck<T extends string | number = string> extends Deck<
  T,
  StratifiedDeckState<T>
> {
  readonly #compare: (a: T, b: T) => number;

  constructor(state: StratifiedDeckState<T>, compare: (a: T, b: T) => number = defaultCompare) {
    super(state);
    this.#compare = compare;
  }

  static create<T extends string | number = string>(
    rng: RngState,
    cards: readonly T[],
    compare: (a: T, b: T) => number = defaultCompare,
  ): StratifiedDeck<T> {
    const order = shuffle(rng, cards);
    const strata = cards.length ? [[...cards].sort(compare)] : [];
    return new StratifiedDeck(
      {
        cards: order,
        discard: [],
        strata,
        shuffleCount: 1,
        lastShuffle: { count: 1, kind: "full", cards: order.length },
      },
      compare,
    );
  }

  static fromState<T extends string | number = string>(
    state: StratifiedDeckState<T>,
    compare: (a: T, b: T) => number = defaultCompare,
  ): StratifiedDeck<T> {
    return new StratifiedDeck(state, compare);
  }

  get strata(): readonly (readonly T[])[] {
    return this.state.strata;
  }

  #removeFromStratum(stratumIndex: number, card: T): void {
    const stratum = this.state.strata[stratumIndex];
    if (!stratum) return;
    const at = stratum.indexOf(card);
    if (at !== -1) stratum.splice(at, 1);
    if (stratum.length === 0) this.state.strata.splice(stratumIndex, 1);
  }

  protected override handleEmptyDraw(): boolean {
    return false;
  }

  protected override onCardDrawnFromTop(card: T): void {
    this.#removeFromStratum(0, card);
  }

  protected override onCardDrawnFromBottom(card: T): void {
    this.#removeFromStratum(this.state.strata.length - 1, card);
  }

  protected override onCardRemoved(card: T): void {
    const idx = this.state.strata.findIndex((stratum) => stratum.includes(card));
    if (idx !== -1) this.#removeFromStratum(idx, card);
  }

  override putTop(...cards: T[]): void {
    if (cards.length === 0) return;
    super.putTop(...cards);
    this.state.strata.unshift(...cards.map((card) => [card]));
  }

  override putBottom(...cards: T[]): void {
    if (cards.length === 0) return;
    super.putBottom(...cards);
    this.state.strata.push(...cards.map((card) => [card]));
  }

  override shuffle(rng: RngState): void {
    super.shuffle(rng);
    this.state.strata = this.state.cards.length ? [[...this.state.cards].sort(this.#compare)] : [];
  }

  override shuffleDiscardIntoDeck(rng: RngState): number {
    const count = super.shuffleDiscardIntoDeck(rng);
    if (count > 0) {
      this.state.strata = this.state.cards.length
        ? [[...this.state.cards].sort(this.#compare)]
        : [];
    }
    return count;
  }

  override shuffleDiscardOntoTop(rng: RngState): number {
    const recycled = this.state.discard.splice(0);
    if (recycled.length === 0) return 0;
    this.stackOnTop(rng, recycled);
    return recycled.length;
  }

  stackOnTop(rng: RngState, cards: readonly T[]): void {
    if (cards.length === 0) return;
    this.state.cards.unshift(...shuffle(rng, cards));
    this.state.strata.unshift([...cards].sort(this.#compare));
    this.recordShuffle("riffle", cards.length);
  }

  shuffleInto(rng: RngState, cards: readonly T[]): void {
    const all = [...this.state.cards, ...cards];
    this.state.cards = shuffle(rng, all);
    this.state.strata = all.length ? [[...all].sort(this.#compare)] : [];
    this.recordShuffle("full", all.length);
  }

  restackTop(order: readonly T[]): void {
    for (const card of order) this.remove((candidate) => candidate === card);
    this.state.cards.unshift(...order);
    this.state.strata.unshift(...order.map((card) => [card]));
    this.recordShuffle("restack", order.length);
  }

  drawOdds(draws: number): Map<T, number> {
    return stratifiedDrawOdds(this.state.strata, draws);
  }

  override toFeedback(): Record<string, unknown> {
    return {
      ...super.toFeedback(),
      strata: this.state.strata.map((stratum) => stratum.length),
    };
  }
}

// Exact probability of seeing at least one copy of each card value within the next `draws` draws.
export function stratifiedDrawOdds<T>(
  strata: readonly (readonly T[])[],
  draws: number,
): Map<T, number> {
  const missProb = new Map<T, number>();
  let remaining = Math.max(0, Math.floor(draws));

  for (const stratum of strata) {
    if (remaining <= 0) break;
    const size = stratum.length;
    if (size === 0) continue;
    const take = Math.min(remaining, size);
    const counts = new Map<T, number>();
    for (const card of stratum) {
      counts.set(card, (counts.get(card) ?? 0) + 1);
    }
    const denom = choose(size, take);
    for (const [card, k] of counts) {
      const pMiss = denom > 0 ? choose(size - k, take) / denom : 1;
      missProb.set(card, (missProb.get(card) ?? 1) * pMiss);
    }
    remaining -= take;
  }

  const hitProb = new Map<T, number>();
  for (const [card, pMiss] of missProb) {
    hitProb.set(card, Math.max(0, Math.min(1, 1 - pMiss)));
  }
  return hitProb;
}

export type DeckPileInfo = {
  size: number;
  specials: number;
};

export type PiledDeckState<T> = DeckState<T> & {
  /** Top pile first. */
  piles: DeckPileInfo[];
};

// Deals cards into even piles with one special card (e.g. Epidemic / Escalation) shuffled into each, larger piles on top.
export class PiledDeck<T> extends Deck<T, PiledDeckState<T>> {
  readonly #isSpecial: (card: T) => boolean;

  constructor(state: PiledDeckState<T>, isSpecial: (card: T) => boolean) {
    super(state);
    this.#isSpecial = isSpecial;
  }

  static create<T>(
    rng: RngState,
    cards: readonly T[],
    specials: readonly T[],
    isSpecial: (card: T) => boolean,
  ): PiledDeck<T> {
    const shuffled = shuffle(rng, cards);
    const pileCount = Math.max(1, specials.length);
    const buckets: T[][] = Array.from({ length: pileCount }, () => []);
    shuffled.forEach((card, index) => buckets[index % pileCount]!.push(card));
    const stacked = buckets.map((bucket, index) =>
      shuffle(rng, specials[index] === undefined ? bucket : [...bucket, specials[index]!]),
    );
    const order = stacked.flat();
    return new PiledDeck(
      {
        cards: order,
        discard: [],
        piles: stacked.map((pile, index) => ({
          size: pile.length,
          specials: specials[index] === undefined ? 0 : 1,
        })),
        shuffleCount: 1,
        lastShuffle: { count: 1, kind: "full", cards: order.length },
      },
      isSpecial,
    );
  }

  static fromState<T>(state: PiledDeckState<T>, isSpecial: (card: T) => boolean): PiledDeck<T> {
    return new PiledDeck(state, isSpecial);
  }

  get piles(): readonly DeckPileInfo[] {
    return this.state.piles;
  }

  protected override handleEmptyDraw(): boolean {
    return false;
  }

  protected override onCardDrawnFromTop(card: T): void {
    const pile = this.state.piles[0];
    if (!pile) return;
    pile.size -= 1;
    if (this.#isSpecial(card)) pile.specials = Math.max(0, pile.specials - 1);
    if (pile.size <= 0) this.state.piles.shift();
  }

  protected override onCardDrawnFromBottom(card: T): void {
    const pile = this.state.piles[this.state.piles.length - 1];
    if (!pile) return;
    pile.size -= 1;
    if (this.#isSpecial(card)) pile.specials = Math.max(0, pile.specials - 1);
    if (pile.size <= 0) this.state.piles.pop();
  }

  specialOdds(draws: number): number {
    return piledSpecialOdds(this.state.piles, draws);
  }

  override toFeedback(): Record<string, unknown> {
    return {
      ...super.toFeedback(),
      piles: this.state.piles,
    };
  }
}

export function piledSpecialOdds(piles: readonly DeckPileInfo[], draws: number): number {
  let remaining = Math.max(0, Math.floor(draws));
  let pMissAll = 1;
  for (const pile of piles) {
    if (remaining <= 0) break;
    if (pile.size <= 0) continue;
    const take = Math.min(remaining, pile.size);
    const denom = choose(pile.size, take);
    const pMiss = denom > 0 ? choose(pile.size - pile.specials, take) / denom : 1;
    pMissAll *= pMiss;
    remaining -= take;
  }
  return Math.max(0, Math.min(1, 1 - pMissAll));
}
