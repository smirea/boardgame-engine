export type CueRunContext = {
  readonly alive: () => boolean;
  readonly reduceMotion: () => boolean;
  readonly pause: (ms: number) => Promise<boolean>;
};

export declare class CueSequencer<Cue, View = undefined> {
  constructor(options?: { reduceMotion?: () => boolean; onCancel?: () => void });
  readonly playing: boolean;
  readonly token: number;
  enqueue(
    cues: readonly Cue[],
    view: View,
    play: (cues: readonly Cue[], view: View, ctx: CueRunContext) => Promise<void>,
  ): void;
  cancel(): void;
}
