import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { assertValidHierarchy } from '../src/domain/hierarchy/validate';
import { PATHS, readNodeContents, ROOT } from './files';
import {
  formatContentIndex,
  formatFacts,
  formatNodesFile,
  formatSupply,
  generateBoneTissue,
  generateCardiovascular,
  generateContentIndex,
  generateMuscleFacts,
  generateMuscleSupply,
  generateMuscular,
  generateNervous,
  generateSkeletal,
  generateSystems,
  generateVesselFacts,
} from './generate';

/**
 * Regenerates the hierarchy and the content index:
 *   content/hierarchy/systems.json   system roots and the system bar
 *   content/hierarchy/skeletal.json  every skeletal node
 *   content/hierarchy/muscular.json  every muscle and tendon
 *   content/hierarchy/cardiovascular.json  the heart, the arteries and the veins
 *   content/hierarchy/nervous.json  the brain, the spinal cord and the nerves
 *   content/hierarchy/bone-tissue.json  the detailed model "Bone Tissue"
 *   content/facts/muscular.json      Quick Facts of the muscles, in one file
 *   content/facts/cardiovascular.json  Quick Facts of the heart and the vessels
 *   content/supply/muscular.json     which arteries feed each muscle
 *   content/index.json               which tabs each content file switches on
 */
function main(): void {
  const contents = readNodeContents();
  const systems = generateSystems();
  const skeletal = generateSkeletal(contents);
  const muscular = generateMuscular();
  const cardiovascular = generateCardiovascular();
  const nervous = generateNervous();
  const boneTissue = generateBoneTissue();
  const muscleFacts = generateMuscleFacts();
  const vesselFacts = generateVesselFacts();
  assertValidHierarchy([
    ...systems.nodes,
    ...skeletal.nodes,
    ...muscular.nodes,
    ...cardiovascular.nodes,
    ...nervous.nodes,
    ...boneTissue.nodes,
  ]);

  const outputs: readonly (readonly [string, string])[] = [
    [PATHS.systems, formatNodesFile(systems)],
    [PATHS.skeletal, formatNodesFile(skeletal)],
    [PATHS.muscular, formatNodesFile(muscular)],
    [PATHS.cardiovascular, formatNodesFile(cardiovascular)],
    [PATHS.nervous, formatNodesFile(nervous)],
    [PATHS.boneTissue, formatNodesFile(boneTissue)],
    [PATHS.muscleFacts, formatFacts(muscleFacts)],
    [PATHS.vesselFacts, formatFacts(vesselFacts)],
    [PATHS.muscleSupply, formatSupply(generateMuscleSupply())],
    [
      PATHS.contentIndex,
      formatContentIndex(generateContentIndex(contents, [muscleFacts, vesselFacts])),
    ],
  ];
  for (const [path, text] of outputs) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, 'utf8');
    console.log(`wrote ${relative(ROOT, path)} (${(text.length / 1024).toFixed(1)} kB)`);
  }

  const count = (kind: string, nodes = skeletal.nodes): number =>
    nodes.filter((node) => node.kind === kind).length;
  console.log(
    `skeletal: ${skeletal.nodes.length} nodes - ${count('bone')} bones, ${count('tooth')} teeth, ` +
      `${count('cartilage')} cartilages, ${count('feature')} features, ${count('group')} groups, ` +
      `${count('part') + count('surface') + count('landmark')} regions`,
  );
  console.log(
    `muscular: ${muscular.nodes.length} nodes - ${count('muscle', muscular.nodes)} muscles, ` +
      `${count('tendon', muscular.nodes)} tendons, ${count('group', muscular.nodes)} groups`,
  );
  console.log(
    `cardiovascular: ${cardiovascular.nodes.length} nodes - ` +
      `${count('artery', cardiovascular.nodes)} arteries, ${count('vein', cardiovascular.nodes)} veins, ` +
      `${count('organ', cardiovascular.nodes)} parts of the heart`,
  );
  console.log(
    `nervous: ${nervous.nodes.length} nodes - ` +
      `${count('organ', nervous.nodes)} parts of the brain and the spinal cord, ` +
      `${count('nerve', nervous.nodes)} nerves`,
  );
}

main();
