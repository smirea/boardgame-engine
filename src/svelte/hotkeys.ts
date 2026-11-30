export type HotkeyRow = {
  readonly keys: readonly string[];
  readonly join?: "+" | "/";
  readonly label: string;
};

export type HotkeySection = {
  readonly heading: string;
  readonly rows: readonly HotkeyRow[];
};

export const DEFAULT_TABLETOP_HOTKEYS: readonly HotkeySection[] = [
  {
    heading: "Map & table",
    rows: [
      { keys: ["W A S D", "Arrows"], label: "Pan the map" },
      { keys: ["R"], label: "Fit the whole map in view" },
      { keys: ["Hold F", "Drag"], join: "+", label: "Draw on the map (shared live)" },
      { keys: ["E"], label: "Toggle eraser when drawings are on the map" },
      { keys: ["Tab"], label: "Ping the map or element at your pointer" },
    ],
  },
  {
    heading: "Turn & actions",
    rows: [
      { keys: ["Space"], label: "Advance turn" },
      { keys: ["Z"], label: "Undo last action" },
      { keys: ["Esc", "Right-click"], label: "Cancel action, exit eraser, or close panel" },
    ],
  },
  {
    heading: "Reference",
    rows: [{ keys: ["?"], label: "Show or hide keyboard shortcuts" }],
  },
];
