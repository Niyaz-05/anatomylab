import { create } from 'zustand';
import type { LabelSide, ModelStroke, ScreenStroke } from './annotations';

/** The tools that are built (F-34, F-35, F-37, F-38). */
export type ToolId = 'pen' | 'labels' | 'textbox' | 'sketch' | 'cut' | 'import';

/** One line, two lines side by side, or a closed loop (ADD-87). */
export type CutWay = 'line' | 'lines' | 'loop';
/** One structure, or everything the line crosses (ADD-87, ADD-92). */
export type CutReach = 'one' | 'all';
/** On the screen, or on the surface of the model (ADD-88, ADD-94). */
export type PenWay = 'screen' | 'model';

export interface InkChoice {
  readonly colour: string;
  readonly width: number;
  readonly opacity: number;
}

export type DraftStroke =
  | { readonly way: 'screen'; readonly stroke: ScreenStroke }
  | { readonly way: 'model'; readonly stroke: ModelStroke };

/**
 * The tool in use and how it is set. None of this is a step for Undo: only
 * what a tool leaves on the view is. The settings are kept while the app is
 * open, so a tool comes back as it was left.
 */
interface ToolsState {
  readonly active: ToolId | null;
  readonly labelSide: LabelSide;
  readonly cutWay: CutWay;
  readonly cutReach: CutReach;
  readonly penWay: PenWay;
  readonly penInk: InkChoice;
  readonly sketchInk: InkChoice;
  readonly sketchErases: boolean;
  /** The text box that is being written in, or the pad that is drawn on. */
  readonly editingId: string | null;
  /**
   * The structures a line that was not cut along yet has crossed: they have
   * the colour of the selection until it is (ADD-87). Null while the Cut tool
   * is not in use, and the selection has that colour as always.
   */
  readonly cutting: readonly string[] | null;
  /** The stroke that is being drawn. It becomes one of the others when the pen is lifted. */
  readonly draft: DraftStroke | null;
  open: (tool: ToolId) => void;
  close: () => void;
  set: (settings: ToolSettings) => void;
}

export type ToolSettings = Partial<
  Pick<
    ToolsState,
    | 'labelSide'
    | 'cutWay'
    | 'cutReach'
    | 'penWay'
    | 'penInk'
    | 'sketchInk'
    | 'sketchErases'
    | 'editingId'
    | 'cutting'
    | 'draft'
  >
>;

/** The colours of the pens and of a text. Our own (hard rule 4), each clear on the dark view and on bone. */
export const INK_COLOURS = [
  { name: 'Violet', value: '#b06bff' },
  { name: 'Orange', value: '#ff8a3c' },
  { name: 'Yellow', value: '#ffd84a' },
  { name: 'Green', value: '#4fd17f' },
  { name: 'Blue', value: '#4aa8ff' },
  { name: 'White', value: '#ffffff' },
] as const;

/** The widths of a pen, in CSS pixels. The second one is about the width that was seen (ADD-88). */
export const INK_WIDTHS = [4, 8, 14, 22] as const;

const FIRST_INK: InkChoice = { colour: INK_COLOURS[0].value, width: INK_WIDTHS[1], opacity: 1 };

const START = {
  active: null,
  labelSide: 'left',
  // As the reference opens the tool: the single sheet and the single line (ADD-87).
  cutWay: 'line',
  cutReach: 'one',
  penWay: 'screen',
  penInk: FIRST_INK,
  sketchInk: { ...FIRST_INK, colour: INK_COLOURS[5].value, width: INK_WIDTHS[0] },
  sketchErases: false,
  editingId: null,
  cutting: null,
  draft: null,
} as const;

/** What does not outlive the tool it belongs to. */
const AT_REST = { editingId: null, sketchErases: false, cutting: null, draft: null } as const;

export const useToolsStore = create<ToolsState>()((set) => ({
  ...START,
  open(active) {
    set({ ...AT_REST, active });
  },
  close() {
    set({ ...AT_REST, active: null });
  },
  set(settings) {
    set(settings);
  },
}));

/** Puts the store back to its initial state. For tests. */
export function resetToolsState(): void {
  useToolsStore.setState(START);
}
