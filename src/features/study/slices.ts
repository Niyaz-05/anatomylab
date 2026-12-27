import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { sectionRules } from '@/features/anatomy/anatomy';
import type { ViewerHandle } from '@/viewer';
import { type SectionOutline, sliceLevels } from '@/viewer/section';

/**
 * The slices of a structure (F-21, D-71): the heights at which the model is
 * cut for it, from the top down. How many there are follows from how tall the
 * structure is; the numbers are in `content/sections.json`.
 */
export function sliceLevelsOf(handle: ViewerHandle, node: AnatomyNode): number[] {
  const box = handle.bounds(node.meshIds);
  if (!box) return [];
  const height = box.max[1] - box.min[1];
  const { short, long, longFromMetres } = sectionRules.slices;
  return sliceLevels(box.min[1], box.max[1], height >= longFromMetres ? long : short);
}

// A cut is asked for several times (the small picture of the list and the
// large one of the mode): the last few are kept. The key says which model they
// were cut from, so a cut of the coarse model is not kept for the detailed one.
const kept = new Map<string, readonly SectionOutline[]>();
const KEPT = 24;

export function sectionAt(
  handle: ViewerHandle,
  level: number,
  revision: number,
): readonly SectionOutline[] {
  const key = `${revision}:${level.toFixed(5)}`;
  let outlines = kept.get(key);
  if (!outlines) {
    outlines = handle.section(level);
    kept.set(key, outlines);
    if (kept.size > KEPT) {
      const oldest = kept.keys().next().value;
      if (oldest !== undefined) kept.delete(oldest);
    }
  }
  return outlines;
}
