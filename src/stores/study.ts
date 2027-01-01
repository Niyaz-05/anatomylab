import { create } from 'zustand';

/**
 * The study modes: Isolate, the viewers of the parts, surfaces and landmarks
 * of a bone, and Slices. Each takes the whole window and is left as a whole.
 *
 * Nothing here is part of the history. Undo belongs to the main view, and a
 * mode gives the main view back exactly as it was: the same camera, the same
 * selection, the same structures in view (ADD-77, ADD-84).
 */

/** The lists of a bone whose entries are places on that bone. */
export type RegionFamily = 'parts' | 'surfaces' | 'landmarks' | 'sutures' | 'craniometrics';

/** The two ways to look at the arteries of a muscle (INT-172). */
export type SupplyPath = 'isolate' | 'highlight';

export type StudyMode =
  | { readonly kind: 'isolate'; readonly nodeId: string }
  | {
      readonly kind: 'regions';
      readonly nodeId: string;
      readonly family: RegionFamily;
      /** The entry of the list that is shown. */
      readonly regionId: string;
    }
  | {
      readonly kind: 'attachments';
      readonly nodeId: string;
      /** The origin or insertion that is shown. */
      readonly placeId: string;
      /** Only the bones with the place on them, without the muscle that covers it. */
      readonly bare: boolean;
    }
  /** A muscle at work: one of its movements. */
  | { readonly kind: 'motion'; readonly nodeId: string; readonly motionId: string }
  /** What feeds a muscle with blood. */
  | {
      readonly kind: 'arteries';
      readonly nodeId: string;
      readonly path: SupplyPath;
      /** The muscle is translucent, so that the arteries under it can be seen. */
      readonly bare: boolean;
    }
  | { readonly kind: 'slices'; readonly nodeId: string; readonly slice: number };

/** A direction the view of a mode is sent to; `request` tells one sending from the next. */
export interface StudyTurn {
  readonly theta: number;
  readonly phi: number;
  readonly request: number;
}

/** The place, or the slice, a mode showed when it was left. */
export type RecentEntry =
  | { readonly nodeId: string; readonly regionId: string }
  | { readonly nodeId: string; readonly placeId: string }
  | { readonly nodeId: string; readonly motionId: string }
  | { readonly nodeId: string; readonly path: SupplyPath }
  | { readonly nodeId: string; readonly slice: number };

const recentOf = (mode: StudyMode | null): RecentEntry | null => {
  if (mode?.kind === 'regions') return { nodeId: mode.nodeId, regionId: mode.regionId };
  if (mode?.kind === 'attachments') return { nodeId: mode.nodeId, placeId: mode.placeId };
  if (mode?.kind === 'motion') return { nodeId: mode.nodeId, motionId: mode.motionId };
  if (mode?.kind === 'arteries') return { nodeId: mode.nodeId, path: mode.path };
  if (mode?.kind === 'slices') return { nodeId: mode.nodeId, slice: mode.slice };
  return null;
};

interface StudyState {
  readonly mode: StudyMode | null;
  /** Only the picture: the column beside it is put away (INT-076). */
  readonly enlarged: boolean;
  /**
   * The preset the view was last sent to. None when the mode opens (ADD-75),
   * and none again once the user has moved the view: that the mark goes then
   * is our design, the reference was not seen at that moment.
   */
  readonly presetId: string | null;
  readonly turn: StudyTurn | null;
  /** How much of the 3D view lies under the column of the mode, in CSS pixels from its left edge. */
  readonly covered: number;
  /**
   * What a list of a structure was last left with: the row of that place or
   * slice keeps a frame (ADD-81).
   */
  readonly recent: RecentEntry | null;
  open: (mode: StudyMode) => void;
  close: () => void;
  setEnlarged: (enlarged: boolean) => void;
  choosePreset: (id: string, direction: { readonly theta: number; readonly phi: number }) => void;
  /** The user has moved the view: no preset describes it any more. */
  clearPreset: () => void;
  setCovered: (width: number) => void;
  /** Shows another entry of the same list of the same bone. */
  chooseRegion: (regionId: string) => void;
  /** Shows another origin or insertion of the same muscle. */
  choosePlace: (placeId: string) => void;
  setBare: (bare: boolean) => void;
  /** Shows another movement of the same muscle. */
  chooseMotion: (motionId: string) => void;
  /** Shows the arteries of the same muscle the other way. */
  choosePath: (path: SupplyPath) => void;
  chooseSlice: (slice: number) => void;
}

export const useStudyStore = create<StudyState>()((set) => ({
  mode: null,
  enlarged: false,
  presetId: null,
  turn: null,
  covered: 0,
  recent: null,
  open(mode) {
    set({ mode, enlarged: false, presetId: null, turn: null });
  },
  close() {
    set((state) => ({
      mode: null,
      enlarged: false,
      presetId: null,
      turn: null,
      covered: 0,
      recent: recentOf(state.mode),
    }));
  },
  setEnlarged(enlarged) {
    set({ enlarged });
  },
  choosePreset(id, direction) {
    set((state) => ({
      presetId: id,
      turn: { theta: direction.theta, phi: direction.phi, request: (state.turn?.request ?? 0) + 1 },
    }));
  },
  clearPreset() {
    set((state) => (state.presetId === null ? state : { presetId: null }));
  },
  setCovered(covered) {
    set((state) => (state.covered === covered ? state : { covered }));
  },
  chooseRegion(regionId) {
    set((state) =>
      state.mode?.kind === 'regions' ? { mode: { ...state.mode, regionId } } : state,
    );
  },
  choosePlace(placeId) {
    set((state) =>
      state.mode?.kind === 'attachments' ? { mode: { ...state.mode, placeId } } : state,
    );
  },
  setBare(bare) {
    set((state) =>
      state.mode?.kind === 'attachments' || state.mode?.kind === 'arteries'
        ? { mode: { ...state.mode, bare } }
        : state,
    );
  },
  chooseMotion(motionId) {
    set((state) => (state.mode?.kind === 'motion' ? { mode: { ...state.mode, motionId } } : state));
  },
  choosePath(path) {
    set((state) => (state.mode?.kind === 'arteries' ? { mode: { ...state.mode, path } } : state));
  },
  chooseSlice(slice) {
    set((state) => (state.mode?.kind === 'slices' ? { mode: { ...state.mode, slice } } : state));
  },
}));

/** Puts the store back to its initial state. For tests. */
export function resetStudyState(): void {
  useStudyStore.setState({
    mode: null,
    enlarged: false,
    presetId: null,
    turn: null,
    covered: 0,
    recent: null,
  });
}
