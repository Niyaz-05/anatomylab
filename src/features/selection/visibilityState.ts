import type { AnatomyNode } from '@/domain/hierarchy/schema';
import type { EffectiveVisibility, OverrideMap } from '@/stores/visibility';

/** What HIDE and FADE show for a selection that may have many members. */
export interface GroupVisibility {
  /** Every member is hidden. */
  readonly allHidden: boolean;
  /** Every member is faded. */
  readonly allFaded: boolean;
}

export function groupVisibility(
  structures: readonly AnatomyNode[],
  overrides: OverrideMap,
): GroupVisibility {
  if (structures.length === 0) return { allHidden: false, allFaded: false };
  const all = (state: EffectiveVisibility): boolean =>
    structures.every((node) => overrides[node.id] === state);
  return { allHidden: all('hidden'), allFaded: all('faded') };
}
