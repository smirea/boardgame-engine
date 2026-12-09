import type {
  ComponentConstructorOptions,
  ComponentInternals,
  Snippet,
  SvelteComponent,
} from "svelte";
import type { TrailerAudioPlayer } from "../browser/video-player.ts";
import type { CompiledVideoShot, CompiledVideoTimeline } from "../core/video-timeline.ts";

export type TrailerWorkbenchProps<
  ShotId extends string = string,
  ShotMeta = Record<string, unknown>,
  CuePayload = Record<string, unknown>,
  SpanPayload = Record<string, unknown>,
> = {
  timeline: CompiledVideoTimeline<ShotId, ShotMeta, CuePayload, SpanPayload>;
  audio?: TrailerAudioPlayer | null;
  hasSfxStem?: boolean;
  captureMode?: boolean;
  initialMs?: number;
  stageReady?: boolean;
  title?: string;
  lede?: string;
  backHref?: string;
  backLabel?: string;
  cinemaHref?: string;
  exportCmd?: string;
  exportNpmScript?: string;
  disposeAudio?: boolean;
  header?: Snippet;
  stage: Snippet<[{ timeMs: number; captureMode: boolean; seekTo: (ms: number) => void }]>;
  telemetry?: Snippet<
    [{ shot: NoInfer<CompiledVideoShot<ShotId, ShotMeta>>; timeMs: number }]
  >;
  beatNotes?: Snippet<
    [{ shot: NoInfer<CompiledVideoShot<ShotId, ShotMeta>>; timeMs: number }]
  >;
  ontimechange?: (timeMs: number) => void;
};

interface TrailerWorkbenchComponent {
  new <
    ShotId extends string = string,
    ShotMeta = Record<string, unknown>,
    CuePayload = Record<string, unknown>,
    SpanPayload = Record<string, unknown>,
  >(
    options: ComponentConstructorOptions<
      TrailerWorkbenchProps<ShotId, ShotMeta, CuePayload, SpanPayload>
    >,
  ): SvelteComponent<
    TrailerWorkbenchProps<ShotId, ShotMeta, CuePayload, SpanPayload>,
    Record<string, never>,
    Record<string, never>
  > & {
    $$bindings?: "";
  };
  <
    ShotId extends string = string,
    ShotMeta = Record<string, unknown>,
    CuePayload = Record<string, unknown>,
    SpanPayload = Record<string, unknown>,
  >(
    this: void,
    internals: ComponentInternals,
    props: TrailerWorkbenchProps<ShotId, ShotMeta, CuePayload, SpanPayload>,
  ): Record<string, never>;
  z_$$bindings?: "";
}

declare const TrailerWorkbench: TrailerWorkbenchComponent;
export default TrailerWorkbench;
