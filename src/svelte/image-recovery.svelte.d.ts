import type { Attachment } from "svelte/attachments";

export type WatchImageOptions = {
  label?: string;
  timeoutMs?: number;
  onload?: () => void;
  onerror?: () => void;
};

export declare class ImageRecovery {
  readonly version: number;
  readonly failed: boolean;
  readonly count: number;
  readonly items: readonly { key: string; label: string }[];
  fail(key: string, label?: string): void;
  clear(key: string): void;
  reset(): void;
  retry(): void;
  watch(key: string, options?: WatchImageOptions): Attachment<HTMLImageElement>;
}
