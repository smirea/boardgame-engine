export type HighlightRun = {
  readonly text: string;
  readonly matched: boolean;
};

export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

export function matchesAllWords(text: string, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const lower = text.toLowerCase();
  return words.every((word) => lower.includes(word));
}

// Splits `text` into matched and unmatched runs for highlighting multi-word search queries.
export function highlightMatches(text: string, words: readonly string[]): HighlightRun[] {
  if (words.length === 0) return [{ text, matched: false }];
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const lowered = new Set(words.map((word) => word.toLowerCase()));
  return text
    .split(new RegExp(`(${escaped.join("|")})`, "gi"))
    .filter(Boolean)
    .map((part) => ({ text: part, matched: lowered.has(part.toLowerCase()) }));
}

export type SearchableSection<Block> = {
  readonly title: string;
  readonly blocks: readonly Block[];
};

export type SearchableChapter<Block, Section extends SearchableSection<Block> = SearchableSection<Block>> = {
  readonly title: string;
  readonly sections: readonly Section[];
};

// Filters structured rulebooks/dossiers by multi-word AND query; a matching section title keeps all searchable blocks.
export function searchChapters<
  Chapter extends SearchableChapter<any, any>,
  Block = Chapter["sections"][number]["blocks"][number],
>(
  chapters: readonly Chapter[],
  query: string,
  options: {
    blockText: (block: Block) => string;
    isSearchable?: (block: Block) => boolean;
  },
): { chapters: Chapter[]; found: number | null } {
  const words = searchWords(query);
  if (words.length === 0) return { chapters: [...chapters], found: null };
  const isSearchable = options.isSearchable ?? (() => true);
  let found = 0;

  const filtered = chapters.flatMap((chapter) => {
    const sections = chapter.sections.flatMap((section: SearchableSection<Block>) => {
      const heading = `${chapter.title} ${section.title}`;
      const blocks = matchesAllWords(heading, words)
        ? section.blocks.filter(isSearchable)
        : section.blocks.filter(
            (block) =>
              isSearchable(block) && matchesAllWords(`${heading} ${options.blockText(block)}`, words),
          );
      found += blocks.length;
      return blocks.length > 0 ? [{ ...section, blocks }] : [];
    });
    return sections.length > 0 ? [{ ...chapter, sections } as Chapter] : [];
  });

  return { chapters: filtered, found };
}
