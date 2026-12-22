import { z } from 'zod';
import { createNodeTable, type NodeTable } from './nodeTable';
import {
  type AnatomyNode,
  hierarchyFileSchema,
  type SystemBarEntry,
  systemsFileSchema,
} from './schema';
import { assertValidHierarchy } from './validate';

export interface Anatomy {
  readonly table: NodeTable;
  readonly systemBar: readonly SystemBarEntry[];
}

/**
 * Builds the node table from the raw JSON of `content/hierarchy/systems.json`
 * and of one file per system. Throws a readable error when a file does not
 * match the schema or the structural rules.
 */
export function loadAnatomy(rawSystems: unknown, rawSystemFiles: readonly unknown[]): Anatomy {
  const systems = systemsFileSchema.safeParse(rawSystems);
  if (!systems.success) {
    throw new Error(`systems.json is invalid:\n${z.prettifyError(systems.error)}`);
  }
  const nodes: AnatomyNode[] = [...systems.data.nodes];
  rawSystemFiles.forEach((raw, index) => {
    const parsed = hierarchyFileSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(`Hierarchy file #${index + 1} is invalid:\n${z.prettifyError(parsed.error)}`);
    }
    nodes.push(...parsed.data.nodes);
  });
  assertValidHierarchy(nodes);
  return { table: createNodeTable(nodes), systemBar: systems.data.systemBar };
}
