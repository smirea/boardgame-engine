export type RestoreFocusOptions = {
  returnButton?: () => HTMLElement | undefined;
  prefer?: () => boolean | undefined;
  fallback?: () => void;
};

export type ModalFocusOptions = RestoreFocusOptions & {
  focusSelector?: string;
};

export type ModalFocusHandle = {
  element: HTMLElement | null;
  trigger: Element | null;
  takeTrigger(): Element | null;
};

export function restoreTrigger(
  origin: Element | null | undefined,
  options?: RestoreFocusOptions,
): void;

export function rememberVote(
  root: () => HTMLElement | undefined,
  ballot: () => unknown,
  preventScroll?: boolean,
): void;

export function rememberTrigger(
  open: () => boolean,
  options?: RestoreFocusOptions,
): { current: Element | null };

export function modalFocus(
  open: () => unknown,
  aiming?: () => boolean,
  options?: ModalFocusOptions,
): ModalFocusHandle;
