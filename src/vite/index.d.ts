export type BoardgameFeedbackPreprocessorOptions = {
  /** Folder file paths are written relative to. Defaults to `process.cwd()`. */
  root?: string;
};

export type SvelteMarkupPreprocessor = {
  name: string;
  markup(input: { content: string; filename?: string }): { code: string } | undefined;
};

export declare function componentName(file: string): string;

export declare function transformPingFeedback(content: string, file: string): string | undefined;

export declare function boardgameFeedback(
  options?: BoardgameFeedbackPreprocessorOptions,
): SvelteMarkupPreprocessor;
