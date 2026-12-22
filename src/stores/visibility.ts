import { create } from 'zustand';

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
export type SystemMap = Readonly<Record<string, SystemVisibility>>;

/** The app opens with the skeletal system only: every other system is Off (F-01). */
export const DEFAULT_SYSTEMS: SystemMap = {
  'system.skeletal': { enabled: true, depth: 0 },
};

interface VisibilityState {
  /** Overrides by structure node ID. Hiding a group writes one entry per member. */
  readonly overrides: OverrideMap;
  readonly systems: SystemMap;
  /** Low-level setters. UI code uses the undoable actions in `actions.ts`. */
  replaceOverrides: (overrides: OverrideMap) => void;
  replaceSystems: (systems: SystemMap) => void;
}

export const useVisibilityStore = create<VisibilityState>()((set) => ({
  overrides: {},
  systems: DEFAULT_SYSTEMS,
  replaceOverrides(overrides) {
    set({ overrides });
  },
  replaceSystems(systems) {
    set({ systems });
  },
}));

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
  node: { id: string; systemId: string; layerDepth: number },
  overrides: OverrideMap,
  systems: SystemMap,
): EffectiveVisibility {
  const system = systems[node.systemId];
  if (!system?.enabled || node.layerDepth > system.depth) return 'hidden';
  return overrides[node.id] ?? 'visible';
}

/** A system shows a badge while any of its structures is hidden or faded (DR-24, INT-106). */
export function systemHasOverrides(
  systemId: string,
  overrides: OverrideMap,
  systemOf: (nodeId: string) => string | undefined,
): boolean {
  for (const id of Object.keys(overrides)) if (systemOf(id) === systemId) return true;
  return false;
}
