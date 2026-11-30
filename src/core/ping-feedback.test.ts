import { describe, expect, test } from "bun:test";
import { describe as describeForFeedback } from "@stefan.inc/feedback-engine/core";
import { Bag } from "./bag.ts";
import { StandardDeck, StratifiedDeck } from "./deck.ts";
import {
  buildPingFeedbackData,
  formatPingFeedbackName,
  parsePingTarget,
} from "./ping-feedback.ts";
import { createRng } from "./rng.ts";

describe("ping-feedback formatting contract", () => {
  test("entity kinds, generic area prefixes, and homogeneous groups derive clean Feedback component names", () => {
    expect(parsePingTarget("upkeep-item:abilities:scout")).toEqual({
      raw: "upkeep-item:abilities:scout",
      kind: "upkeep-item",
      id: "abilities:scout",
      segments: ["upkeep-item", "abilities", "scout"],
    });

    expect(formatPingFeedbackName({ target: "card:cairo-01" })).toBe("Card");
    expect(formatPingFeedbackName({ target: "scar-seat:2" })).toBe("Scar Seat");
    expect(formatPingFeedbackName({ target: "incidents" })).toBe("Incidents");
    expect(formatPingFeedbackName({ target: "hud:free-abilities" })).toBe("Free Abilities");
    expect(formatPingFeedbackName({ target: "desk:deck" })).toBe("Deck");
    expect(formatPingFeedbackName({ group: ["card:c1", "card:c2"] })).toBe("Card Group");
    expect(formatPingFeedbackName({ group: ["seat:0"] })).toBe("Seat");
    expect(formatPingFeedbackName({ fallback: ["hud:labs"] })).toBe("Labs");
    expect(formatPingFeedbackName({ target: "card:cairo-01", name: "Searched card" })).toBe(
      "Searched card",
    );
  });

  test("feedback payloads omit undefined fields, unwrap toFeedback() values, and preserve explicit caller fields over auto-parsed ids", () => {
    const payload = buildPingFeedbackData({
      target: "card:cairo-01",
      fallback: ["seat:0"],
      data: { id: "custom-id", city: "Cairo", note: undefined, ping: "ignored-override" },
    });

    expect(payload).toEqual({
      ping: "card:cairo-01",
      pingFallback: "seat:0",
      id: "custom-id",
      city: "Cairo",
    });
    expect(describeForFeedback(payload)).toBe(
      "ping: card:cairo-01\npingFallback: seat:0\nid: custom-id\ncity: Cairo",
    );

    const rng = createRng("feedback-deck");
    const deck = StratifiedDeck.create(rng, ["cairo", "london", "paris"]);
    const deckPayload = buildPingFeedbackData({ target: "deck:infection", data: deck });
    expect(deckPayload).toEqual({
      ping: "deck:infection",
      id: "infection",
      count: 3,
      discardCount: 0,
      shuffleCount: 1,
      strata: [3],
    });
    expect(describeForFeedback(deckPayload)).toBe(
      "ping: deck:infection\nid: infection\ncount: 3\ndiscardCount: 0\nshuffleCount: 1\nstrata: [3]",
    );

    const standard = StandardDeck.create(null, ["a", "b"]);
    const bag = Bag.create(["red", "blue"]);
    expect(describeForFeedback(standard)).toBe("count: 2\ndiscardCount: 0\nshuffleCount: 0");
    expect(describeForFeedback(bag)).toBe("size: 2\ndrawnCount: 0\ndrawCount: 0\nrefillCount: 0");
  });

  test("elements without explicit data fall back to their live DOM accessibility and domain attributes", () => {
    const payload = buildPingFeedbackData({
      target: "incidents",
      dom: {
        label: "3 incidents left",
        testid: "incidents",
        state: { expanded: true },
        attributes: { flash: "false" },
      },
    });

    expect(describeForFeedback(payload)).toBe(
      "ping: incidents\nlabel: 3 incidents left\ntestid: incidents\nexpanded: true\nflash: false",
    );
  });
});
