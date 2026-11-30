export declare class HoverTip<T extends string = string> {
  open: T | null;
  section: string | null;
  constructor(name?: string, options?: { closeDelayMs?: number });
  show: (which: T) => void;
  close: () => void;
  region: {
    onpointerenter: () => void;
    onpointerleave: () => void;
    onfocusout: (event: FocusEvent) => void;
    onkeydown: (event: KeyboardEvent) => void;
  };
  sectionOf: (
    key: string,
    label: string,
  ) => {
    role: "button";
    tabindex: number;
    "aria-label": string;
    "aria-expanded": boolean;
    "data-section": string;
    onpointerenter: () => void;
    onfocus: () => void;
    onclick: () => void;
  };
}
