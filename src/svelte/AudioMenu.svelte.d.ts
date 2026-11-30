import type { Component } from "svelte";
import type { AudioSettings } from "./audio-settings.svelte.ts";

export type AudioMenuProps = {
  settings: AudioSettings;
  title?: string;
  showVoice?: boolean;
  musicLabel?: string;
  sfxLabel?: string;
  voiceLabel?: string;
  onclick?: () => void;
};

declare const AudioMenu: Component<AudioMenuProps>;
export default AudioMenu;
