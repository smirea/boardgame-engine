---
"@stefan.inc/boardgame-engine": minor
---

Automatically map pingable elements (`{@attach pingable(...)}`, `DeckPile`, `HandFan`, `CardSpread`, `TopTip`, `VoteButton`, `pingAttrs`, and raw `data-ping*` elements) into rich `@stefan.inc/feedback-engine` component nodes via `connectPingFeedback`, `@stefan.inc/boardgame-engine/feedback` (`setupTabletopFeedback`), and the `@stefan.inc/boardgame-engine/vite` (`boardgameFeedback`) Svelte preprocessor, and add `toFeedback()` summaries to `Deck` and `Bag`.
