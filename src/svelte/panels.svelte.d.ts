export type CoveredRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  firm: boolean;
};

export type PanelSides = {
  left: number;
  right: number;
};

export type PanelMeasureSource = {
  readonly stage: HTMLElement | null | undefined;
  readonly leftColumn?: HTMLElement | null | undefined;
  readonly rightColumn?: HTMLElement | null | undefined;
  readonly extraPanels?: readonly (HTMLElement | null | undefined)[];
  readonly dock?: HTMLElement | null | undefined;
  /** Read inside the effect so layout changes trigger re-measurement. */
  readonly layout?: unknown;
  /** Optional predicate flagging panels that the camera must always keep fully clear of. */
  readonly isFirm?: (element: Element) => boolean;
};

export declare function measurePanels(source: PanelMeasureSource): {
  readonly covered: readonly CoveredRect[];
  readonly sides: Readonly<PanelSides>;
};
