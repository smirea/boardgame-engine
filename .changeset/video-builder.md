---
'@stefan.inc/boardgame-engine': minor
---

Add deterministic multi-track video/trailer builder primitives:

- Core (`.`): `createVideoTimeline`, `cameraPose3D`, `VIDEO_EASINGS`, `formatVideoTimecode`, `StereoBus` (L1 ring-buffer cross-coupled hall reverb with bounded feedback & DC blocker), `mixSplicedVoices`, `masterVideoMix`, and `encodeWav16`.
- Browser (`./browser`): synchronized 3-stem `TrailerAudioPlayer`, `registerTrailerCapture`, and `waitAnimationFrame`.
- Svelte 5 (`./svelte`): drop-in multi-track NLE `<TrailerWorkbench>` component with click/drag scrubbing, live voice caption bar, 3-stem mixer, Loop Shot, `0.5×`/`1×` speed, keyboard shortcuts, and automatic Feedback Engine tagging.
- Bun CLI (`./video-export`): `exportTrailerVideo`, `runTrailerExportCli`, and parallel `decodeAudioClipsWithFfmpeg` with fast JPEG q=96 piped capture (`--lossless` PNG option), lossless PNG poster & `--keyframes-only` mode, and signal-safe cleanup.
