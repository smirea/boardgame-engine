import { describe, expect, test } from "bun:test";
import { Bag } from "./bag.ts";
import { PiledDeck, StandardDeck, StratifiedDeck } from "./deck.ts";
import { createRng } from "./rng.ts";

describe("decks and bags", () => {
  test("StratifiedDeck keeps strata sorted without leaking draw order while computing exact draw odds", () => {
    const rng = createRng(42);
    const deck = StratifiedDeck.create(rng, ["rome", "berlin", "cairo", "lima"]);
    expect(deck.strata).toEqual([["berlin", "cairo", "lima", "rome"]]);

    const bottom = deck.drawBottom()!;
    deck.discard(bottom);
    const top1 = deck.draw()!;
    deck.discard(top1);

    const expectedTopStratum = [bottom, top1].toSorted();
    deck.shuffleDiscardOntoTop(rng);
    expect(deck.strata[0]).toEqual(expectedTopStratum);
    expect(deck.shuffleCount).toBe(2);
    expect(deck.lastShuffle?.kind).toBe("riffle");

    const odds1 = deck.drawOdds(1);
    expect(odds1.get(expectedTopStratum[0]!)).toBeCloseTo(0.5, 6);
    expect(odds1.get(expectedTopStratum[1]!)).toBeCloseTo(0.5, 6);
    const odds2 = deck.drawOdds(2);
    expect(odds2.get(expectedTopStratum[0]!)).toBeCloseTo(1, 6);
    expect(odds2.get(expectedTopStratum[1]!)).toBeCloseTo(1, 6);
  });

  test("PiledDeck distributes specials one per pile with larger piles on top and computes exact special draw odds", () => {
    const rng = createRng(99);
    const cards = ["c1", "c2", "c3", "c4", "c5"];
    const deck = PiledDeck.create(rng, cards, ["ep-1", "ep-2"], (c) => c.startsWith("ep-"));

    // 5 cards across 2 piles -> buckets of 3 and 2, plus 1 epidemic each -> sizes 4 and 3 (larger on top).
    expect(deck.piles).toEqual([
      { size: 4, specials: 1 },
      { size: 3, specials: 1 },
    ]);
    // Probability of drawing the 1 epidemic in 2 draws from top pile of 4 is 1 - C(3,2)/C(4,2) = 0.5.
    expect(deck.specialOdds(2)).toBeCloseTo(0.5, 6);
    expect(deck.specialOdds(4)).toBeCloseTo(1, 6);
  });

  test("StandardDeck with reshuffle-discard recycles the discard pile and increments shuffleCount when empty", () => {
    const rng = createRng(7);
    const deck = StandardDeck.create(rng, ["a", "b"], { emptyPolicy: "reshuffle-discard" });
    const first = deck.draw(rng)!;
    const second = deck.draw(rng)!;
    deck.discard(first, second);
    expect(deck.isEmpty).toBe(true);

    const recycled = deck.draw(rng);
    expect(recycled).toBeDefined();
    expect(deck.shuffleCount).toBe(2);
    expect(deck.discardCount).toBe(0);
    expect(deck.count).toBe(1);
  });

  test("Bag draws without replacement, tracks probabilities, and refills from drawn items when enabled", () => {
    const rng = createRng(123);
    const bag = Bag.create<string>([], { autoRefill: true });
    bag.addMany("red", 2);
    bag.addMany("blue", 2);

    expect(bag.probabilityOf((item) => item === "red")).toBeCloseTo(0.5, 6);
    const four = bag.drawMany(rng, 4);
    expect(four.filter((x) => x === "red").length).toBe(2);
    expect(four.filter((x) => x === "blue").length).toBe(2);
    expect(bag.isEmpty).toBe(true);

    const fifth = bag.draw(rng);
    expect(fifth).toBeDefined();
    expect(bag.refillCount).toBe(1);
    expect(bag.size).toBe(3);
  });
});
