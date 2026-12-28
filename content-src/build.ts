import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { assertValidHierarchy } from '../src/domain/hierarchy/validate';
import { PATHS, readNodeContents, ROOT } from './files';
import {
  formatContentIndex,
  formatNodesFile,
  generateBoneTissue,
  generateContentIndex,
  generateSkeletal,
  generateSystems,
} from './generate';

/**
 * Regenerates the hierarchy and the content index:
 *   content/hierarchy/systems.json   system roots and the system bar
 *   content/hierarchy/skeletal.json  every skeletal node
 *   content/hierarchy/bone-tissue.json  the detailed model "Bone Tissue"
 *   content/index.json               which tabs each content file switches on
 */
function main(): void {
  const contents = readNodeContents();
  const systems = generateSystems();
  const skeletal = generateSkeletal(contents);
  const boneTissue = generateBoneTissue();
  assertValidHierarchy([...systems.nodes, ...skeletal.nodes, ...boneTissue.nodes]);

  const outputs: readonly (readonly [string, string])[] = [
    [PATHS.systems, formatNodesFile(systems)],
    [PATHS.skeletal, formatNodesFile(skeletal)],
    [PATHS.boneTissue, formatNodesFile(boneTissue)],
    [PATHS.contentIndex, formatContentIndex(generateContentIndex(contents))],
  ];
  for (const [path, text] of outputs) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, 'utf8');
    console.log(`wrote ${relative(ROOT, path)} (${(text.length / 1024).toFixed(1)} kB)`);
  }

  const count = (kind: string): number =>
    skeletal.nodes.filter((node) => node.kind === kind).length;
  console.log(
    `skeletal: ${skeletal.nodes.length} nodes - ${count('bone')} bones, ${count('tooth')} teeth, ` +
      `${count('cartilage')} cartilages, ${count('feature')} features, ${count('group')} groups, ` +
      `${count('part') + count('surface') + count('landmark')} regions`,
  );
}

main();
