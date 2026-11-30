import type { Component } from "svelte";

export type CrashScreenProps = {
  error: unknown;
  title?: string;
  message?: string;
  exportSave?: () => string;
  saveFilename?: string;
  onreload?: () => void;
};

declare const CrashScreen: Component<CrashScreenProps>;
export default CrashScreen;
