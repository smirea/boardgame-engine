import type {
  DecodedAudioClip,
  RenderedVideoAudio,
  StereoBuffers,
  VideoStemToggles,
} from "../core/video-audio.ts";
import { VIDEO_AUDIO_SAMPLE_RATE } from "../core/video-audio.ts";

export type TrailerAudioPlayerOptions = {
  /** Static URLs of audio clips (e.g. voice lines) to fetch & decode in parallel before rendering. */
  voiceSrcs?: readonly string[];
  /** Synthesizes and mixes the full stereo trailer soundtrack + stems at `sampleRate`. */
  renderAudio: (
    decoded: ReadonlyMap<string, DecodedAudioClip>,
    sampleRate: number,
  ) => RenderedVideoAudio;
  sampleRate?: number;
};

type StemKey = keyof VideoStemToggles;

/**
 * Synchronized 3-stem (Music / SFX / Voices) Web Audio API playback engine for trailer workbenches.
 * Fetches & decodes optional voice assets in parallel, caches rendered stem buffers, and supports
 * zero-latency stem muting, master mute, speed toggling (`0.5×`/`1×`), and frame-accurate scrubbing.
 */
export class TrailerAudioPlayer {
  readonly #options: TrailerAudioPlayerOptions;
  readonly #sampleRate: number;
  #ctx: AudioContext | null = null;
  #masterGain: GainNode | null = null;
  #stemGains: Partial<Record<StemKey, GainNode>> = {};
  #buffers: Partial<Record<StemKey, AudioBuffer>> = {};
  #sources: AudioBufferSourceNode[] = [];
  #decodedPromise: Promise<Map<string, DecodedAudioClip>> | null = null;
  #muted = false;
  #rate = 1;
  #stems: VideoStemToggles = { music: true, voice: true, sfx: true };
  #playToken = 0;

  constructor(options: TrailerAudioPlayerOptions) {
    this.#options = options;
    this.#sampleRate = options.sampleRate ?? VIDEO_AUDIO_SAMPLE_RATE;
  }

  #ensureContext(): AudioContext {
    if (!this.#ctx) {
      const ctx = new AudioContext({ sampleRate: this.#sampleRate });
      const master = ctx.createGain();
      master.gain.value = this.#muted ? 0 : 1;
      master.connect(ctx.destination);
      this.#ctx = ctx;
      this.#masterGain = master;
      for (const key of ["music", "sfx", "voice"] as const) {
        const g = ctx.createGain();
        g.gain.value = this.#stems[key] ? 1 : 0;
        g.connect(master);
        this.#stemGains[key] = g;
      }
    }
    return this.#ctx;
  }

  #decodeVoices(ctx: AudioContext): Promise<Map<string, DecodedAudioClip>> {
    if (this.#decodedPromise) return this.#decodedPromise;
    const uniqueSrcs = [...new Set(this.#options.voiceSrcs ?? [])];
    if (uniqueSrcs.length === 0) {
      this.#decodedPromise = Promise.resolve(new Map());
      return this.#decodedPromise;
    }
    this.#decodedPromise = (async () => {
      const map = new Map<string, DecodedAudioClip>();
      await Promise.all(
        uniqueSrcs.map(async (src) => {
          const res = await fetch(src);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          const ch0 = decoded.getChannelData(0);
          const mono = new Float32Array(ch0.length);
          if (decoded.numberOfChannels > 1) {
            const ch1 = decoded.getChannelData(1);
            for (let i = 0; i < ch0.length; i++) mono[i] = 0.5 * (ch0[i]! + ch1[i]!);
          } else {
            mono.set(ch0);
          }
          map.set(src, { sampleRate: decoded.sampleRate, mono });
        }),
      );
      return map;
    })();
    return this.#decodedPromise;
  }

  #makeBuffer(ctx: AudioContext, stereo: StereoBuffers, sampleRate: number): AudioBuffer {
    const buf = ctx.createBuffer(2, stereo.left.length, sampleRate);
    buf.getChannelData(0).set(stereo.left);
    buf.getChannelData(1).set(stereo.right);
    return buf;
  }

  async #ensureBuffers(): Promise<AudioContext> {
    const ctx = this.#ensureContext();
    if (!this.#buffers.music) {
      const clips = await this.#decodeVoices(ctx);
      if (!this.#buffers.music) {
        const rendered = this.#options.renderAudio(clips, this.#sampleRate);
        this.#buffers.music = this.#makeBuffer(ctx, rendered.stems.music, rendered.sampleRate);
        if (rendered.stems.sfx) {
          this.#buffers.sfx = this.#makeBuffer(ctx, rendered.stems.sfx, rendered.sampleRate);
        }
        if (rendered.stems.voice) {
          this.#buffers.voice = this.#makeBuffer(ctx, rendered.stems.voice, rendered.sampleRate);
        }
      }
    }
    return ctx;
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    if (this.#masterGain && this.#ctx) {
      this.#masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.#ctx.currentTime, 0.015);
    }
  }

  setStems(stems: VideoStemToggles): void {
    this.#stems = { ...stems };
    if (!this.#ctx) return;
    const now = this.#ctx.currentTime;
    for (const key of ["music", "sfx", "voice"] as const) {
      this.#stemGains[key]?.gain.setTargetAtTime(this.#stems[key] ? 1 : 0, now, 0.015);
    }
  }

  setRate(rate: number): void {
    this.#rate = rate;
    for (const src of this.#sources) {
      src.playbackRate.value = rate;
    }
  }

  async playFrom(timeMs: number): Promise<void> {
    const token = ++this.#playToken;
    this.#stopSources();
    const ctx = await this.#ensureBuffers();
    if (token !== this.#playToken) return;
    if (ctx.state === "suspended") await ctx.resume();
    if (token !== this.#playToken) return;

    const musicBuf = this.#buffers.music;
    if (!musicBuf) return;

    const offsetSec = Math.max(0, Math.min(musicBuf.duration - 0.05, timeMs / 1000));
    const startAt = ctx.currentTime + 0.015;

    for (const key of ["music", "sfx", "voice"] as const) {
      const buf = this.#buffers[key];
      const gain = this.#stemGains[key];
      if (!buf || !gain) continue;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = this.#rate;
      src.connect(gain);
      src.start(startAt, offsetSec);
      this.#sources.push(src);
    }
  }

  #stopSources(): void {
    for (const src of this.#sources) {
      try {
        src.stop();
      } catch {
        // already ended
      }
      src.disconnect();
    }
    this.#sources = [];
  }

  stop(): void {
    this.#playToken++;
    this.#stopSources();
  }

  dispose(): void {
    this.stop();
    if (this.#ctx) {
      void this.#ctx.close();
      this.#ctx = null;
      this.#masterGain = null;
      this.#stemGains = {};
      this.#buffers = {};
      this.#decodedPromise = null;
    }
  }
}

export type TrailerCaptureApi = {
  readonly durationMs: number;
  readonly fps: number;
  readonly totalFrames: number;
  isReady: () => boolean;
  getShot?: (ms: number) => string;
  seek: (ms: number) => Promise<void> | void;
};

type TrailerWindow = Window & {
  __trailer?: TrailerCaptureApi;
};

/** Mounts a deterministic frame-capture API onto `window.__trailer` and returns a safe disposer. */
export function registerTrailerCapture(api: TrailerCaptureApi): () => void {
  if (typeof window === "undefined") return () => {};
  const win = window as TrailerWindow;
  win.__trailer = api;
  return () => {
    if (win.__trailer === api) {
      delete win.__trailer;
    }
  };
}

/** Resolves after `frames` browser animation frames (default 1) for deterministic WebGL/DOM capture steps. */
export function waitAnimationFrame(frames = 1): Promise<void> {
  if (typeof requestAnimationFrame === "undefined" || frames <= 0) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let remaining = frames;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
