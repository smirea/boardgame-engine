import type { CompiledVideoVoice } from "./video-timeline.ts";

export const VIDEO_AUDIO_SAMPLE_RATE = 48_000;

export type DecodedAudioClip = {
  sampleRate: number;
  mono: Float32Array;
};

export type StereoBuffers = {
  left: Float32Array;
  right: Float32Array;
};

export type VideoAudioStems = {
  music: StereoBuffers;
  sfx?: StereoBuffers;
  voice?: StereoBuffers;
};

export type RenderedVideoAudio = {
  sampleRate: number;
  length: number;
  left: Float32Array;
  right: Float32Array;
  stems: VideoAudioStems;
};

export type VideoStemToggles = {
  music: boolean;
  sfx: boolean;
  voice: boolean;
};

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Deterministic Mulberry32 PRNG returning `[0, 1)` for reproducible procedural foley and ambience. */
export function createAudioRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Stereo audio stem accumulator with L1-cache-resident circular ring-buffer reverb.
 * Feedback gains are strictly bounded (`sum = 0.70 < 1.0`) with a built-in DC blocker so reverb never diverges.
 */
export class StereoBus {
  readonly sr: number;
  readonly length: number;
  readonly dryL: Float32Array;
  readonly dryR: Float32Array;
  readonly revL: Float32Array;
  readonly revR: Float32Array;

  constructor(length: number, sr: number) {
    this.sr = sr;
    this.length = length;
    this.dryL = new Float32Array(length);
    this.dryR = new Float32Array(length);
    this.revL = new Float32Array(length);
    this.revR = new Float32Array(length);
  }

  /** Adds a mono sample at `idx` with equal-power stereo panning (`-1..+1`) and reverb send (`0..1`). */
  add(idx: number, sample: number, pan = 0, revSend = 0.24): void {
    if (idx < 0 || idx >= this.length) return;
    const clamped = pan < -1 ? -1 : pan > 1 ? 1 : pan;
    const angle = (clamped + 1) * 0.25 * Math.PI;
    const gl = Math.cos(angle);
    const gr = Math.sin(angle);
    this.dryL[idx] = this.dryL[idx]! + sample * gl;
    this.dryR[idx] = this.dryR[idx]! + sample * gr;
    if (revSend > 0) {
      this.revL[idx] = this.revL[idx]! + sample * gl * revSend;
      this.revR[idx] = this.revR[idx]! + sample * gr * revSend;
    }
  }

  /** Renders multi-tap damped hall reverb using compact ring buffers (no full-length wet copies). */
  renderReverb(wetGain = 0.32, damping = 0.32): StereoBuffers {
    const outL = new Float32Array(this.length);
    const outR = new Float32Array(this.length);
    const dL0 = Math.max(1, Math.floor(0.031 * this.sr));
    const dL1 = Math.max(1, Math.floor(0.053 * this.sr));
    const dL2 = Math.max(1, Math.floor(0.089 * this.sr));
    const dL3 = Math.max(1, Math.floor(0.143 * this.sr));

    const dR0 = Math.max(1, Math.floor(0.037 * this.sr));
    const dR1 = Math.max(1, Math.floor(0.061 * this.sr));
    const dR2 = Math.max(1, Math.floor(0.097 * this.sr));
    const dR3 = Math.max(1, Math.floor(0.151 * this.sr));

    // Power-of-two ring buffer > max delay so wrap uses fast bitmasking (& mask).
    const maxDelay = Math.max(dL3, dR3) + 1;
    let ringSize = 1;
    while (ringSize < maxDelay) ringSize <<= 1;
    const mask = ringSize - 1;
    const ringL = new Float32Array(ringSize);
    const ringR = new Float32Array(ringSize);

    let lpL = 0;
    let lpR = 0;
    let dcL = 0;
    let dcR = 0;

    for (let i = 0; i < this.length; i++) {
      const wIdx = i & mask;
      const sL =
        this.revL[i]! +
        ringR[(i - dL0) & mask]! * 0.24 +
        ringR[(i - dL1) & mask]! * 0.2 +
        ringR[(i - dL2) & mask]! * 0.15 +
        ringR[(i - dL3) & mask]! * 0.11;
      const sR =
        this.revR[i]! +
        ringL[(i - dR0) & mask]! * 0.24 +
        ringL[(i - dR1) & mask]! * 0.2 +
        ringL[(i - dR2) & mask]! * 0.15 +
        ringL[(i - dR3) & mask]! * 0.11;

      lpL += damping * (sL - lpL);
      lpR += damping * (sR - lpR);
      dcL += 0.002 * (lpL - dcL);
      dcR += 0.002 * (lpR - dcR);
      const wL = lpL - dcL;
      const wR = lpR - dcR;
      ringL[wIdx] = wL;
      ringR[wIdx] = wR;

      outL[i] = this.dryL[i]! + wL * wetGain;
      outR[i] = this.dryR[i]! + wR * wetGain;
    }
    return { left: outL, right: outR };
  }
}

export type MixSplicedVoicesOptions = {
  wetGain?: number;
  radioHpHz?: number;
  radioLpHz?: number;
  radioAir?: number;
};

/**
 * Sample-accurately splices real decoded audio clips onto a stereo voice stem with linear resampling,
 * raised-cosine click-free edge fades, optional shortwave radio bandpass EQ, and room reverb.
 */
export function mixSplicedVoices(
  clips: readonly CompiledVideoVoice[],
  decoded: ReadonlyMap<string, DecodedAudioClip>,
  length: number,
  sampleRate: number,
  options: MixSplicedVoicesOptions = {},
): StereoBuffers {
  if (clips.length === 0) {
    return { left: new Float32Array(length), right: new Float32Array(length) };
  }
  const bus = new StereoBus(length, sampleRate);
  const hpHz = options.radioHpHz ?? 340;
  const lpHz = options.radioLpHz ?? 3200;
  const radioAir = options.radioAir ?? 0.008;
  const hpRc = 1 / (2 * Math.PI * hpHz);
  const hpAlpha = hpRc / (hpRc + 1 / sampleRate);
  const lpAlpha = Math.min(0.85, (2 * Math.PI * lpHz) / sampleRate);

  for (let c = 0; c < clips.length; c++) {
    const clip = clips[c]!;
    const pcm = decoded.get(clip.src);
    if (!pcm || pcm.mono.length === 0) continue;

    const srcSr = pcm.sampleRate;
    const dstStart = Math.floor((clip.startMs / 1000) * sampleRate);
    const clipDurSec = Math.max(0.02, clip.clipEndSec - clip.clipStartSec);
    const dstCount = Math.floor(clipDurSec * sampleRate);
    const fadeInSamples = Math.max(1, Math.floor((clip.fadeInMs / 1000) * sampleRate));
    const fadeOutSamples = Math.max(1, Math.floor((clip.fadeOutMs / 1000) * sampleRate));
    const rng = createAudioRng(dstStart ^ (clip.id.length * 7919));

    let hpY = 0;
    let hpXPrev = 0;
    let lpY = 0;
    const revSend = clip.isSfx ? 0.34 : clip.radio ? 0.14 : 0.24;

    for (let i = 0; i < dstCount; i++) {
      const dstIdx = dstStart + i;
      if (dstIdx < 0 || dstIdx >= length) continue;

      const srcPos = (clip.clipStartSec + i / sampleRate) * srcSr;
      const i0 = Math.floor(srcPos);
      if (i0 < 0 || i0 >= pcm.mono.length - 1) continue;
      const frac = srcPos - i0;
      let sample = pcm.mono[i0]! * (1 - frac) + pcm.mono[i0 + 1]! * frac;

      if (clip.radio) {
        hpY = hpAlpha * (hpY + sample - hpXPrev);
        hpXPrev = sample;
        lpY += lpAlpha * (hpY - lpY);
        const air = (rng() * 2 - 1) * radioAir;
        sample = Math.tanh((lpY * 1.45 + air) * 1.25) * 0.92;
      }

      let env = 1;
      if (i < fadeInSamples) env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeInSamples);
      if (i > dstCount - fadeOutSamples) {
        const rem = Math.max(0, dstCount - i);
        env *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / fadeOutSamples);
      }

      bus.add(dstIdx, sample * env * clip.gain, clip.pan, revSend);
    }
  }

  return bus.renderReverb(options.wetGain ?? 0.26);
}

export type MasterVideoMixOptions = {
  sampleRate: number;
  music: StereoBuffers;
  sfx?: StereoBuffers;
  voice?: StereoBuffers;
  /** Optional precomputed O(N) sidechain ducking envelope (`timeline.computeDuckEnvelope(sampleRate)`). */
  duckEnvelope?: Float32Array;
  musicGain?: number;
  sfxGain?: number;
  voiceGain?: number;
  fadeOutSec?: number;
  targetPeak?: number;
};

/**
 * Sums Music (with optional sidechain ducking), SFX, and Voice stems through warm `tanh` saturation,
 * end fade-out, and peak normalization to `-1 dBFS` (`0.89`), returning master + separated playback stems.
 */
export function masterVideoMix(opts: MasterVideoMixOptions): RenderedVideoAudio {
  const { sampleRate, music } = opts;
  const length = music.left.length;
  const hasSfx = opts.sfx !== undefined && opts.sfx.left.length === length;
  const hasVoice = opts.voice !== undefined && opts.voice.left.length === length;
  const sfxIn = hasSfx ? opts.sfx! : null;
  const voiceIn = hasVoice ? opts.voice! : null;
  const duck = opts.duckEnvelope;

  const musicGain = opts.musicGain ?? 0.78;
  const sfxGain = opts.sfxGain ?? 0.86;
  const voiceGain = opts.voiceGain ?? 1.05;
  const fadeOutSamples = Math.max(0, Math.floor((opts.fadeOutSec ?? 0.45) * sampleRate));
  const targetPeak = opts.targetPeak ?? 0.89;

  const musicL = new Float32Array(length);
  const musicR = new Float32Array(length);
  const sfxOut = sfxIn ? { left: new Float32Array(length), right: new Float32Array(length) } : undefined;
  const voiceOut = voiceIn ? { left: new Float32Array(length), right: new Float32Array(length) } : undefined;
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  let peak = 0;
  for (let i = 0; i < length; i++) {
    const tail =
      fadeOutSamples > 0 && i > length - fadeOutSamples
        ? (length - i) / fadeOutSamples
        : 1;
    const d = duck ? duck[i]! : 1;
    const mL = music.left[i]! * d * musicGain * tail;
    const mR = music.right[i]! * d * musicGain * tail;
    musicL[i] = mL;
    musicR[i] = mR;

    let sL = 0;
    let sR = 0;
    if (sfxIn && sfxOut) {
      sL = sfxIn.left[i]! * sfxGain * tail;
      sR = sfxIn.right[i]! * sfxGain * tail;
      sfxOut.left[i] = sL;
      sfxOut.right[i] = sR;
    }

    let vL = 0;
    let vR = 0;
    if (voiceIn && voiceOut) {
      vL = voiceIn.left[i]! * voiceGain * tail;
      vR = voiceIn.right[i]! * voiceGain * tail;
      voiceOut.left[i] = vL;
      voiceOut.right[i] = vR;
    }

    const outL = Math.tanh((mL + sL + vL) * 0.94);
    const outR = Math.tanh((mR + sR + vR) * 0.94);
    left[i] = outL;
    right[i] = outR;
    const aL = Math.abs(outL);
    const aR = Math.abs(outR);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }

  const norm = peak > 0.01 ? Math.min(1.15, targetPeak / peak) : 1;
  if (norm !== 1) {
    for (let i = 0; i < length; i++) {
      left[i] = left[i]! * norm;
      right[i] = right[i]! * norm;
    }
  }

  const stems: VideoAudioStems = { music: { left: musicL, right: musicR } };
  if (sfxOut) stems.sfx = sfxOut;
  if (voiceOut) stems.voice = voiceOut;

  return {
    sampleRate,
    length,
    left,
    right,
    stems,
  };
}

/** Encodes stereo Float32 arrays into a standard 16-bit PCM Stereo RIFF WAV binary (`Uint8Array`). */
export function encodeWav16(
  audio: Pick<RenderedVideoAudio, "sampleRate" | "length" | "left" | "right">,
): Uint8Array {
  const numChannels = 2;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = audio.sampleRate * blockAlign;
  const dataSize = audio.length * blockAlign;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  let ptr = 44;
  for (let i = 0; i < audio.length; i++) {
    const l = Math.max(-1, Math.min(1, audio.left[i]!));
    const r = Math.max(-1, Math.min(1, audio.right[i]!));
    view.setInt16(ptr, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    ptr += 2;
    view.setInt16(ptr, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    ptr += 2;
  }
  return new Uint8Array(buf);
}
