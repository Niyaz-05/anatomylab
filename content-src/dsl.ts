import type { AnatomyNode, NodeKind, Stuff } from '../src/domain/hierarchy/schema';
import { SIDE_LABEL, SIDE_SUFFIX, type Side } from '../src/domain/ids';

/**
 * Small description language for the hierarchy generator. A system is written
 * as a tree of `Spec` objects; `emitSystem` expands it into flat nodes:
 *
 * - `paired` specs are emitted twice, as "(Left)" and "(Right)" siblings, and
 *   everything inside a sided group inherits its side;
 * - a bone with `features` becomes a wrapper group holding a bone row of the
 *   same name plus one row per feature. This mirrors the structure recorded in
 *   the research (F-10, INT-063, INT-077); bones without features stay single rows;
 * - a muscle that is written once inside a group without a side gets a group of
 *   its own holding its left and its right copy, as recorded for the platysma
 *   (INT-181, "Head > Facial Muscles > Platysma").
 */

export interface FeatureSpec {
  slug: string;
  /** Name without the side label. */
  name: string;
  latin?: string;
  /** Slugs of the structures this surface articulates with. */
  toward: readonly string[];
}

export interface Spec {
  kind:
    | 'group'
    | 'bone'
    | 'tooth'
    | 'cartilage'
    | 'tissue'
    | 'muscle'
    | 'tendon'
    | 'artery'
    | 'vein'
    | 'nerve'
    | 'organ';
  slug: string;
  /** Name without the side label. */
  name: string;
  /**
   * Label in the path of the selection, for a group that names a region
   * ("Head" for "Bones of Head"). Without it such a group shows its name
   * without the side; a bone, and the group that holds a bone and its
   * surfaces, show their full name (research screenshots 09_02 and 12_02).
   */
  short?: string;
  latin?: string;
  synonyms?: readonly string[];
  paired?: boolean;
  children?: readonly Spec[];
  features?: readonly FeatureSpec[];
  /**
   * The layer the structure first appears in, from 1: for muscles 1 is the deepest and 7 the
   * surface; for vessels and nerves 1 holds what is largest and 5 the finest branches.
   */
  layer?: number;
  /** The button of the system bar, where the system has more than one. */
  barId?: string;
  /** Parts of the brain and the spinal cord: what they are made of. */
  stuff?: Stuff;
  /** Muscles: whether the layer was read off the recordings; false for our own reading. */
  layerSeen?: boolean;
}

type Extra = Pick<Spec, 'short' | 'latin' | 'synonyms' | 'paired' | 'features'>;

export function group(
  slug: string,
  name: string,
  children: readonly Spec[],
  extra: Extra = {},
): Spec {
  return { kind: 'group', slug, name, children, ...extra };
}

export function bone(slug: string, name: string, extra: Extra = {}): Spec {
  return { kind: 'bone', slug, name, ...extra };
}

export function tooth(slug: string, name: string, extra: Extra = {}): Spec {
  return { kind: 'tooth', slug, name, ...extra };
}

export function cartilage(slug: string, name: string, extra: Extra = {}): Spec {
  return { kind: 'cartilage', slug, name, ...extra };
}

interface MuscleExtra {
  synonyms?: readonly string[];
  /** The layer was read off the recordings. */
  seen?: boolean;
  /** One structure for both sides, such as the diaphragm. */
  single?: boolean;
}

const layered =
  (kind: 'muscle' | 'tendon') =>
  (slug: string, name: string, latin: string, layer: number, extra: MuscleExtra = {}): Spec => ({
    kind,
    slug,
    name,
    latin,
    layer,
    layerSeen: extra.seen === true,
    paired: extra.single !== true,
    ...(extra.synonyms ? { synonyms: extra.synonyms } : {}),
  });

/** A muscle, or a head or part of one that has a mesh of its own. */
export const muscle = layered('muscle');
/** A tendon, an aponeurosis or a band of the muscular system that has a mesh of its own. */
export const tendon = layered('tendon');

/** Array access that fails loudly instead of returning undefined. */
export function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined)
    throw new Error(`Index ${index} is out of range (length ${items.length})`);
  return item;
}

export function kebab(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export interface NodeInput {
  id: string;
  parentId: string | null;
  kind: NodeKind;
  name: string;
  side: Side;
  systemId: string;
  shortName?: string | undefined;
  latinName?: string | undefined;
  synonyms?: readonly string[] | undefined;
  meshIds?: readonly string[];
  status?: AnatomyNode['status'];
  sample?: boolean | undefined;
  /** 0 is the first layer shown (default). */
  layerDepth?: number;
  barId?: string | undefined;
  stuff?: Stuff | undefined;
}

/** Builds a node with a fixed key order so that the generated JSON is stable. */
export function makeNode(input: NodeInput): AnatomyNode {
  return {
    id: input.id,
    parentId: input.parentId,
    kind: input.kind,
    name: input.name,
    ...(input.shortName ? { shortName: input.shortName } : {}),
    ...(input.latinName ? { latinName: input.latinName } : {}),
    side: input.side,
    synonyms: [...(input.synonyms ?? [])],
    ontologyIds: {},
    systemId: input.systemId,
    ...(input.barId ? { barId: input.barId } : {}),
    layerDepth: input.layerDepth ?? 0,
    ...(input.stuff ? { stuff: input.stuff } : {}),
    meshIds: [...(input.meshIds ?? [])],
    ...(input.status ? { status: input.status } : {}),
    ...(input.sample ? { sample: true } : {}),
  };
}

interface PendingRelation {
  featureId: string;
  hostId: string;
  side: Side;
  toward: readonly string[];
}

/** Expands the specs of one system into flat nodes (the system root is not included). */
export function emitSystem(systemId: string, specs: readonly Spec[]): AnatomyNode[] {
  const nodes: AnatomyNode[] = [];
  const pending: PendingRelation[] = [];

  const emit = (spec: Spec, parentId: string, side: Side): void => {
    if (spec.paired && side === 'none') {
      const isMuscle = spec.kind === 'muscle' || spec.kind === 'tendon';
      if (isMuscle) {
        const id = `group.${spec.slug}`;
        nodes.push(
          makeNode({
            id,
            parentId,
            kind: 'group',
            name: spec.name,
            // The group is named shortly in the path: "Platysma", "Rhomboid Major".
            shortName: spec.name.replace(/ Muscles?$/, ''),
            latinName: spec.latin,
            side: 'none',
            synonyms: spec.synonyms,
            systemId,
          }),
        );
        parentId = id;
      }
      emit(spec, parentId, 'L');
      emit(spec, parentId, 'R');
      return;
    }
    const suffix = SIDE_SUFFIX[side];
    const label = SIDE_LABEL[side];

    if (spec.kind === 'group') {
      const id = `group.${spec.slug}${suffix}`;
      nodes.push(
        makeNode({
          id,
          parentId,
          kind: 'group',
          name: `${spec.name}${label}`,
          // A region is named without its side in the path ("Upper Limb").
          shortName: spec.short ?? (side === 'none' ? undefined : spec.name),
          latinName: spec.latin,
          side,
          synonyms: spec.synonyms,
          systemId,
        }),
      );
      for (const child of spec.children ?? []) emit(child, id, side);
      return;
    }

    const structureId = `${spec.kind}.${spec.slug}${suffix}`;
    const features = spec.features ?? [];
    let ownerId = parentId;
    if (features.length > 0) {
      ownerId = `group.${spec.slug}${suffix}`;
      nodes.push(
        makeNode({
          id: ownerId,
          parentId,
          kind: 'group',
          name: `${spec.name}${label}`,
          shortName: spec.short,
          latinName: spec.latin,
          side,
          systemId,
        }),
      );
    }
    nodes.push(
      makeNode({
        id: structureId,
        parentId: ownerId,
        kind: spec.kind,
        name: `${spec.name}${label}`,
        latinName: spec.latin,
        side,
        synonyms: spec.synonyms,
        systemId,
        meshIds: [structureId],
        barId: spec.barId,
        stuff: spec.stuff,
        ...(spec.layer === undefined ? {} : { layerDepth: spec.layer - 1 }),
      }),
    );
    for (const feature of features) {
      const featureId = `feature.${spec.slug}.${feature.slug}${suffix}`;
      nodes.push(
        makeNode({
          id: featureId,
          parentId: ownerId,
          kind: 'feature',
          name: `${feature.name}${label}`,
          latinName: feature.latin,
          side,
          systemId,
          meshIds: [featureId],
        }),
      );
      pending.push({ featureId, hostId: structureId, side, toward: feature.toward });
    }
  };

  for (const spec of specs) emit(spec, systemId, 'none');

  // Second pass: turn articulation slugs into node IDs now that every node exists.
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const resolve = (slug: string, side: Side): string[] => {
    for (const kind of ['bone', 'tooth', 'cartilage'] as const) {
      const unsided = `${kind}.${slug}`;
      if (byId.has(unsided)) return [unsided];
      if (side !== 'none') {
        const sided = `${unsided}${SIDE_SUFFIX[side]}`;
        if (byId.has(sided)) return [sided];
      } else if (byId.has(`${unsided}.left`) && byId.has(`${unsided}.right`)) {
        return [`${unsided}.left`, `${unsided}.right`];
      }
    }
    throw new Error(`Cannot resolve articulation target "${slug}" (side ${side})`);
  };

  const hostTargets = new Map<string, string[]>();
  for (const relation of pending) {
    const targets = relation.toward.flatMap((slug) => resolve(slug, relation.side));
    const feature = byId.get(relation.featureId);
    if (feature) feature.relations = { articulatesWith: targets };
    const collected = hostTargets.get(relation.hostId) ?? [];
    for (const target of targets) if (!collected.includes(target)) collected.push(target);
    hostTargets.set(relation.hostId, collected);
  }
  for (const [hostId, targets] of hostTargets) {
    const host = byId.get(hostId);
    if (host) host.relations = { articulatesWith: targets };
  }

  return nodes;
}
