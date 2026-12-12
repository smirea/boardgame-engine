---
'@stefan.inc/boardgame-engine': patch
---

Allow a caller to stash the latest turn synchronously with `putSoon(entry, { stash: true })`. Keep the reload snapshot if the browser database rejects recovery. Concurrent readers wait for the same restore and the next access can retry without losing the last turn.
