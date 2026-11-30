import { describe, expect, test } from "bun:test";
import { transformPingFeedback } from "./index.js";

describe("boardgameFeedback Svelte preprocessor", () => {
  test("injects file:line into pingable() and raw data-ping/pingAttrs elements while preserving explicit feedback() tags in either preprocessor order", () => {
    const source = `<script lang="ts">
  import { pingable } from "@stefan.inc/boardgame-engine/svelte";
  import { pingAttrs } from "@stefan.inc/boardgame-engine/browser";
  import { feedback } from "@stefan.inc/feedback-engine/svelte";
  let id = "cairo";
</script>
<div {@attach pingable(\`card:\${id}\`, () => ({ id }))}>card</div>
<div data-ping="incidents" aria-label="3 left">track</div>
<div {...pingAttrs("deck:player")}>deck</div>
<div data-ping="card:1" {@attach feedback("Searched card", () => ({ id }))}>explicit</div>
<div data-ping="card:2" {@attach feedback.at("a.svelte:11", "A")("Already rewritten")}>rewritten</div>
<div data-ping="card:3" data-ping-no-feedback>opt-out</div>`;

    const out = transformPingFeedback(source, "src/lib/Table.svelte");
    expect(out).toBeDefined();
    expect(out).toContain(
      'import { __bgePingFeedback, __bgeExplicitFeedback } from "@stefan.inc/boardgame-engine/svelte";',
    );
    expect(out).toContain('{@attach pingable.at("src/lib/Table.svelte:7", "Table")(`card:${id}`');
    expect(out).toContain(
      '<div data-ping="incidents" aria-label="3 left" {@attach __bgePingFeedback("src/lib/Table.svelte:8", "Table")}>track</div>',
    );
    expect(out).toContain(
      '<div {...pingAttrs("deck:player")} {@attach __bgePingFeedback("src/lib/Table.svelte:9", "Table")}>deck</div>',
    );
    expect(out).toContain(
      '<div data-ping="card:1" {@attach __bgeExplicitFeedback()} {@attach feedback("Searched card", () => ({ id }))}>explicit</div>',
    );
    expect(out).toContain(
      '<div data-ping="card:2" {@attach __bgeExplicitFeedback()} {@attach feedback.at("a.svelte:11", "A")("Already rewritten")}>rewritten</div>',
    );
    expect(out).toContain('<div data-ping="card:3" data-ping-no-feedback>opt-out</div>');
  });

  test("injects a script block for scriptless components with data-ping and rewrites boardgame-engine/feedback calls", () => {
    const scriptless = '<button data-ping="hud:storage">Storage</button>';
    const scriptlessOut = transformPingFeedback(scriptless, "src/routes/+page.svelte");
    expect(scriptlessOut).toBe(
      '<script>\n  import { __bgePingFeedback } from "@stefan.inc/boardgame-engine/svelte";\n</script>\n' +
        '<button data-ping="hud:storage" {@attach __bgePingFeedback("src/routes/+page.svelte:1", "Page")}>Storage</button>',
    );

    const bgeFeedback = `<script lang="ts">
  import { DeckPile } from "@stefan.inc/boardgame-engine/svelte";
  import { feedback } from "@stefan.inc/boardgame-engine/feedback";
  let { count } = $props();
</script>
<section data-ping="hud:status" {@attach feedback()}>status</section>
<DeckPile pingTarget="deck:player" label="Player Deck" {count} />`;
    const bgeOut = transformPingFeedback(bgeFeedback, "src/lib/Status.svelte");
    expect(bgeOut).toContain(
      '{@attach feedback.at("src/lib/Status.svelte:6", "Status", () => ({ count }))()}',
    );
    expect(bgeOut).toContain(
      '<DeckPile pingTarget="deck:player" label="Player Deck" {count} feedbackSource="src/lib/Status.svelte:7" />',
    );
    expect(bgeOut).not.toContain("__bgeExplicitFeedback");
    expect(bgeOut).not.toContain("__bgePingFeedback");
  });
});
