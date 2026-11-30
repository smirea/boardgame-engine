import { describe, expect, test } from "bun:test";
import { highlightMatches, searchChapters, searchWords } from "./search.ts";

describe("document search and highlighting", () => {
  test("searchChapters matches all words across chapter/section/block and keeps full section when heading matches", () => {
    const book = [
      {
        title: "Infections",
        sections: [
          {
            title: "Outbreak Chain",
            blocks: [
              { t: "p" as const, text: "Place cubes on adjacent cities." },
              { t: "p" as const, text: "Advance the incident marker." },
              { t: "slot" as const },
            ],
          },
          {
            title: "Drawing Cards",
            blocks: [{ t: "p" as const, text: "Draw from the bottom on an escalation." }],
          },
        ],
      },
    ];

    const byHeading = searchChapters(book, "outbreak chain", {
      blockText: (b) => (b.t === "p" ? b.text : ""),
      isSearchable: (b) => b.t !== "slot",
    });
    expect(byHeading.found).toBe(2);
    expect(byHeading.chapters[0]?.sections[0]?.blocks).toHaveLength(2);

    const byBody = searchChapters(book, "infections escalation", {
      blockText: (b) => (b.t === "p" ? b.text : ""),
      isSearchable: (b) => b.t !== "slot",
    });
    expect(byBody.found).toBe(1);
    expect(byBody.chapters[0]?.sections[0]?.title).toBe("Drawing Cards");
  });

  test("highlightMatches splits matched words case-insensitively without losing original casing", () => {
    const words = searchWords("agent cover");
    expect(highlightMatches("Blown Cover exposes the AGENT.", words)).toEqual([
      { text: "Blown ", matched: false },
      { text: "Cover", matched: true },
      { text: " exposes the ", matched: false },
      { text: "AGENT", matched: true },
      { text: ".", matched: false },
    ]);
  });
});
