export type NoiseColor = "white" | "pink" | "brown";

export type AudioMixerSettings = {
  muted: boolean;
  master: number;
  music: number;
  sfx: number;
  voice: number;
  voiceEnabled: boolean;
};

export type AudioGraph = {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  musicDuck: GainNode;
  cues: GainNode;
  sfx: GainNode;
  voice: GainNode;
  roomReverb: ConvolverNode;
  hallReverb: ConvolverNode;
  noise: Record<NoiseColor, AudioBuffer>;
};

export type NoiseBurstOptions = {
  color?: NoiseColor;
  start?: number;
  duration: number;
  gain: number;
  attack?: number;
  filterType?: BiquadFilterType;
  freq?: number;
  freqEnd?: number;
  q?: number;
  dest?: AudioNode;
  reverbSend?: number;
};

export type AudioEngine = {
  bindUnlock: () => void;
  onUnlocked: (cb: () => void) => () => void;
  isUnlocked: () => boolean;
  active: () => AudioGraph | null;
  getSettings: () => Readonly<AudioMixerSettings>;
  setSettings: (patch: Partial<AudioMixerSettings>) => void;
  setMusicDuck: (ducked: boolean, ratio?: number) => void;
  playNoiseBurst: (opts: NoiseBurstOptions) => void;
  dispose: () => void;
};

const DEFAULT_SETTINGS: AudioMixerSettings = {
  muted: false,
  master: 0.85,
  music: 0.65,
  sfx: 0.85,
  voice: 0.9,
  voiceEnabled: true,
};

function makeNoiseBuffer(ctx: AudioContext, color: NoiseColor, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  // Overrun + crossfade avoids seam thumps when looping wandering brown noise.
  const fold = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const take = new Float32Array(length + fold);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let last = 0;
    for (let i = 0; i < take.length; i++) {
      const w = Math.random() * 2 - 1;
      if (color === "white") {
        take[i] = w;
      } else if (color === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        take[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        take[i] = last * 3.4;
      }
    }
    const data = buffer.getChannelData(ch);
    data.set(take.subarray(0, length));
    for (let i = 0; i < fold; i++) {
      const t = i / fold;
      data[i] = take[i]! * Math.sqrt(t) + take[length + i]! * Math.sqrt(1 - t);
    }
  }
  return buffer;
}

function makeImpulseResponse(
  ctx: AudioContext,
  seconds: number,
  decay: number,
  dark: number,
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (ctx.sampleRate * 0.015)));
      const raw = (Math.random() * 2 - 1) * env;
      lp = lp * dark + raw * (1 - dark);
      data[i] = lp;
    }
  }
  return buffer;
}

export function playNoiseBurstOn(g: AudioGraph, opts: NoiseBurstOptions): void {
  const t = opts.start ?? g.ctx.currentTime;
  const src = g.ctx.createBufferSource();
  src.buffer = g.noise[opts.color ?? "pink"];
  src.loop = true;
  const offset = Math.random() * 1.8;

  const env = g.ctx.createGain();
  env.gain.value = 0;
  const attack = opts.attack ?? 0.006;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(opts.gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, opts.duration));

  let tail: AudioNode = src;
  if (opts.filterType) {
    const filter = g.ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(opts.freq ?? 1200, t);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + opts.duration);
    }
    filter.Q.value = opts.q ?? 1;
    tail.connect(filter);
    tail = filter;
  }
  tail.connect(env);
  const dest = opts.dest ?? g.sfx;
  env.connect(dest);
  if (opts.reverbSend && opts.reverbSend > 0) {
    const send = g.ctx.createGain();
    send.gain.value = opts.reverbSend;
    env.connect(send);
    send.connect(g.roomReverb);
  }
  src.start(t, offset, opts.duration + 0.04);
}

type IdleWindow = {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
};

// Idle-warmed Web Audio graph with compressor, mixer buses, procedural noise buffers, reverbs, and gesture unlock.
export function createAudioEngine(initial?: Partial<AudioMixerSettings>): AudioEngine {
  let settings: AudioMixerSettings = { ...DEFAULT_SETTINGS, ...initial };
  let graph: AudioGraph | null = null;
  let building: { graph: AudioGraph; todo: (() => void)[] } | null = null;
  let unlocked = false;
  let unlockBound = false;
  let duckLevel = 1;
  let disposed = false;
  const unlockCallbacks = new Set<() => void>();
  let unbindUnlock: (() => void) | null = null;

  const applyGains = () => {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    const masterTarget = settings.muted ? 0 : settings.master;
    graph.master.gain.setTargetAtTime(masterTarget, now, 0.04);
    graph.music.gain.setTargetAtTime(settings.music, now, 0.08);
    graph.musicDuck.gain.setTargetAtTime(duckLevel, now, 0.22);
    graph.cues.gain.setTargetAtTime(settings.music, now, 0.08);
    graph.sfx.gain.setTargetAtTime(settings.sfx, now, 0.03);
    graph.voice.gain.setTargetAtTime(settings.voiceEnabled ? settings.voice : 0, now, 0.04);

    if (settings.muted || (typeof document !== "undefined" && document.hidden)) {
      if (graph.ctx.state === "running") void graph.ctx.suspend().catch(() => {});
    } else if (unlocked && graph.ctx.state === "suspended") {
      void graph.ctx.resume().catch(() => {});
    }
  };

  const startGraph = (): typeof building => {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    const ctx = new Ctor();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.22;

    const master = ctx.createGain();
    const music = ctx.createGain();
    const musicDuck = ctx.createGain();
    const cues = ctx.createGain();
    const sfx = ctx.createGain();
    const voice = ctx.createGain();
    const roomReverb = ctx.createConvolver();
    const hallReverb = ctx.createConvolver();

    const roomWet = ctx.createGain();
    roomWet.gain.value = 0.34;
    const hallWet = ctx.createGain();
    hallWet.gain.value = 0.38;

    music.connect(musicDuck);
    musicDuck.connect(master);
    cues.connect(master);
    sfx.connect(master);
    voice.connect(master);
    roomReverb.connect(roomWet);
    roomWet.connect(master);
    hallReverb.connect(hallWet);
    hallWet.connect(music);

    master.connect(compressor);
    compressor.connect(ctx.destination);

    const noise = {} as AudioGraph["noise"];
    return {
      graph: { ctx, master, music, musicDuck, cues, sfx, voice, roomReverb, hallReverb, noise },
      todo: [
        () => {
          noise.white = makeNoiseBuffer(ctx, "white", 3);
        },
        () => {
          noise.pink = makeNoiseBuffer(ctx, "pink", 10);
        },
        () => {
          noise.brown = makeNoiseBuffer(ctx, "brown", 10);
        },
        () => {
          roomReverb.buffer = makeImpulseResponse(ctx, 1.85, 2.7, 0.72);
        },
        () => {
          hallReverb.buffer = makeImpulseResponse(ctx, 3.6, 2.2, 0.82);
        },
      ],
    };
  };

  const ensureGraph = (): AudioGraph | null => {
    if (disposed) return null;
    if (graph) return graph;
    building ??= startGraph();
    if (!building) return null;
    for (const piece of building.todo.splice(0)) piece();
    graph = building.graph;
    building = null;
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", applyGains);
    }
    applyGains();
    return graph;
  };

  // Builds noise buffers and reverb IRs piece by piece while idle so the first click never drops frames.
  const warmGraph = () => {
    const idleWin = globalThis as unknown as IdleWindow;
    const soon = (run: () => void) =>
      typeof idleWin.requestIdleCallback === "function"
        ? idleWin.requestIdleCallback(run, { timeout: 4000 })
        : setTimeout(run, 200);
    const next = () => {
      if (disposed || graph) return;
      building ??= startGraph();
      if (!building) return;
      const piece = building.todo.shift();
      if (!piece) {
        ensureGraph();
        return;
      }
      piece();
      soon(next);
    };
    soon(next);
  };

  const active = (): AudioGraph | null => {
    if (disposed || !unlocked || settings.muted) return null;
    if (typeof document !== "undefined" && document.hidden) return null;
    const g = ensureGraph();
    if (!g) return null;
    if (g.ctx.state === "suspended") void g.ctx.resume().catch(() => {});
    return g;
  };

  return {
    bindUnlock: () => {
      if (typeof window === "undefined" || unlockBound || disposed) return;
      unlockBound = true;
      const wake = () => {
        unlocked = true;
        const g = ensureGraph();
        if (g && !settings.muted && !document.hidden && g.ctx.state === "suspended") {
          void g.ctx.resume().catch(() => {});
        }
        for (const cb of unlockCallbacks) cb();
      };
      window.addEventListener("pointerdown", wake, { capture: true, passive: true });
      window.addEventListener("keydown", wake, { capture: true, passive: true });
      unbindUnlock = () => {
        window.removeEventListener("pointerdown", wake, { capture: true });
        window.removeEventListener("keydown", wake, { capture: true });
      };
      warmGraph();
    },
    onUnlocked: (cb) => {
      unlockCallbacks.add(cb);
      if (unlocked) cb();
      return () => {
        unlockCallbacks.delete(cb);
      };
    },
    isUnlocked: () => unlocked,
    active,
    getSettings: () => settings,
    setSettings: (patch) => {
      settings = { ...settings, ...patch };
      applyGains();
    },
    setMusicDuck: (ducked, ratio = 0.34) => {
      duckLevel = ducked ? ratio : 1;
      if (!graph) return;
      graph.musicDuck.gain.setTargetAtTime(duckLevel, graph.ctx.currentTime, 0.2);
    },
    playNoiseBurst: (opts) => {
      const g = active();
      if (g) playNoiseBurstOn(g, opts);
    },
    dispose: () => {
      disposed = true;
      unbindUnlock?.();
      unbindUnlock = null;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", applyGains);
      }
      unlockCallbacks.clear();
      const ctx = graph?.ctx ?? building?.graph.ctx;
      graph = null;
      building = null;
      if (ctx) void ctx.close().catch(() => {});
    },
  };
}
