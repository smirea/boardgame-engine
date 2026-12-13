---
'@stefan.inc/boardgame-engine': patch
---

`createTabletopKeyHandler` no longer takes Space from a focused radio, checkbox, link, select or other control that can use it, and ignores a key another handler already consumed. From a focused control that is disabled or `aria-disabled`, Space advances only when `onAdvance` takes the step. Add `focusedControl`, `isUnavailable` and `pressShortcut`, which activates the live control declaring a key in `aria-keyshortcuts`. `HotkeysModal` reads its type scale, width and maximum height from `--bge-hotkeys-*` custom properties.
