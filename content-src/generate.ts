import type { NodeContent, RegionEntry } from '../src/domain/content/schema';
import { type ContentIndex, tabsOfContent } from '../src/domain/content/tabs';
import type {
  AnatomyNode,
  HierarchyFile,
  NodeKind,
  SystemBarEntry,
  SystemsFile,
} from '../src/domain/hierarchy/schema';
import { SIDE_SUFFIX, stripSide } from '../src/domain/ids';
import { emitSystem, makeNode } from './dsl';
import { appendicularSkeleton } from './skeletal/appendicular';
import { axialSkeleton } from './skeletal/axial';
import { BONE_TISSUE_ID, boneTissueRoot, boneTissueSpecs } from './tissue';

const GENERATED_BY = 'pnpm content:build (content-src/build.ts) - do not edit by hand';

export const SKELETAL_SYSTEM_ID = 'system.skeletal';

/** System roots, in tree order. Only the skeletal system has structures so far. */
const SYSTEMS: readonly (readonly [slug: string, name: string, latin: string | undefined])[] = [
  ['skeletal', 'Skeletal System', 'Systema skeletale'],
  ['connective-tissue', 'Connective Tissue', undefined],
  ['muscular', 'Muscular System', 'Systema musculare'],
  ['cardiovascular', 'Cardiovascular System', 'Systema cardiovasculare'],
  ['lymphoid', 'Lymphoid System', 'Systema lymphoideum'],
  ['nervous', 'Nervous System', 'Systema nervosum'],
  ['respiratory', 'Respiratory System', 'Systema respiratorium'],
  ['digestive', 'Digestive System', 'Systema digestorium'],
  ['endocrine-glands', 'Endocrine Glands', 'Glandulae endocrinae'],
  ['urogenital', 'Urogenital System', 'Systema urogenitale'],
  ['integumentary', 'Integumentary System', 'Integumentum commune'],
];

/**
 * Buttons of the system bar. The research shows twelve buttons for eleven tree
 * roots: arteries and veins share the cardiovascular root.
 */
const SYSTEM_BAR: readonly SystemBarEntry[] = [
  {
    id: 'bar.skeletal',
    label: 'Skeletal',
    systemId: 'system.skeletal',
    icon: 'skeletal',
    layers: [{ depth: 0, label: 'Bone' }],
  },
  {
    id: 'bar.connective',
    label: 'Connective T.',
    systemId: 'system.connective-tissue',
    icon: 'connective',
    layers: [],
  },
  {
    id: 'bar.muscular',
    label: 'Muscular',
    systemId: 'system.muscular',
    icon: 'muscular',
    layers: [],
  },
  {
    id: 'bar.arterial',
    label: 'Arterial',
    systemId: 'system.cardiovascular',
    icon: 'arterial',
    layers: [],
  },
  {
    id: 'bar.venous',
    label: 'Venous',
    systemId: 'system.cardiovascular',
    icon: 'venous',
    layers: [],
  },
  {
    id: 'bar.lymphatic',
    label: 'Lymphatic',
    systemId: 'system.lymphoid',
    icon: 'lymphatic',
    layers: [],
  },
  { id: 'bar.nervous', label: 'Nervous', systemId: 'system.nervous', icon: 'nervous', layers: [] },
  {
    id: 'bar.respiratory',
    label: 'Respiratory',
    systemId: 'system.respiratory',
    icon: 'respiratory',
    layers: [],
  },
  {
    id: 'bar.digestive',
    label: 'Digestive',
    systemId: 'system.digestive',
    icon: 'digestive',
    layers: [],
  },
  {
    id: 'bar.endocrine',
    label: 'Endocrine',
    systemId: 'system.endocrine-glands',
    icon: 'endocrine',
    layers: [],
  },
  {
    id: 'bar.urogenital',
    label: 'Urogenital',
    systemId: 'system.urogenital',
    icon: 'urogenital',
    layers: [],
  },
  {
    id: 'bar.integumentary',
    label: 'Integumentary',
    systemId: 'system.integumentary',
    icon: 'integumentary',
    layers: [],
  },
];

export function generateSystems(): SystemsFile {
  return {
    schemaVersion: 1,
    generatedBy: GENERATED_BY,
    nodes: SYSTEMS.map(([slug, name, latin]) => {
      const id = `system.${slug}`;
      return makeNode({
        id,
        parentId: null,
        kind: 'system',
        name,
        latinName: latin,
        side: 'none',
        systemId: id,
        status: id === SKELETAL_SYSTEM_ID ? 'available' : 'planned',
      });
    }),
    systemBar: [...SYSTEM_BAR],
  };
}

const REGION_LISTS: readonly (readonly [NodeKind, 'parts' | 'surfaces' | 'landmarks'])[] = [
  ['part', 'parts'],
  ['surface', 'surfaces'],
  ['landmark', 'landmarks'],
];

/**
 * Region nodes (parts, surfaces, landmarks) come from the content files: each
 * entry becomes one node under every structure that reads that content, so a
 * paired bone gets a left and a right copy.
 */
function regionNodes(
  structures: readonly AnatomyNode[],
  contents: readonly NodeContent[],
): AnatomyNode[] {
  const out: AnatomyNode[] = [];
  for (const content of contents) {
    const owners = structures.filter((node) => stripSide(node.id) === content.key);
    const hasRegions = REGION_LISTS.some(([, list]) => content[list].length > 0);
    if (!hasRegions) continue;
    if (owners.length === 0) {
      throw new Error(`Content "${content.key}" lists regions but no structure uses it`);
    }
    const slug = content.key.split('.').slice(1).join('.');
    if (slug.includes('.')) {
      throw new Error(`Content "${content.key}": regions are supported for bones and teeth only`);
    }
    for (const owner of owners) {
      for (const [kind, list] of REGION_LISTS) {
        for (const entry of content[list] as readonly RegionEntry[]) {
          out.push(
            makeNode({
              id: `${kind}.${slug}.${entry.key}${SIDE_SUFFIX[owner.side]}`,
              parentId: owner.id,
              kind,
              name: entry.name,
              latinName: entry.latinName,
              side: owner.side,
              systemId: owner.systemId,
              sample: content.sample,
            }),
          );
        }
      }
    }
  }
  return out;
}

export function generateSkeletal(contents: readonly NodeContent[] = []): HierarchyFile {
  const structures = emitSystem(SKELETAL_SYSTEM_ID, [axialSkeleton, appendicularSkeleton]);
  return {
    schemaVersion: 1,
    generatedBy: GENERATED_BY,
    nodes: [...structures, ...regionNodes(structures, contents)],
  };
}

/** The hierarchy of the detailed model "Bone Tissue": a root of its own and what is below it. */
export function generateBoneTissue(): HierarchyFile {
  return {
    schemaVersion: 1,
    generatedBy: GENERATED_BY,
    nodes: [boneTissueRoot, ...emitSystem(BONE_TISSUE_ID, boneTissueSpecs)],
  };
}

export function generateContentIndex(contents: readonly NodeContent[]): ContentIndex {
  const entries: ContentIndex['entries'] = {};
  for (const content of [...contents].sort((a, b) => a.key.localeCompare(b.key))) {
    entries[content.key] = { tabs: tabsOfContent(content), sample: content.sample === true };
  }
  return { schemaVersion: 1, generatedBy: GENERATED_BY, entries };
}

/** One node per line: small files and readable diffs. */
export function formatNodesFile(file: HierarchyFile | SystemsFile): string {
  const lines = file.nodes.map((node) => `    ${JSON.stringify(node)}`).join(',\n');
  let text = `{\n  "schemaVersion": ${file.schemaVersion},\n  "generatedBy": ${JSON.stringify(file.generatedBy)},\n  "nodes": [\n${lines}\n  ]`;
  if ('systemBar' in file) {
    const bar = file.systemBar.map((entry) => `    ${JSON.stringify(entry)}`).join(',\n');
    text += `,\n  "systemBar": [\n${bar}\n  ]`;
  }
  return `${text}\n}\n`;
}

export function formatContentIndex(index: ContentIndex): string {
  const lines = Object.entries(index.entries)
    .map(([key, entry]) => `    ${JSON.stringify(key)}: ${JSON.stringify(entry)}`)
    .join(',\n');
  return `{\n  "schemaVersion": ${index.schemaVersion},\n  "generatedBy": ${JSON.stringify(index.generatedBy)},\n  "entries": {\n${lines}\n  }\n}\n`;
}
