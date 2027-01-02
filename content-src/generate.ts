import { contentFromFacts, type FactsFile } from '../src/domain/content/facts';
import type { NodeContent, RegionEntry } from '../src/domain/content/schema';
import type { SupplyFile } from '../src/domain/content/supply';
import { type ContentIndex, tabsOfContent } from '../src/domain/content/tabs';
import type {
  AnatomyNode,
  HierarchyFile,
  NodeKind,
  SystemBarEntry,
  SystemsFile,
} from '../src/domain/hierarchy/schema';
import { contentKeyOf, SIDE_SUFFIX, stripSide } from '../src/domain/ids';
import { emitSystem, makeNode } from './dsl';
import { attach } from './muscular/attach';
import { FACTS } from './muscular/facts';
import { ARTERY_FACTS, HEART_FACTS, VEIN_FACTS } from './vascular/facts';
import { muscularSystem } from './muscular/muscles';
import { nervousSystem } from './nervous/nerves';
import { appendicularSkeleton } from './skeletal/appendicular';
import { axialSkeleton } from './skeletal/axial';
import { BONE_TISSUE_ID, boneTissueRoot, boneTissueSpecs } from './tissue';
import { ARTERIES_MISSING, BRANCHES_FROM, STEMS, SUPPLY_OF_TEXT } from './vascular/supply';
import { cardiovascularSystem } from './vascular/vessels';

const GENERATED_BY = 'pnpm content:build (content-src/build.ts) - do not edit by hand';

export const SKELETAL_SYSTEM_ID = 'system.skeletal';
export const MUSCULAR_SYSTEM_ID = 'system.muscular';
/** The Muscular button steps through seven layers, from the deepest to the surface (INT-156). */
const MUSCLE_LAYERS = 7;
export const CARDIOVASCULAR_SYSTEM_ID = 'system.cardiovascular';
/** Arterial and Venous read "Layer 5" at their top step (INT-051, screenshot 06_18). */
const VESSEL_LAYERS = 5;
export const NERVOUS_SYSTEM_ID = 'system.nervous';
/** "Nervous, Layer 5" can be read on the button in screenshots 06_18 and 14_34. */
const NERVE_LAYERS = 5;

const layers = (count: number): SystemBarEntry['layers'] =>
  Array.from({ length: count }, (_, depth) => ({ depth, label: `Layer ${depth + 1}` }));

/** The systems that have structures so far; the others are listed as planned. */
const AVAILABLE: ReadonlySet<string> = new Set([
  SKELETAL_SYSTEM_ID,
  MUSCULAR_SYSTEM_ID,
  CARDIOVASCULAR_SYSTEM_ID,
  NERVOUS_SYSTEM_ID,
]);

/** System roots, in tree order. */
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
    layers: layers(MUSCLE_LAYERS),
  },
  {
    id: 'bar.arterial',
    label: 'Arterial',
    systemId: 'system.cardiovascular',
    icon: 'arterial',
    layers: layers(VESSEL_LAYERS),
  },
  {
    id: 'bar.venous',
    label: 'Venous',
    systemId: 'system.cardiovascular',
    icon: 'venous',
    layers: layers(VESSEL_LAYERS),
  },
  {
    id: 'bar.lymphatic',
    label: 'Lymphatic',
    systemId: 'system.lymphoid',
    icon: 'lymphatic',
    layers: [],
  },
  {
    id: 'bar.nervous',
    label: 'Nervous',
    systemId: 'system.nervous',
    icon: 'nervous',
    layers: layers(NERVE_LAYERS),
  },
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
        status: AVAILABLE.has(id) ? 'available' : 'planned',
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

/** Every muscle and tendon, with the layer each of them belongs to. */
export function generateMuscular(): HierarchyFile {
  const nodes = emitSystem(MUSCULAR_SYSTEM_ID, muscularSystem);
  attach(nodes, generateSkeletal().nodes);
  return { schemaVersion: 1, generatedBy: GENERATED_BY, nodes };
}

/** The heart, every artery and every vein. */
export function generateCardiovascular(): HierarchyFile {
  return {
    schemaVersion: 1,
    generatedBy: GENERATED_BY,
    nodes: emitSystem(CARDIOVASCULAR_SYSTEM_ID, cardiovascularSystem),
  };
}

/** The brain, the spinal cord and the nerves. */
export function generateNervous(): HierarchyFile {
  return {
    schemaVersion: 1,
    generatedBy: GENERATED_BY,
    nodes: emitSystem(NERVOUS_SYSTEM_ID, nervousSystem),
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

/** The Quick Facts of every muscle and tendon, in one file (D-94). */
export function generateMuscleFacts(): FactsFile {
  const facts: FactsFile['facts'] = {};
  for (const node of generateMuscular().nodes) {
    if (node.kind !== 'muscle' && node.kind !== 'tendon') continue;
    const fact = FACTS[node.id.split('.')[1] ?? ''];
    if (!fact) throw new Error(`No facts are written for ${node.id}`);
    const [origin, insertion, action, innervation, arterialSupply] = fact;
    facts[contentKeyOf(node)] = {
      origin,
      insertion,
      action,
      ...(innervation ? { innervation } : {}),
      ...(arterialSupply ? { arterialSupply } : {}),
    };
  }
  return factsFile(facts);
}

function factsFile(facts: FactsFile['facts']): FactsFile {
  return {
    schemaVersion: 1,
    generatedBy: GENERATED_BY,
    sample: true,
    licence: {
      name: 'Sample content - replace before release',
      holder: 'AnatomyLab project',
      attribution: 'Placeholder text written for development.',
    },
    facts,
  };
}

/** The Quick Facts of the heart and of the vessels, in one file like those of the muscles (D-105). */
export function generateVesselFacts(): FactsFile {
  const facts: FactsFile['facts'] = {};
  for (const node of generateCardiovascular().nodes) {
    if (node.meshIds.length === 0) continue;
    const slug = node.id.split('.')[1] ?? '';
    const key = contentKeyOf(node);
    const heart = node.kind === 'organ' ? HEART_FACTS[slug] : undefined;
    const artery = node.kind === 'artery' ? ARTERY_FACTS[slug] : undefined;
    const vein = node.kind === 'vein' ? VEIN_FACTS[slug] : undefined;
    if (heart) {
      const [location, role] = heart;
      facts[key] = { location, role };
    } else if (artery) {
      const [arisesFrom, course, branches, supplies] = artery;
      facts[key] = { arisesFrom, course, ...(branches ? { branches } : {}), supplies };
    } else if (vein) {
      const [drains, course, tributaries, endsIn] = vein;
      facts[key] = { drains, course, ...(tributaries ? { tributaries } : {}), endsIn };
    } else throw new Error(`No facts are written for ${node.id}`);
  }
  return factsFile(facts);
}

/** Which arteries feed each muscle, from the words of its Quick Facts (F-53). */
export function generateMuscleSupply(): SupplyFile {
  const nodes = new Map(
    generateCardiovascular()
      .nodes.filter((node) => node.kind === 'artery')
      .map((node) => [stripSide(node.id), node.name.replace(/ \((?:Left|Right)\)$/, '')]),
  );
  const nodeOf = (slug: string): string => {
    const id = `artery.${slug}`;
    if (!nodes.has(id)) throw new Error(`The model has no artery "${slug}"`);
    return id;
  };
  const pathTo = (slug: string): string[] => {
    const from: string[] = [];
    for (let at = slug; !STEMS.has(at) || at === slug;) {
      const before = BRANCHES_FROM[at];
      if (!before) {
        if (!STEMS.has(at)) throw new Error(`Nothing says where "${at}" branches from`);
        break;
      }
      from.push(nodeOf(before));
      at = before;
    }
    return from;
  };
  const arteries: SupplyFile['arteries'] = {};
  const muscles: SupplyFile['muscles'] = {};
  for (const node of generateMuscular().nodes) {
    const text = node.kind === 'muscle' ? FACTS[node.id.split('.')[1] ?? '']?.[4] : undefined;
    if (!text) continue;
    const slugs = SUPPLY_OF_TEXT[text];
    if (!slugs) throw new Error(`${node.id}: nothing says which arteries "${text}" are`);
    muscles[stripSide(node.id)] = [...slugs];
    for (const slug of slugs) {
      const missing = ARTERIES_MISSING[slug];
      arteries[slug] ??= missing
        ? { name: missing, from: [] }
        : { name: nodes.get(nodeOf(slug)) ?? slug, node: nodeOf(slug), from: pathTo(slug) };
    }
  }
  return { schemaVersion: 1, generatedBy: GENERATED_BY, arteries, muscles };
}

export function formatSupply({ arteries, muscles, ...head }: SupplyFile): string {
  const lines = (entries: object): string =>
    Object.entries(entries)
      .map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
      .join(',\n');
  return (
    `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n` +
    `  "arteries": {\n${lines(arteries)}\n  },\n  "muscles": {\n${lines(muscles)}\n  }\n}\n`
  );
}

export function formatFacts(file: FactsFile): string {
  const { facts, ...head } = file;
  const lines = Object.entries(facts)
    .map(([key, fact]) => `    ${JSON.stringify(key)}: ${JSON.stringify(fact)}`)
    .join(',\n');
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "facts": {\n${lines}\n  }\n}\n`;
}

/** What the app must know of all content: of the files of single structures and of the facts of a system. */
export function generateContentIndex(
  ownFiles: readonly NodeContent[],
  factsFiles: readonly FactsFile[],
): ContentIndex {
  const own = new Set(ownFiles.map((content) => content.key));
  const contents = [...ownFiles];
  for (const facts of factsFiles) {
    for (const key of Object.keys(facts.facts)) {
      const content = own.has(key) ? undefined : contentFromFacts(facts, key);
      if (content) contents.push(content);
    }
  }
  const entries: ContentIndex['entries'] = {};
  for (const content of contents.sort((a, b) => a.key.localeCompare(b.key))) {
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
