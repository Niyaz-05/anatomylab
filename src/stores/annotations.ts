import { create } from 'zustand';
import type { CameraPose, Vec3 } from './camera';

/**
 * What the user writes and draws on the view with the tools (F-34, F-37,
 * F-38). It stays when the tool is left, until it is cleared or taken back.
 * Cuts are not here: a cut hides a part of a structure, so it belongs to what
 * is shown (stores/visibility.ts).
 */

/** The side of the clicked point on which the card of a label stands (ADD-90). */
export type LabelSide = 'left' | 'right';

export interface Label {
  readonly id: string;
  readonly nodeId: string;
  /** The place of the model that was clicked. */
  readonly point: Vec3;
  readonly side: LabelSide;
  /** The view the label was made in; it belongs to that view (ADD-91). */
  readonly pose: CameraPose;
}

export interface Ink {
  readonly colour: string;
  /** Width of the line on the screen, in CSS pixels. */
  readonly width: number;
  readonly opacity: number;
}

/**
 * A stroke that stays on the screen. Its places are counted from the middle of
 * the window, in heights of the view, so that it keeps its place on the body
 * when the window is resized.
 */
export interface ScreenStroke extends Ink {
  readonly id: string;
  readonly points: readonly (readonly [number, number])[];
}

/** A stroke that lies on the model. */
export interface ModelStroke extends Ink {
  readonly id: string;
  /** Half its thickness, in metres. */
  readonly radius: number;
  /** The places it runs over. It has a gap where the pen left the model. */
  readonly lines: readonly (readonly Vec3[])[];
}

/** Where a text box or a pad stands: from the middle of the view across, from its top down. */
export interface BoxPlace {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type TextKind = 'heading' | 'subheading' | 'plain' | 'numbered' | 'dotted';

export interface TextRun {
  readonly text: string;
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly underline?: boolean;
  readonly colour?: string;
}

/** One line, or one entry of a list. */
export interface TextBlock {
  readonly kind: TextKind;
  readonly runs: readonly TextRun[];
}

export interface TextBox {
  readonly id: string;
  readonly place: BoxPlace;
  readonly blocks: readonly TextBlock[];
}

export interface SketchStroke extends Ink {
  /** Takes away what was drawn under it instead of drawing. */
  readonly erases?: boolean;
  /** In CSS pixels from the top left corner of the pad. */
  readonly points: readonly (readonly [number, number])[];
}

export interface Sketch {
  readonly id: string;
  readonly place: BoxPlace;
  readonly strokes: readonly SketchStroke[];
}

/** A 3D file of the user's own, shown beside the body. Its shape is kept by the viewport feature. */
export interface ImportedModel {
  readonly id: string;
  readonly name: string;
  /** Its size: 1 is the size it came in with. */
  readonly scale: number;
  /** How far it is turned round its upright axis, in radians. */
  readonly turn: number;
}

export interface Annotations {
  readonly labels: readonly Label[];
  readonly screenStrokes: readonly ScreenStroke[];
  readonly modelStrokes: readonly ModelStroke[];
  readonly textBoxes: readonly TextBox[];
  readonly sketches: readonly Sketch[];
  readonly imports: readonly ImportedModel[];
}

export const NO_ANNOTATIONS: Annotations = {
  labels: [],
  screenStrokes: [],
  modelStrokes: [],
  textBoxes: [],
  sketches: [],
  imports: [],
};

let made = 0;
/** A name for something new, numbered in the order in which things are made. */
export function newId(kind: string): string {
  made += 1;
  return `${kind}-${made}`;
}
/** The number in such a name: what was made later has the higher one. */
export const madeAs = (id: string): number => Number(/-(\d+)$/.exec(id)?.[1] ?? 0);

interface AnnotationsState extends Annotations {
  /** The label that is bright and has a cross: the last one made or chosen (ADD-86, ADD-91). */
  readonly activeLabelId: string | null;
  /** Low-level setter. UI code uses the undoable actions in `actions.ts`. */
  change: (change: Partial<Annotations>) => void;
  setActiveLabel: (labelId: string | null) => void;
}

export const useAnnotationsStore = create<AnnotationsState>()((set) => ({
  ...NO_ANNOTATIONS,
  activeLabelId: null,
  change(change) {
    // A saved screen brings names of an earlier session; the next new one must differ from them.
    for (const list of Object.values(change)) {
      for (const { id } of list as readonly { readonly id: string }[]) {
        made = Math.max(made, madeAs(id));
      }
    }
    set(change);
  },
  setActiveLabel(activeLabelId) {
    set({ activeLabelId });
  },
}));
