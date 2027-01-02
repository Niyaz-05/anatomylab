import { type SectionRules, sectionRulesSchema } from '@/domain/content/sections';
import {
  type ContentIndex,
  contentIndexSchema,
  getAvailableTabs,
  type TabId,
} from '@/domain/content/tabs';
import { loadAnatomy } from '@/domain/hierarchy/load';
import { type AnatomyNode, TREE_KINDS } from '@/domain/hierarchy/schema';
import { contentKeyOf, stripSide } from '@/domain/ids';
import { movingSlugs } from './motionFile';
import { hasArteries } from './supplyFile';

/**
 * The anatomy data of the app: the hierarchy and the content index, read from
 * the generated files in /content and validated once at start-up.
 *
 * The files are imported through a glob so that TypeScript does not have to
 * infer a type for several hundred kilobytes of JSON.
 */
const hierarchyFiles = import.meta.glob<unknown>('/content/hierarchy/*.json', {
  eager: true,
  import: 'default',
});
const indexFiles = import.meta.glob<unknown>('/content/index.json', {
  eager: true,
  import: 'default',
});
const sectionFiles = import.meta.glob<unknown>('/content/sections.json', {
  eager: true,
  import: 'default',
});

const SYSTEMS_FILE = '/content/hierarchy/systems.json';
const systemFiles = Object.keys(hierarchyFiles)
  .filter((path) => path !== SYSTEMS_FILE)
  .sort()
  .map((path) => hierarchyFiles[path]);

const loaded = loadAnatomy(hierarchyFiles[SYSTEMS_FILE], systemFiles);

export const table = loaded.table;
export const systemBar = loaded.systemBar;
export const contentIndex: ContentIndex = contentIndexSchema.parse(
  indexFiles['/content/index.json'],
);
/** The rules for Slices: how many a structure has, and which bones have none (D-71). */
export const sectionRules: SectionRules = sectionRulesSchema.parse(
  sectionFiles['/content/sections.json'],
);

const barSystems = new Set(systemBar.map((entry) => entry.systemId));
/**
 * Whether a node belongs to the body. A detailed model has a hierarchy of its
 * own, whose root has no button in the system bar (D-81).
 */
export const isOfBody = (node: AnatomyNode): boolean => barSystems.has(node.systemId);

/** Nodes that own a mesh: the things that can be shown, hidden and picked. */
export const structureNodes: readonly AnatomyNode[] = table
  .all()
  .filter((node) => node.meshIds.length > 0);

/** The same without those of the detailed models. */
export const bodyStructures: readonly AnatomyNode[] = structureNodes.filter(isOfBody);

/** The structures at or below a node: what "hide" or "fade" acts on for a group. */
export function structuresOf(nodeId: string): readonly AnatomyNode[] {
  const node = table.get(nodeId);
  if (!node) return [];
  return [node, ...table.descendants(nodeId)].filter((item) => item.meshIds.length > 0);
}

/**
 * The bone a joint surface lies on: the bone it is listed beside. The surface
 * is drawn on that bone, and it is hidden and shown with it (ADD-64).
 */
export function hostOf(node: AnatomyNode): AnatomyNode | undefined {
  if (node.kind !== 'feature' || node.parentId === null) return undefined;
  return table.children(node.parentId).find((sibling) => sibling.kind === 'bone');
}

/**
 * The joint surfaces of a bone: the structures listed beside it that lie on
 * it. They are meshes of their own (D-29), and they are the surfaces a bone
 * can list without anything being written about it (D-70).
 */
export function jointSurfacesOf(node: AnatomyNode): readonly AnatomyNode[] {
  if (node.kind !== 'bone' || node.parentId === null) return [];
  return table
    .children(node.parentId)
    .filter((sibling) => sibling.kind === 'feature' && hostOf(sibling)?.id === node.id);
}

/**
 * Whether Slices are offered for a node: for every bone but the ones the rules
 * name, and for every muscle and tendon (INT-160, INT-182). The cuts are worked
 * out from the model, so no content is needed (D-71). For the parts of the brain
 * and the spinal cord it is our design (not observed): the recordings show the
 * brain in the cut of a skull bone (screenshot 06_18), and no tabs of its own.
 */
export function hasSlices(node: AnatomyNode): boolean {
  return (
    (node.kind === 'bone' ||
      node.kind === 'muscle' ||
      node.kind === 'tendon' ||
      node.stuff !== undefined) &&
    node.meshIds.length > 0 &&
    !sectionRules.without.includes(contentKeyOf(node))
  );
}

/**
 * The group of which a muscle is a head or a part: the long head of the biceps
 * belongs to the biceps, while the biceps and the brachialis share a
 * compartment and are two muscles. The IDs say which it is.
 */
export function wholeMuscleOf(node: AnatomyNode): AnatomyNode | undefined {
  const parent = node.parentId === null ? undefined : table.get(node.parentId);
  const whole = parent?.kind === 'group' ? parent.id.split('.')[1] : undefined;
  const own = node.id.split('.')[1] ?? '';
  return whole !== undefined && own.endsWith(`-of-${whole}`) ? parent : undefined;
}

/**
 * The muscles whose origins, insertions and movements are listed for a muscle:
 * all heads of the muscle it belongs to, as the reference lists them (INT-164),
 * or the muscle alone. Empty for everything else, also for the group of the
 * heads, which has no such sections (INT-159).
 */
export function headsOf(node: AnatomyNode): readonly AnatomyNode[] {
  if (node.kind !== 'muscle') return [];
  const whole = wholeMuscleOf(node);
  if (!whole) return node.meshIds.length > 0 ? [node] : [];
  // A muscle of the midline or of the trunk has the heads of both sides in one group.
  return table
    .children(whole.id)
    .filter((head) => head.kind === 'muscle' && head.side === node.side);
}

/** Rows shown under a node in the anatomy tree. */
export function treeChildrenOf(nodeId: string): readonly AnatomyNode[] {
  return table.children(nodeId).filter((node) => TREE_KINDS.has(node.kind));
}

/**
 * Tabs of the selection sheet for a node, decided by its content (DR-05).
 * A whole body system is not offered for isolation: in the research the root
 * system shows Description and Models only (User Interface Inventory, section 3).
 */
export function tabsOf(node: AnatomyNode): TabId[] {
  // In a detailed model there is the Description and nothing else (ADD-101).
  if (!isOfBody(node)) return ['description'];
  // Every structure of the body is part of a model (ADD-102).
  const derived: TabId[] = table.meshIds(node.id).length > 0 ? ['models'] : [];
  if (jointSurfacesOf(node).length > 0) derived.push('surfaces');
  if (hasSlices(node)) derived.push('slices');
  const heads = headsOf(node);
  if (heads.length > 0) derived.push('attachments');
  if (heads.some((head) => movingSlugs.has(stripSide(head.id)))) derived.push('motion');
  if (node.kind === 'muscle' && hasArteries(node.id)) derived.push('arteries');
  return getAvailableTabs({
    hasMeshes: node.kind !== 'system' && table.meshIds(node.id).length > 0,
    contentTabs: contentIndex.entries[contentKeyOf(node)]?.tabs,
    derivedTabs: derived,
  });
}

export interface Crumb {
  readonly id: string;
  readonly label: string;
}

/**
 * Path from the system down to the node. A region is named shortly and
 * without its side ("Lower Limb", INT-019); a bone, and the group that holds
 * it and its surfaces, are named in full, so that a bone inside a group of the
 * same name appears twice (research screenshot 12_02: "Femur (Left)", twice).
 */
export function breadcrumbOf(nodeId: string): Crumb[] {
  return table.path(nodeId).map((node) => ({
    id: node.id,
    label: node.shortName ?? node.name,
  }));
}

/** True for a system that is listed but has no structures yet. */
export function isPlanned(node: AnatomyNode): boolean {
  return table.require(node.systemId).status === 'planned';
}
