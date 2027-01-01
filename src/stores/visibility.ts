import { create } from 'zustand';
import type { CameraPose } from './camera';

/** A structure is visible unless it carries one of these overrides (DR-24). */
export type VisibilityOverride = 'faded' | 'hidden';
export type EffectiveVisibility = 'visible' | VisibilityOverride;

export interface SystemVisibility {
  /** Is the system shown at all? */
  readonly enabled: boolean;
  /** Deepest layer shown (per-system layer depth, INT-108). */
  readonly depth: number;
}

export type OverrideMap = Readonly<Record<string, VisibilityOverride>>;
/**
 * By switch: the system of a structure, or its button where the system has more
 * than one. Arteries and veins share a root in the tree and have a button each
 * (ADD-06), so they are switched by `bar.arterial` and `bar.venous`.
 */
export type SystemMap = Readonly<Record<string, SystemVisibility>>;

/** What a structure is switched on and off by: a key of `SystemMap`. */
export const switchOf = (node: {
  readonly systemId: string;
  readonly barId?: string | undefined;
}): string => node.barId ?? node.systemId;

/**
 * "Hide others" or "Fade others" while it is in force for the selection (F-28).
 *
 * The two differ in the reference. Fade others belongs to the selection: the
 * others are faded only for as long as it lasts, and nothing is written down
 * for them (ADD-69). Hide others really hides them, and they stay hidden when
 * the selection goes; what is kept here is only what is needed to put them
 * back when the command is chosen a second time (ADD-70).
 */
export interface OthersMode {
  readonly kind: 'hide' | 'fade';
  /** The structures that are spared: the selection and what goes with it. */
  readonly keepIds: ReadonlySet<string>;
  /** "Hide others" only: the structures it hid. */
  readonly hiddenIds: readonly string[];
  /** "Hide others" only: the override each of them had before. No entry: it was shown. */
  readonly previous: OverrideMap;
}

type Place = readonly [number, number, number];

/**
 * A piece of space, as the Cut tool leaves it: what lies on the positive side
 * of every plane, or what an eye sees inside an outline. The 3D view gives
 * these numbers and takes them back; nothing else reads them.
 */
export type CutPiece =
  | {
      readonly type: 'planes';
      readonly planes: readonly (readonly [number, number, number, number])[];
    }
  | {
      readonly type: 'loop';
      readonly eye: Place;
      readonly right: Place;
      readonly up: Place;
      readonly forward: Place;
      readonly outline: readonly (readonly [number, number])[];
    };

/**
 * One cut (F-35, D-74). A cut hides a part of a structure as "Hide" hides the
 * whole: it sets the badge of the system, and "Show hidden" makes the
 * structure whole again (ADD-93).
 */
export interface Cut {
  readonly region: CutPiece;
  /** The structures it takes a piece of. */
  readonly nodeIds: readonly string[];
}

/**
 * A region of the body that is shown by itself, as a model of the picker (F-23,
 * ADD-100). What does not belong to it is out of view and is not counted as hidden.
 */
export interface Region {
  /** The model of the picker. */
  readonly id: string;
  /** The structures it holds. */
  readonly keepIds: ReadonlySet<string>;
  /** The view it opened with: where Home leads while it is shown. */
  readonly home: CameraPose | null;
}

/** Everything that decides what is drawn. One undo step restores all of it. */
export interface VisibilitySnapshot {
  /** Overrides by structure node ID. Hiding a group writes one entry per member. */
  readonly overrides: OverrideMap;
  readonly systems: SystemMap;
  readonly others: OthersMode | null;
  /** In the order they were made. */
  readonly cuts: readonly Cut[];
  /** Null: the whole body. */
  readonly region: Region | null;
}

export const NO_CUTS: readonly Cut[] = [];

/** The app opens with the skeletal system only: every other system is Off (F-01). */
export const DEFAULT_SYSTEMS: SystemMap = {
  'system.skeletal': { enabled: true, depth: 0 },
};

interface VisibilityState extends VisibilitySnapshot {
  /** Low-level setter. UI code uses the undoable actions in `actions.ts`. */
  replace: (snapshot: VisibilitySnapshot) => void;
}

export const useVisibilityStore = create<VisibilityState>()((set) => ({
  overrides: {},
  systems: DEFAULT_SYSTEMS,
  others: null,
  cuts: NO_CUTS,
  region: null,
  replace({ overrides, systems, others, cuts, region }) {
    set({ overrides, systems, others, cuts, region });
  },
}));

/** The cuts with some structures made whole again. */
export function withoutCutsOf(cuts: readonly Cut[], nodeIds: readonly string[]): readonly Cut[] {
  if (cuts.length === 0) return cuts;
  const whole = new Set(nodeIds);
  if (!cuts.some((cut) => cut.nodeIds.some((id) => whole.has(id)))) return cuts;
  return cuts
    .map((cut) => ({ ...cut, nodeIds: cut.nodeIds.filter((id) => !whole.has(id)) }))
    .filter((cut) => cut.nodeIds.length > 0);
}

/** Returns a new map with `state` applied to every ID ("visible" removes the override). */
export function withOverrides(
  overrides: OverrideMap,
  nodeIds: readonly string[],
  state: EffectiveVisibility,
): OverrideMap {
  const next: Record<string, VisibilityOverride> = { ...overrides };
  for (const id of nodeIds) {
    if (state === 'visible') delete next[id];
    else next[id] = state;
  }
  return next;
}

/** What the renderer should do with one structure. */
export function effectiveVisibility(
  node: { id: string; systemId: string; barId?: string | undefined; layerDepth: number },
  overrides: OverrideMap,
  systems: SystemMap,
  others: OthersMode | null = null,
  region: Region | null = null,
): EffectiveVisibility {
  if (region && !region.keepIds.has(node.id)) return 'hidden';
  const system = systems[switchOf(node)];
  if (!system?.enabled || node.layerDepth > system.depth) return 'hidden';
  const own = overrides[node.id];
  if (own === 'hidden') return 'hidden';
  if (others?.kind === 'fade' && !others.keepIds.has(node.id)) return 'faded';
  return own ?? 'visible';
}

/**
 * A system shows a badge while any of its structures is hidden, faded or cut
 * (DR-24, INT-106; ADD-61 for one that is only faded, ADD-93 for a cut).
 * A system that is switched off has none: switching it off forgets them
 * (`withSystemStep`), and in the reference the badge goes at "Off" (INT-108).
 */
export function systemHasOverrides(
  systemId: string,
  { overrides, cuts }: Pick<VisibilitySnapshot, 'overrides' | 'cuts'>,
  systemOf: (nodeId: string) => string | undefined,
): boolean {
  for (const id of Object.keys(overrides)) if (systemOf(id) === systemId) return true;
  return cuts.some((cut) => cut.nodeIds.some((id) => systemOf(id) === systemId));
}

/** The step a system stands at: 0 is "Off", n shows its first n layers (F-31). */
export function stepOf(systems: SystemMap, systemId: string): number {
  const system = systems[systemId];
  return system?.enabled ? system.depth + 1 : 0;
}

/**
 * Sets the step of a system. Switching a system off also forgets what was
 * hidden or faded in it: in the reference a system that is switched off and
 * on again is shown whole, and its badge is gone (ADD-60).
 */
export function withSystemStep(
  snapshot: VisibilitySnapshot,
  systemId: string,
  step: number,
  structureIds: readonly string[],
): VisibilitySnapshot {
  if (stepOf(snapshot.systems, systemId) === step) return snapshot;
  const previous = snapshot.systems[systemId];
  const systems: SystemMap = {
    ...snapshot.systems,
    [systemId]:
      step > 0
        ? { enabled: true, depth: step - 1 }
        : { enabled: false, depth: previous?.depth ?? 0 },
  };
  if (step > 0) return { ...snapshot, systems };
  return {
    ...snapshot,
    systems,
    overrides: withOverrides(snapshot.overrides, structureIds, 'visible'),
    cuts: withoutCutsOf(snapshot.cuts, structureIds),
    // With the hidden ones forgotten there is nothing left that "Hide others" could put back.
    others: snapshot.others?.kind === 'hide' ? null : snapshot.others,
  };
}

/** What has to change so that some structures come into view (DR-27). */
export interface Reveal {
  /** It lies outside the region that is shown: the whole body comes back for it (D-80). */
  readonly leavesRegion?: boolean | undefined;
  /** The structures to show. One that is faded stays faded (ADD-62). */
  readonly showIds: readonly string[];
  /**
   * Systems that have to be switched on for it, with the step to set and the
   * structures of each that stay out of view: in the reference a system that
   * is off with one structure brought out is that system switched on with
   * everything else hidden (ADD-66).
   */
  readonly systems: readonly {
    readonly systemId: string;
    readonly step: number;
    readonly hideIds: readonly string[];
  }[];
}

export function withReveal(snapshot: VisibilitySnapshot, reveal: Reveal): VisibilitySnapshot {
  let { overrides, systems } = snapshot;
  const region = reveal.leavesRegion ? null : snapshot.region;
  for (const { systemId, step, hideIds } of reveal.systems) {
    // A system that is on may show too few of its layers for it; then only the step is raised.
    if (stepOf(systems, systemId) >= step) continue;
    systems = { ...systems, [systemId]: { enabled: true, depth: step - 1 } };
    overrides = withOverrides(overrides, hideIds, 'hidden');
  }
  const hidden = reveal.showIds.filter((id) => overrides[id] === 'hidden');
  if (hidden.length > 0) overrides = withOverrides(overrides, hidden, 'visible');
  if (
    overrides === snapshot.overrides &&
    systems === snapshot.systems &&
    region === snapshot.region
  ) {
    return snapshot;
  }
  return { ...snapshot, overrides, systems, region };
}

/** The structures "Hide others" or "Fade others" spares, and the others it acts on. */
export interface OthersPlan {
  readonly keepIds: readonly string[];
  /** Every structure of the systems that are switched on, without the ones kept. */
  readonly otherIds: readonly string[];
}

export function withHideOthers(snapshot: VisibilitySnapshot, plan: OthersPlan): VisibilitySnapshot {
  const overrides: Record<string, VisibilityOverride> = { ...snapshot.overrides };
  const hiddenIds: string[] = [];
  const previous: Record<string, VisibilityOverride> = {};
  for (const id of plan.otherIds) {
    const own = overrides[id];
    if (own === 'hidden') continue;
    if (own) previous[id] = own;
    hiddenIds.push(id);
    overrides[id] = 'hidden';
  }
  return {
    ...snapshot,
    overrides,
    others: { kind: 'hide', keepIds: new Set(plan.keepIds), hiddenIds, previous },
  };
}

export function withFadeOthers(snapshot: VisibilitySnapshot, plan: OthersPlan): VisibilitySnapshot {
  return {
    ...snapshot,
    others: { kind: 'fade', keepIds: new Set(plan.keepIds), hiddenIds: [], previous: {} },
  };
}

/**
 * Ends "Hide others" or "Fade others". With `restore`, what Hide others hid
 * is put back as it was: that is what choosing it a second time does, and what
 * changing over to Fade others does (ADD-68, ADD-70). Without, the hidden ones
 * stay hidden: that is what happens when the selection changes or closes.
 */
export function withoutOthers(snapshot: VisibilitySnapshot, restore: boolean): VisibilitySnapshot {
  const { others } = snapshot;
  if (!others) return snapshot;
  if (others.kind === 'fade' || !restore) return { ...snapshot, others: null };
  const overrides: Record<string, VisibilityOverride> = { ...snapshot.overrides };
  for (const id of others.hiddenIds) {
    // Something that was brought back by other means in the meantime is left alone.
    if (overrides[id] !== 'hidden') continue;
    const before = others.previous[id];
    if (before) overrides[id] = before;
    else delete overrides[id];
  }
  return { ...snapshot, overrides, others: null };
}

/**
 * "Show Hidden": shows the given structures again, hidden and faded alike
 * (ADD-61), and makes those that were cut whole (ADD-93). After it there is nothing left that Hide others could put back.
 */
export function withShown(
  snapshot: VisibilitySnapshot,
  nodeIds: readonly string[],
): VisibilitySnapshot {
  const affected = nodeIds.filter((id) => snapshot.overrides[id] !== undefined);
  const cuts = withoutCutsOf(snapshot.cuts, nodeIds);
  if (affected.length === 0) return cuts === snapshot.cuts ? snapshot : { ...snapshot, cuts };
  return {
    ...snapshot,
    cuts,
    overrides: withOverrides(snapshot.overrides, affected, 'visible'),
    others: snapshot.others?.kind === 'hide' ? null : snapshot.others,
  };
}

/**
 * Keeps "Hide others" true to what is in view, whatever changed it.
 *
 * Our design (not observed): the command is in force only while one of the
 * others is still hidden. Shown again by any means (the eye of a row, a row
 * that is chosen, Show Hidden), they leave nothing that the lit menu button
 * could stand for. And what came back by other means is no longer the
 * command's to put back, also when it is hidden by hand afterwards.
 *
 * A command that found the others hidden already stays in force: that was
 * seen in the reference, where ending it then puts nothing back (ADD-70).
 */
export function withOthersSettled(snapshot: VisibilitySnapshot): VisibilitySnapshot {
  const { others, overrides } = snapshot;
  if (others?.kind !== 'hide') return snapshot;
  // A system that is off has no entries (`withSystemStep`), so every entry
  // outside the spared ones belongs to one of the others.
  const anyHidden = Object.keys(overrides).some(
    (id) => overrides[id] === 'hidden' && !others.keepIds.has(id),
  );
  if (!anyHidden) return { ...snapshot, others: null };
  const hiddenIds = others.hiddenIds.filter((id) => overrides[id] === 'hidden');
  if (hiddenIds.length === others.hiddenIds.length) return snapshot;
  return { ...snapshot, others: { ...others, hiddenIds } };
}

const sameOverrides = (a: OverrideMap, b: OverrideMap): boolean => {
  if (a === b) return true;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

const sameSystems = (a: SystemMap, b: SystemMap): boolean => {
  if (a === b) return true;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => a[key]?.enabled === b[key]?.enabled && a[key]?.depth === b[key]?.depth)
  );
};

/** True when two snapshots draw the same picture and stand for the same state. */
export function sameVisibility(a: VisibilitySnapshot, b: VisibilitySnapshot): boolean {
  return (
    a.others === b.others &&
    a.cuts === b.cuts &&
    a.region?.id === b.region?.id &&
    sameOverrides(a.overrides, b.overrides) &&
    sameSystems(a.systems, b.systems)
  );
}
