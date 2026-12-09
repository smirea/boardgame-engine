export type VideoEaseName =
  | "linear"
  | "smoothstep"
  | "easeOutCubic"
  | "easeInCubic"
  | "easeInOutCubic"
  | "snap"
  | "settle";

export const VIDEO_EASINGS: Record<VideoEaseName, (t: number) => number> = {
  linear: (t) => t,
  smoothstep: (t) => t * t * (3 - 2 * t),
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInCubic: (t) => t * t * t,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  snap: (t) => 1 - Math.pow(1 - t, 4),
  settle: (t) => 1 - Math.exp(-6.5 * t) * Math.cos(9.5 * t) * (1 - t),
};

export const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  return VIDEO_EASINGS.smoothstep(clamp01((x - edge0) / (edge1 - edge0)));
};

/** Formats milliseconds as `MM:SS.CC` timecode for director monitors and telemetry. */
export function formatVideoTimecode(ms: number): string {
  const clamped = Math.max(0, ms);
  const mins = Math.floor(clamped / 60_000);
  const sec = Math.floor((clamped % 60_000) / 1000);
  const centis = Math.floor((clamped % 1000) / 10);
  return `${String(mins).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(centis).padStart(2, "0")}`;
}

export type Vec3Tuple = readonly [number, number, number];
export type CameraChannels = Record<string, number>;

/** Builds a 6-channel 3D camera pose (`px, py, pz, tx, ty, tz`) for `VideoShotInput.camera`. */
export function cameraPose3D(position: Vec3Tuple, target: Vec3Tuple): CameraChannels {
  return {
    px: position[0],
    py: position[1],
    pz: position[2],
    tx: target[0],
    ty: target[1],
    tz: target[2],
  };
}

export type VideoCameraKeyframe = {
  /** Normalized 0..1 progress inside the shot. */
  t: number;
  pose: CameraChannels;
  ease?: VideoEaseName;
};

export type VideoTimeRef<ShotId extends string = string> =
  | number
  | { shot: ShotId; offsetMs?: number };

export type VideoShotInput<
  ShotId extends string = string,
  ShotMeta = Record<string, unknown>,
> = {
  id: ShotId;
  code: string;
  title: string;
  durationMs: number;
  surfaceLabel?: string;
  camera?: readonly VideoCameraKeyframe[];
  cameraNote?: string;
  actionSummary?: string;
  audioNote?: string;
  meta: ShotMeta;
};

export type CompiledVideoShot<
  ShotId extends string = string,
  ShotMeta = Record<string, unknown>,
> = VideoShotInput<ShotId, ShotMeta> & {
  index: number;
  startMs: number;
  endMs: number;
};

export type VideoVoiceInput<ShotId extends string = string> = {
  id: string;
  /** Static URL or path of the audio asset, e.g. `/voices/01_01_01.mp3`. */
  src: string;
  speaker: string;
  speakerLabel: string;
  /** Optional compact label for narrow NLE track blocks (defaults to short speaker name). */
  label?: string;
  quote: string;
  /** Splice start inside the source audio file, in seconds. */
  clipStartSec: number;
  /** Splice end inside the source audio file, in seconds. */
  clipEndSec: number;
  at: VideoTimeRef<ShotId>;
  /** Mark true for non-speech audio clips (e.g. screams/stings) excluded from speech collision checks. */
  isSfx?: boolean;
  gain?: number;
  pan?: number;
  /** Music stem duck multiplier while speaking (0..1; default 0.35, 1 = no ducking). */
  duckMusic?: number;
  /** Apply shortwave radio bandpass EQ + subtle air. */
  radio?: boolean;
  fadeInMs?: number;
  fadeOutMs?: number;
  accentColor?: string;
};

export type CompiledVideoVoice = {
  id: string;
  src: string;
  speaker: string;
  speakerLabel: string;
  label: string;
  quote: string;
  clipStartSec: number;
  clipEndSec: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  isSfx: boolean;
  gain: number;
  pan: number;
  duckMusic: number;
  radio: boolean;
  fadeInMs: number;
  fadeOutMs: number;
  accentColor: string;
};

export type VideoSuperInput<ShotId extends string = string> = {
  id: string;
  kicker: string;
  headline: string;
  accent?: string;
  align?: "bottom-left" | "bottom-right";
  at: VideoTimeRef<ShotId>;
  durationMs: number;
  fadeInMs?: number;
  fadeOutMs?: number;
};

export type CompiledVideoSuper = {
  id: string;
  kicker: string;
  headline: string;
  accent: string;
  align: "bottom-left" | "bottom-right";
  startMs: number;
  endMs: number;
  durationMs: number;
  fadeInMs: number;
  fadeOutMs: number;
};

export type VideoSuperPose = {
  id: string;
  kicker: string;
  headline: string;
  accent: string;
  align: "bottom-left" | "bottom-right";
  opacity: number;
  slidePx: number;
};

export type VideoCueInput<
  ShotId extends string = string,
  CuePayload = Record<string, unknown>,
> = {
  id: string;
  kind: string;
  at: VideoTimeRef<ShotId>;
  durationMs: number;
  shake?: number;
  flash?: number;
  flashTone?: string;
  audioGain?: number;
  pan?: number;
  /** Optional CSS color for the NLE cue diamond marker. */
  color?: string;
  payload?: CuePayload;
};

export type CompiledVideoCue<CuePayload = Record<string, unknown>> = {
  id: string;
  kind: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  shake: number;
  flash: number;
  flashTone: string;
  audioGain: number;
  pan: number;
  color: string | undefined;
  payload: CuePayload | undefined;
};

export type ActiveVideoCue<CuePayload = Record<string, unknown>> = CompiledVideoCue<CuePayload> & {
  /** Normalized 0..1 lifecycle progress through the cue. */
  progress: number;
};

export type VideoSpanInput<
  ShotId extends string = string,
  SpanPayload = Record<string, unknown>,
> = {
  id: string;
  track: string;
  at: VideoTimeRef<ShotId>;
  durationMs: number;
  ease?: VideoEaseName;
  payload: SpanPayload;
};

export type CompiledVideoSpan<SpanPayload = Record<string, unknown>> = {
  id: string;
  track: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  ease: VideoEaseName;
  payload: SpanPayload;
};

export type ActiveVideoSpan<SpanPayload = Record<string, unknown>> = CompiledVideoSpan<SpanPayload> & {
  /** Normalized 0..1 eased progress. */
  progress: number;
  /** Normalized 0..1 linear progress. */
  linear: number;
};

export type VideoValidateOptions<
  ShotId extends string = string,
  ShotMeta = Record<string, unknown>,
  CuePayload = Record<string, unknown>,
  SpanPayload = Record<string, unknown>,
> = {
  /** Allowed overlap in milliseconds between consecutive spoken voice clips (default 80ms). */
  voiceOverlapToleranceMs?: number;
  /** Allowed voice overhang past timeline end in milliseconds (default 400ms). */
  voiceEndOverhangMs?: number;
  validateShot?: (shot: CompiledVideoShot<ShotId, ShotMeta>) => void;
  validateCue?: (cue: CompiledVideoCue<CuePayload>) => void;
  validateSpan?: (span: CompiledVideoSpan<SpanPayload>) => void;
};

export type CompiledVideoTimeline<
  ShotId extends string = string,
  ShotMeta = Record<string, unknown>,
  CuePayload = Record<string, unknown>,
  SpanPayload = Record<string, unknown>,
> = {
  readonly fps: number;
  readonly durationMs: number;
  readonly totalFrames: number;
  readonly shots: readonly CompiledVideoShot<ShotId, ShotMeta>[];
  readonly voices: readonly CompiledVideoVoice[];
  readonly supers: readonly CompiledVideoSuper[];
  readonly cues: readonly CompiledVideoCue<CuePayload>[];
  readonly spans: readonly CompiledVideoSpan<SpanPayload>[];
  shotAt(timeMs: number): CompiledVideoShot<ShotId, ShotMeta>;
  shotById(id: ShotId): CompiledVideoShot<ShotId, ShotMeta>;
  sampleCamera(timeMs: number): CameraChannels;
  sampleCamera3D(timeMs: number, shakeScale?: number): { position: Vec3Tuple; target: Vec3Tuple };
  activeVoices(timeMs: number): readonly CompiledVideoVoice[];
  activeSuper(timeMs: number): VideoSuperPose | null;
  activeCues(timeMs: number, kind?: string): readonly ActiveVideoCue<CuePayload>[];
  activeSpans(timeMs: number, track?: string): readonly ActiveVideoSpan<SpanPayload>[];
  cameraShakeAt(timeMs: number): Vec3Tuple;
  flashAt(timeMs: number): { opacity: number; tone: string };
  musicDuckAt(timeSec: number): number;
  /** Precomputes sample-accurate O(N + voices) sidechain ducking gains for the full timeline. */
  computeDuckEnvelope(sampleRate: number): Float32Array;
  validate(options?: VideoValidateOptions<ShotId, ShotMeta, CuePayload, SpanPayload>): void;
};

export type VideoTimelineBuilder<
  ShotId extends string = string,
  ShotMeta = Record<string, unknown>,
  CuePayload = Record<string, unknown>,
  SpanPayload = Record<string, unknown>,
> = {
  shot(spec: VideoShotInput<ShotId, ShotMeta>): VideoTimelineBuilder<ShotId, ShotMeta, CuePayload, SpanPayload>;
  voice(spec: VideoVoiceInput<ShotId>): VideoTimelineBuilder<ShotId, ShotMeta, CuePayload, SpanPayload>;
  superCard(spec: VideoSuperInput<ShotId>): VideoTimelineBuilder<ShotId, ShotMeta, CuePayload, SpanPayload>;
  cue(spec: VideoCueInput<ShotId, CuePayload>): VideoTimelineBuilder<ShotId, ShotMeta, CuePayload, SpanPayload>;
  span(spec: VideoSpanInput<ShotId, SpanPayload>): VideoTimelineBuilder<ShotId, ShotMeta, CuePayload, SpanPayload>;
  build(): CompiledVideoTimeline<ShotId, ShotMeta, CuePayload, SpanPayload>;
};

const DUCK_ATTACK_SEC = 0.09;
const DUCK_RELEASE_SEC = 0.28;

/**
 * Declarative, deterministic multi-track video timeline builder.
 * Shots chain sequentially while spliced voice lines, frame-locked FX cues, motion spans,
 * camera keyframes, and supercards anchor directly to named shots as a single source of truth.
 */
export function createVideoTimeline<
  ShotId extends string = string,
  ShotMeta = Record<string, unknown>,
  CuePayload = Record<string, unknown>,
  SpanPayload = Record<string, unknown>,
>(fps = 30): VideoTimelineBuilder<ShotId, ShotMeta, CuePayload, SpanPayload> {
  const shotInputs: VideoShotInput<ShotId, ShotMeta>[] = [];
  const voiceInputs: VideoVoiceInput<ShotId>[] = [];
  const superInputs: VideoSuperInput<ShotId>[] = [];
  const cueInputs: VideoCueInput<ShotId, CuePayload>[] = [];
  const spanInputs: VideoSpanInput<ShotId, SpanPayload>[] = [];

  const builder: VideoTimelineBuilder<ShotId, ShotMeta, CuePayload, SpanPayload> = {
    shot(spec) {
      shotInputs.push(spec);
      return builder;
    },
    voice(spec) {
      voiceInputs.push(spec);
      return builder;
    },
    superCard(spec) {
      superInputs.push(spec);
      return builder;
    },
    cue(spec) {
      cueInputs.push(spec);
      return builder;
    },
    span(spec) {
      spanInputs.push(spec);
      return builder;
    },
    build() {
      let cursor = 0;
      const shots: CompiledVideoShot<ShotId, ShotMeta>[] = shotInputs.map((s, idx) => {
        const startMs = cursor;
        const endMs = cursor + s.durationMs;
        cursor = endMs;
        return { ...s, index: idx + 1, startMs, endMs };
      });
      const durationMs = cursor;
      const totalFrames = Math.round((durationMs / 1000) * fps);
      const byId = new Map<ShotId, CompiledVideoShot<ShotId, ShotMeta>>(shots.map((s) => [s.id, s]));

      const resolveTime = (ref: VideoTimeRef<ShotId>, context: string): number => {
        if (typeof ref === "number") return ref;
        const target = byId.get(ref.shot);
        if (!target) throw new Error(`Video timeline "${context}" references unknown shot "${ref.shot}"`);
        return target.startMs + (ref.offsetMs ?? 0);
      };

      const voices: CompiledVideoVoice[] = voiceInputs
        .map((v): CompiledVideoVoice => {
          const startMs = resolveTime(v.at, `voice:${v.id}`);
          const durMs = Math.round((v.clipEndSec - v.clipStartSec) * 1000);
          const isSfx = v.isSfx ?? v.speaker === "sfx";
          const defaultLabel = isSfx
            ? v.speakerLabel
            : (v.speakerLabel.trim().split(/\s+/).pop() ?? v.speakerLabel);
          return {
            id: v.id,
            src: v.src,
            speaker: v.speaker,
            speakerLabel: v.speakerLabel,
            label: v.label ?? defaultLabel,
            quote: v.quote,
            clipStartSec: v.clipStartSec,
            clipEndSec: v.clipEndSec,
            startMs,
            endMs: startMs + durMs,
            durationMs: durMs,
            isSfx,
            gain: v.gain ?? 1.0,
            pan: v.pan ?? 0,
            duckMusic: v.duckMusic ?? 0.35,
            radio: v.radio ?? false,
            fadeInMs: v.fadeInMs ?? 24,
            fadeOutMs: v.fadeOutMs ?? 60,
            accentColor: v.accentColor ?? "#d6a549",
          };
        })
        .sort((a, b) => a.startMs - b.startMs);

      const supers: CompiledVideoSuper[] = superInputs
        .map((s): CompiledVideoSuper => {
          const startMs = resolveTime(s.at, `super:${s.id}`);
          return {
            id: s.id,
            kicker: s.kicker,
            headline: s.headline,
            accent: s.accent ?? "default",
            align: s.align ?? "bottom-left",
            startMs,
            endMs: startMs + s.durationMs,
            durationMs: s.durationMs,
            fadeInMs: s.fadeInMs ?? 260,
            fadeOutMs: s.fadeOutMs ?? 220,
          };
        })
        .sort((a, b) => a.startMs - b.startMs);

      const cues: CompiledVideoCue<CuePayload>[] = cueInputs
        .map((c): CompiledVideoCue<CuePayload> => {
          const startMs = resolveTime(c.at, `cue:${c.id}`);
          return {
            id: c.id,
            kind: c.kind,
            startMs,
            endMs: startMs + c.durationMs,
            durationMs: c.durationMs,
            shake: c.shake ?? 0,
            flash: c.flash ?? 0,
            flashTone: c.flashTone ?? "warm",
            audioGain: c.audioGain ?? 1,
            pan: c.pan ?? 0,
            color: c.color,
            payload: c.payload,
          };
        })
        .sort((a, b) => a.startMs - b.startMs);

      const spans: CompiledVideoSpan<SpanPayload>[] = spanInputs
        .map((sp): CompiledVideoSpan<SpanPayload> => {
          const startMs = resolveTime(sp.at, `span:${sp.id}`);
          return {
            id: sp.id,
            track: sp.track,
            startMs,
            endMs: startMs + sp.durationMs,
            durationMs: sp.durationMs,
            ease: sp.ease ?? "easeInOutCubic",
            payload: sp.payload,
          };
        })
        .sort((a, b) => a.startMs - b.startMs);

      // Pre-filter cues that have camera shake or flash so per-frame queries scan only relevant items.
      const shakeCues = cues.filter((c) => c.shake > 0);
      const flashCues = cues.filter((c) => c.flash > 0);
      const duckVoices = voices.filter((v) => v.duckMusic < 0.99);

      const shotAt = (timeMs: number): CompiledVideoShot<ShotId, ShotMeta> => {
        if (shots.length === 0) throw new Error("Video timeline has no shots");
        const t = Math.max(0, Math.min(durationMs - 1, timeMs));
        let lo = 0;
        let hi = shots.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const s = shots[mid]!;
          if (t < s.startMs) hi = mid - 1;
          else if (t >= s.endMs) lo = mid + 1;
          else return s;
        }
        return shots[shots.length - 1]!;
      };

      const shotById = (id: ShotId): CompiledVideoShot<ShotId, ShotMeta> => {
        const found = byId.get(id);
        if (!found) throw new Error(`Unknown video timeline shot "${id}"`);
        return found;
      };

      const sampleCamera = (timeMs: number): CameraChannels => {
        const s = shotAt(timeMs);
        const keys = s.camera;
        if (!keys || keys.length === 0) return {};
        if (keys.length === 1) return { ...keys[0]!.pose };
        const u = clamp01((timeMs - s.startMs) / Math.max(1, s.durationMs));
        let a = keys[0]!;
        let b = keys[keys.length - 1]!;
        for (let i = 0; i < keys.length - 1; i++) {
          const k0 = keys[i]!;
          const k1 = keys[i + 1]!;
          if (u >= k0.t && u <= k1.t) {
            a = k0;
            b = k1;
            break;
          }
        }
        const span = Math.max(0.0001, b.t - a.t);
        const local = clamp01((u - a.t) / span);
        const eased = VIDEO_EASINGS[b.ease ?? "smoothstep"](local);
        const out: CameraChannels = {};
        for (const key of Object.keys(a.pose)) {
          const va = a.pose[key]!;
          const vb = b.pose[key] ?? va;
          out[key] = lerp(va, vb, eased);
        }
        return out;
      };

      const cameraShakeAt = (timeMs: number): Vec3Tuple => {
        let amp = 0;
        for (let i = 0; i < shakeCues.length; i++) {
          const c = shakeCues[i]!;
          const dt = timeMs - c.startMs;
          if (dt < 0) break;
          if (dt > 680) continue;
          amp += Math.exp(-dt / 160) * c.shake;
        }
        if (amp <= 0.0004) return [0, 0, 0];
        return [
          Math.sin(timeMs * 0.073) * amp,
          Math.cos(timeMs * 0.097) * amp * 0.65,
          Math.sin(timeMs * 0.061 + 1.2) * amp * 0.8,
        ];
      };

      const sampleCamera3D = (
        timeMs: number,
        shakeScale = 1,
      ): { position: Vec3Tuple; target: Vec3Tuple } => {
        const pose = sampleCamera(timeMs);
        const shake = cameraShakeAt(timeMs);
        const sx = shake[0] * shakeScale;
        const sy = shake[1] * shakeScale;
        const sz = shake[2] * shakeScale;
        return {
          position: [(pose["px"] ?? 0) + sx, (pose["py"] ?? 0) + sy, (pose["pz"] ?? 0) + sz],
          target: [
            (pose["tx"] ?? 0) + sx * 0.5,
            (pose["ty"] ?? 0) + sy * 0.35,
            (pose["tz"] ?? 0) + sz * 0.5,
          ],
        };
      };

      const activeVoices = (timeMs: number): readonly CompiledVideoVoice[] => {
        const out: CompiledVideoVoice[] = [];
        for (let i = 0; i < voices.length; i++) {
          const v = voices[i]!;
          if (v.startMs > timeMs) break;
          if (timeMs <= v.endMs) out.push(v);
        }
        return out;
      };

      const activeSuper = (timeMs: number): VideoSuperPose | null => {
        for (let i = 0; i < supers.length; i++) {
          const s = supers[i]!;
          if (s.startMs > timeMs) break;
          if (timeMs < s.endMs) {
            const inP = VIDEO_EASINGS.easeOutCubic(clamp01((timeMs - s.startMs) / Math.max(1, s.fadeInMs)));
            const outP = smoothstep(s.endMs - s.fadeOutMs, s.endMs, timeMs);
            return {
              id: s.id,
              kicker: s.kicker,
              headline: s.headline,
              accent: s.accent,
              align: s.align,
              opacity: inP * (1 - outP),
              slidePx: (1 - inP) * 20,
            };
          }
        }
        return null;
      };

      const activeCues = (timeMs: number, kind?: string): readonly ActiveVideoCue<CuePayload>[] => {
        const out: ActiveVideoCue<CuePayload>[] = [];
        for (let i = 0; i < cues.length; i++) {
          const c = cues[i]!;
          if (c.startMs > timeMs) break;
          if (timeMs > c.endMs) continue;
          if (kind !== undefined && c.kind !== kind) continue;
          out.push({ ...c, progress: clamp01((timeMs - c.startMs) / Math.max(1, c.durationMs)) });
        }
        return out;
      };

      const activeSpans = (timeMs: number, track?: string): readonly ActiveVideoSpan<SpanPayload>[] => {
        const out: ActiveVideoSpan<SpanPayload>[] = [];
        for (let i = 0; i < spans.length; i++) {
          const sp = spans[i]!;
          if (sp.startMs > timeMs) break;
          if (timeMs > sp.endMs) continue;
          if (track !== undefined && sp.track !== track) continue;
          const linear = clamp01((timeMs - sp.startMs) / Math.max(1, sp.durationMs));
          out.push({ ...sp, linear, progress: VIDEO_EASINGS[sp.ease](linear) });
        }
        return out;
      };

      const flashAt = (timeMs: number): { opacity: number; tone: string } => {
        let opacity = 0;
        let tone = "warm";
        for (let i = 0; i < flashCues.length; i++) {
          const c = flashCues[i]!;
          const dt = timeMs - c.startMs;
          if (dt < 0) break;
          const span = Math.min(460, Math.max(200, c.durationMs));
          if (dt >= span) continue;
          const v = Math.pow(1 - dt / span, 2.2) * c.flash;
          if (v > opacity) {
            opacity = v;
            tone = c.flashTone;
          }
        }
        return { opacity, tone };
      };

      const musicDuckAt = (timeSec: number): number => {
        let duck = 1;
        for (let i = 0; i < duckVoices.length; i++) {
          const v = duckVoices[i]!;
          const a = v.startMs / 1000;
          const b = v.endMs / 1000;
          if (timeSec < a - DUCK_ATTACK_SEC) break;
          if (timeSec > b + DUCK_RELEASE_SEC) continue;
          let depth = 1;
          if (timeSec < a) depth = smoothstep(a - DUCK_ATTACK_SEC, a, timeSec);
          else if (timeSec > b) depth = 1 - smoothstep(b, b + DUCK_RELEASE_SEC, timeSec);
          const gain = lerp(1, v.duckMusic, depth);
          if (gain < duck) duck = gain;
        }
        return duck;
      };

      const computeDuckEnvelope = (sampleRate: number): Float32Array => {
        const length = Math.ceil((durationMs / 1000) * sampleRate);
        const env = new Float32Array(length);
        env.fill(1);
        const attackSamples = Math.max(1, Math.floor(DUCK_ATTACK_SEC * sampleRate));
        const releaseSamples = Math.max(1, Math.floor(DUCK_RELEASE_SEC * sampleRate));

        for (let idx = 0; idx < duckVoices.length; idx++) {
          const v = duckVoices[idx]!;
          const a = Math.floor((v.startMs / 1000) * sampleRate);
          const b = Math.floor((v.endMs / 1000) * sampleRate);
          const start = Math.max(0, a - attackSamples);
          const end = Math.min(length, b + releaseSamples);
          for (let i = start; i < end; i++) {
            let depth = 1;
            if (i < a) depth = VIDEO_EASINGS.smoothstep((i - (a - attackSamples)) / attackSamples);
            else if (i > b) depth = 1 - VIDEO_EASINGS.smoothstep((i - b) / releaseSamples);
            const g = 1 + (v.duckMusic - 1) * depth;
            if (g < env[i]!) env[i] = g;
          }
        }
        return env;
      };

      const validate = (options: VideoValidateOptions<ShotId, ShotMeta, CuePayload, SpanPayload> = {}) => {
        if (shots.length === 0) throw new Error("Video timeline must define at least one shot");
        const overlapTol = options.voiceOverlapToleranceMs ?? 80;
        const endOverhang = options.voiceEndOverhangMs ?? 400;

        const seenShots = new Set<string>();
        for (const s of shots) {
          if (seenShots.has(s.id)) throw new Error(`Duplicate video timeline shot id "${s.id}"`);
          seenShots.add(s.id);
          if (s.durationMs <= 0) throw new Error(`Video shot "${s.id}" must have positive duration`);
          options.validateShot?.(s);
        }

        const spoken = voices.filter((v) => !v.isSfx);
        for (let i = 0; i < spoken.length; i++) {
          const v = spoken[i]!;
          if (v.clipEndSec <= v.clipStartSec) {
            throw new Error(`Voice clip "${v.id}" has invalid splice range ${v.clipStartSec}..${v.clipEndSec}`);
          }
          if (v.startMs < 0 || v.endMs > durationMs + endOverhang) {
            throw new Error(
              `Voice clip "${v.id}" (${v.startMs}..${v.endMs}ms) exceeds timeline duration ${durationMs}ms`,
            );
          }
          const next = spoken[i + 1];
          if (next && v.endMs - overlapTol > next.startMs) {
            throw new Error(
              `Voice clips "${v.id}" (ends ${v.endMs}ms) and "${next.id}" (starts ${next.startMs}ms) collide`,
            );
          }
        }

        for (const c of cues) options.validateCue?.(c);
        for (const sp of spans) options.validateSpan?.(sp);
      };

      return {
        fps,
        durationMs,
        totalFrames,
        shots,
        voices,
        supers,
        cues,
        spans,
        shotAt,
        shotById,
        sampleCamera,
        sampleCamera3D,
        activeVoices,
        activeSuper,
        activeCues,
        activeSpans,
        cameraShakeAt,
        flashAt,
        musicDuckAt,
        computeDuckEnvelope,
        validate,
      };
    },
  };

  return builder;
}
