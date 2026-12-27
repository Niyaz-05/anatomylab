import type { RegionPlace, RegionRule } from '@/domain/content/areas';
import type { NodeTable } from '@/domain/hierarchy/nodeTable';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { contentKeyOf } from '@/domain/ids';
import type { PaintArea } from '@/viewer/regions/areas';
import type { PaintPlace } from '@/viewer/regions/places';

/**
 * Turns the rules of a content file, which name structures and count in
 * millimetres, into the rules of the viewer, which knows meshes and metres.
 */

const MM = 0.001;

/**
 * The meshes a content file means by the name of a structure. A structure of
 * one side is named without its side: for a bone of that side the one on the
 * same side is meant, and under the bone's own name its twin on the other
 * side (the two parietal bones meet at the sagittal suture). A bone of the
 * midline means both.
 */
export function meshesNamed(
  table: NodeTable,
  names: readonly string[],
  owner: AnatomyNode,
): string[] {
  return names.flatMap((name) => {
    if (table.has(name)) return table.meshIds(name);
    const left = `${name}.left`;
    const right = `${name}.right`;
    if (!table.has(left) || !table.has(right)) return [];
    if (owner.side === 'none') return [...table.meshIds(left), ...table.meshIds(right)];
    const own = contentKeyOf(owner) === name;
    const same = owner.side === 'L' ? left : right;
    const other = owner.side === 'L' ? right : left;
    return table.meshIds(own ? other : same);
  });
}

export function toPaintArea(table: NodeTable, rule: RegionRule, owner: AnatomyNode): PaintArea {
  switch (rule.type) {
    case 'box':
    case 'side':
    case 'rest':
      return rule;
    case 'facing':
      return rule.least === undefined
        ? { type: 'facing', toward: rule.toward }
        : { type: 'facing', toward: rule.toward, least: rule.least };
    case 'ball':
      return { type: 'ball', centre: rule.centre, radius: rule.radiusMm * MM };
    case 'tube':
      return { type: 'tube', from: rule.from, to: rule.to, radius: rule.radiusMm * MM };
    case 'facing-out':
      return {
        type: 'facingFrom',
        meshIds: meshesNamed(table, [rule.from], owner),
        inward: rule.inward === true,
      };
    case 'near':
      return {
        type: 'near',
        meshIds: meshesNamed(table, rule.structures, owner),
        within: rule.withinMm * MM,
      };
    case 'all':
    case 'any':
      return { type: rule.type, of: rule.of.map((part) => toPaintArea(table, part, owner)) };
    case 'not':
      return { type: 'not', of: toPaintArea(table, rule.of, owner) };
  }
}

export function toPaintPlace(table: NodeTable, place: RegionPlace, owner: AnatomyNode): PaintPlace {
  if (place.type === 'meeting') {
    return { type: 'meeting', meshIds: meshesNamed(table, place.structures, owner) };
  }
  if (place.type === 'at') return place;
  return place.within === undefined
    ? { type: 'extreme', toward: place.toward }
    : { type: 'extreme', toward: place.toward, within: toPaintArea(table, place.within, owner) };
}
