import type { AudioEngine, AudioMixerSettings } from "../browser/audio.ts";

const DEFAULT_AUDIO_PREFS: AudioMixerSettings = {
  muted: false,
  master: 0.78,
  music: 0.52,
  sfx: 0.85,
  voice: 0.95,
  voiceEnabled: true,
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

export type AudioSettingsOptions = {
  defaults?: Partial<AudioMixerSettings>;
  load?: () => Partial<AudioMixerSettings> | null;
  save?: (settings: AudioMixerSettings) => void;
  engine?: AudioEngine;
};

// Reactive 4-bus mixer settings with pluggable storage and optional automatic sync to `AudioEngine`.
export class AudioSettings {
  muted = $state(DEFAULT_AUDIO_PREFS.muted);
  master = $state(DEFAULT_AUDIO_PREFS.master);
  music = $state(DEFAULT_AUDIO_PREFS.music);
  sfx = $state(DEFAULT_AUDIO_PREFS.sfx);
  voice = $state(DEFAULT_AUDIO_PREFS.voice);
  voiceEnabled = $state(DEFAULT_AUDIO_PREFS.voiceEnabled);

  readonly #save: ((settings: AudioMixerSettings) => void) | undefined;
  readonly #engine: AudioEngine | undefined;
  readonly #listeners = new Set<(settings: AudioMixerSettings) => void>();

  constructor(options?: AudioSettingsOptions) {
    this.#save = options?.save;
    this.#engine = options?.engine;
    const base: AudioMixerSettings = { ...DEFAULT_AUDIO_PREFS, ...options?.defaults };
    const stored = options?.load?.() ?? null;
    this.muted = typeof stored?.muted === "boolean" ? stored.muted : base.muted;
    this.master = typeof stored?.master === "number" ? clamp01(stored.master) : base.master;
    this.music = typeof stored?.music === "number" ? clamp01(stored.music) : base.music;
    this.sfx = typeof stored?.sfx === "number" ? clamp01(stored.sfx) : base.sfx;
    this.voice = typeof stored?.voice === "number" ? clamp01(stored.voice) : base.voice;
    this.voiceEnabled =
      typeof stored?.voiceEnabled === "boolean" ? stored.voiceEnabled : base.voiceEnabled;
    this.#engine?.setSettings(this.snapshot());
  }

  snapshot(): AudioMixerSettings {
    return {
      muted: this.muted,
      master: this.master,
      music: this.music,
      sfx: this.sfx,
      voice: this.voice,
      voiceEnabled: this.voiceEnabled,
    };
  }

  subscribe(listener: (settings: AudioMixerSettings) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #commit(): void {
    const snap = this.snapshot();
    this.#save?.(snap);
    this.#engine?.setSettings(snap);
    for (const listener of this.#listeners) listener(snap);
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.#commit();
  }

  setMaster(value: number): void {
    this.master = clamp01(value);
    if (this.master > 0 && this.muted) this.muted = false;
    this.#commit();
  }

  setMusic(value: number): void {
    this.music = clamp01(value);
    this.#commit();
  }

  setSfx(value: number): void {
    this.sfx = clamp01(value);
    this.#commit();
  }

  setVoice(value: number): void {
    this.voice = clamp01(value);
    this.#commit();
  }

  toggleVoice(): void {
    this.voiceEnabled = !this.voiceEnabled;
    this.#commit();
  }
}
