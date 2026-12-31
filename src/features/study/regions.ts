import type { RegionArea } from '@/domain/content/areas';
import type { NodeContent } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { contentKeyOf } from '@/domain/ids';
import { viewportTokens } from '@/design-system';
import { jointSurfacesOf, table } from '@/features/anatomy/anatomy';
import type { RegionFamily } from '@/stores/study';
import type { PaintArea, PaintPlace, StagePaint } from '@/viewer';
import { meshesNamed, toPaintArea, toPaintPlace } from './placeRules';

/**
 * The named places of a bone: its parts, surfaces, landmarks, sutures and the
 * measuring points of the skull (F-16 to F-20). A content file says what they
 * are called and, by a rule, where they lie; the joint surfaces of a bone,
 * which the model has as meshes of their own, are listed among its surfaces
 * without having to be written down. This file turns both into what the lists
 * show and what the 3D view paints.
 */
export interface Region {
  /** Stable name of the place: the ID of its node where it has one. */
  readonly id: string;
  readonly family: RegionFamily;
  readonly name: string;
  readonly latinName?: string | undefined;
  /** What is written about the place. */
  readonly text?: string | undefined;
  /**
   * Its place in the content file. The parts of a bone are painted in this
   * order, where the first that covers a spot has it, and keep their tints by it.
   */
  readonly rank: number;
  readonly shape:
    | { readonly kind: 'area'; readonly area: PaintArea }
    /** A joint surface: a mesh of its own that lies on the bone. */
    | { readonly kind: 'patch'; readonly meshId: string }
    | { readonly kind: 'point'; readonly place: PaintPlace };
}

const SIDE_SUFFIX = { L: '.left', R: '.right', none: '' } as const;
const NODE_KIND = { parts: 'part', surfaces: 'surface', landmarks: 'landmark' } as const;
const MM = 0.001;

/** "Head of Femur (Left)" is listed as "Head of Femur": the title of the list names the side. */
const withoutSide = (name: string): string => name.replace(/ \((?:Left|Right)\)$/, '');

function shapeOf(area: RegionArea, owner: AnatomyNode): Region['shape'] | null {
  if (area.type !== 'joint-surface') {
    return { kind: 'area', area: toPaintArea(table, area, owner) };
  }
  const [meshId] = meshesNamed(table, [area.structure], owner);
  return meshId === undefined ? null : { kind: 'patch', meshId };
}

const byName = (a: Region, b: Region): number => a.name.localeCompare(b.name);

/**
 * The places of one list of a bone, sorted by name as the lists of the
 * reference are (ADD-80, ADD-81).
 */
export function regionsOf(
  owner: AnatomyNode,
  content: NodeContent | undefined,
  family: RegionFamily,
): Region[] {
  const slug = contentKeyOf(owner).split('.').slice(1).join('.');
  const suffix = SIDE_SUFFIX[owner.side];
  const regions: Region[] = [];

  if (family === 'parts' || family === 'surfaces' || family === 'landmarks') {
    for (const [rank, entry] of (content?.[family] ?? []).entries()) {
      const shape = shapeOf(entry.area, owner);
      if (!shape) continue;
      regions.push({
        rank,
        // A joint surface keeps the ID it has as a structure.
        id:
          shape.kind === 'patch'
            ? shape.meshId
            : `${NODE_KIND[family]}.${slug}.${entry.key}${suffix}`,
        family,
        name: entry.name,
        latinName: entry.latinName,
        text: entry.summary,
        shape,
      });
    }
  }
  if (family === 'surfaces') {
    const listed = new Set(regions.map((region) => region.id));
    for (const surface of jointSurfacesOf(owner)) {
      const [meshId] = surface.meshIds;
      if (meshId === undefined || listed.has(meshId)) continue;
      const partners = (surface.relations?.articulatesWith ?? [])
        .map((id) => table.get(id)?.name)
        .filter((name): name is string => name !== undefined);
      regions.push({
        rank: regions.length,
        id: meshId,
        family,
        name: withoutSide(surface.name),
        latinName: surface.latinName,
        text:
          partners.length > 0
            ? `A joint surface of this bone. It meets: ${partners.map(withoutSide).join(', ')}.`
            : 'A joint surface of this bone.',
        shape: { kind: 'patch', meshId },
      });
    }
  }
  if (family === 'sutures') {
    for (const [rank, suture] of (content?.sutures ?? []).entries()) {
      regions.push({
        rank,
        id: `suture.${slug}.${suture.key}${suffix}`,
        family,
        name: suture.name,
        latinName: suture.latinName,
        text: suture.summary,
        shape: {
          kind: 'area',
          area: {
            type: 'near',
            meshIds: meshesNamed(table, suture.with, owner),
            within: suture.withinMm * MM,
          },
        },
      });
    }
  }
  if (family === 'craniometrics') {
    for (const [rank, point] of (content?.craniometricPoints ?? []).entries()) {
      regions.push({
        rank,
        id: `point.${slug}.${point.key}${suffix}`,
        family,
        name: point.name,
        text: point.definition,
        shape: { kind: 'point', place: toPaintPlace(table, point.place, owner) },
      });
    }
  }
  return regions.sort(byName);
}

/** The meshes in view while the places of a list are shown: the bone, and its joint surfaces among its surfaces. */
export function regionMeshIds(owner: AnatomyNode, regions: readonly Region[]): string[] {
  const patches = regions.flatMap((region) =>
    region.shape.kind === 'patch' ? [region.shape.meshId] : [],
  );
  return [...owner.meshIds, ...patches];
}

/**
 * What the 3D view paints for a list with one of its places chosen.
 *
 * Parts divide the bone: each has a tint of its own and the chosen one the
 * colour of the selection (`08_04`). In the other lists the bone keeps its
 * colour, every place of the list is tinted alike and the chosen one has the
 * colour of the selection (`14_19`). The colours are our own.
 */
export function paintOf(
  owner: AnatomyNode,
  regions: readonly Region[],
  chosenId: string | null,
): StagePaint | undefined {
  if (regions.length === 0) return undefined;
  const family = regions[0]?.family;
  const { regionChosen, regionOther, partTints } = viewportTokens;
  const colourOf = (region: Region): string =>
    region.id === chosenId
      ? regionChosen
      : family === 'parts'
        ? (partTints[region.rank % partTints.length] ?? regionOther)
        : regionOther;
  // The parts are painted in the order of the content file. In the other
  // lists the chosen place is painted first, so that it shows where places overlap.
  const ordered = [...regions].sort((a, b) =>
    family === 'parts' ? a.rank - b.rank : Number(b.id === chosenId) - Number(a.id === chosenId),
  );

  return paintRegions(
    owner,
    `${owner.id}:${family ?? ''}:${chosenId ?? ''}`,
    ordered.map((region) => ({
      region,
      colour: colourOf(region),
      chosen: region.id === chosenId,
    })),
  );
}

/** A place with the colour it is painted in; a chosen one shows whole, also under a joint surface. */
export interface PaintedRegion {
  readonly region: Region;
  readonly colour: string;
  readonly chosen: boolean;
}

/** Paints places of a bone: where two overlap, the first of them shows. */
export function paintRegions(
  owner: AnatomyNode,
  key: string,
  painted: readonly PaintedRegion[],
): StagePaint | undefined {
  const [meshId] = owner.meshIds;
  if (meshId === undefined) return undefined;
  const areas: StagePaint['areas'][number][] = [];
  const patches: StagePaint['patches'][number][] = [];
  const points: StagePaint['points'][number][] = [];
  for (const { region, colour, chosen } of painted) {
    if (region.shape.kind === 'area') areas.push({ area: region.shape.area, colour, chosen });
    else if (region.shape.kind === 'patch') patches.push({ meshId: region.shape.meshId, colour });
    else points.push({ place: region.shape.place, colour, chosen });
  }
  return {
    key,
    meshId,
    mirrored: owner.side === 'R',
    areas,
    patches,
    points,
  };
}
