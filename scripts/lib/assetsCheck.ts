import { z } from 'zod';
import { assetManifestSchema } from '../../src/domain/assets/manifest';
import { type AnatomyNode, STRUCTURE_KINDS } from '../../src/domain/hierarchy/schema';
import { summarizeGlb } from './glb';

export interface CheckIssue {
  level: 'error' | 'warning' | 'info';
  message: string;
}

/** Budgets from the project brief (section 7) and docs/ASSET_SPEC.md. */
export const BUDGET = {
  lod0Triangles: 1_500_000,
  coreBytes: 30 * 1024 * 1024,
  /** A standing adult is between these heights in metres; anything else is a unit mistake. */
  minBodyHeight: 1.3,
  maxBodyHeight: 2.2,
} as const;

/**
 * Validates the asset manifest and the model files it lists against the
 * hierarchy. `readFile` returns the bytes of a file under public/assets, or
 * undefined when it does not exist; passing it in keeps this function testable.
 */
export function checkAssets(
  rawManifest: unknown,
  nodes: readonly AnatomyNode[],
  readFile: (relativePath: string) => Uint8Array | undefined,
): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const add = (level: CheckIssue['level'], message: string): void => {
    issues.push({ level, message });
  };

  const parsed = assetManifestSchema.safeParse(rawManifest);
  if (!parsed.success) {
    add('error', `manifest.json does not match the schema:\n${z.prettifyError(parsed.error)}`);
    return issues;
  }
  const manifest = parsed.data;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const structures = nodes.filter((node) => STRUCTURE_KINDS.has(node.kind));

  if (manifest.files.length === 0) {
    add(
      'info',
      `No model files are listed. The app renders ${structures.length} structures as procedural placeholders.`,
    );
    return issues;
  }

  const owner = new Map<string, string>();
  const coveredSystems = new Set<string>();
  // The largest model: only one is ever in view (a detailed model stands alone).
  let lod0Triangles = 0;
  let coreBytes = 0;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const file of manifest.files) {
    coveredSystems.add(file.systemId);
    if (!byId.has(file.systemId)) add('error', `${file.id}: unknown systemId ${file.systemId}`);

    for (const nodeId of file.nodeIds) {
      const node = byId.get(nodeId);
      if (!node) add('error', `${file.id}: node ${nodeId} is not in the hierarchy`);
      else if (!STRUCTURE_KINDS.has(node.kind)) {
        add('error', `${file.id}: ${nodeId} is a ${node.kind}; only structures own meshes`);
      }
      const previous = owner.get(nodeId);
      if (previous) add('error', `${nodeId} is listed in both ${previous} and ${file.id}`);
      owner.set(nodeId, file.id);
    }
    for (const regionId of Object.keys(file.regions ?? {})) {
      if (!byId.has(regionId))
        add('error', `${file.id}: region ${regionId} is not in the hierarchy`);
    }

    const levels = file.lods.map((lod) => lod.level);
    if (!levels.includes(0)) add('error', `${file.id}: LOD 0 is missing`);
    if (new Set(levels).size !== levels.length) add('error', `${file.id}: duplicate LOD level`);

    for (const lod of file.lods) {
      const bytes = readFile(lod.file);
      if (!bytes) {
        add('error', `${file.id}: file ${lod.file} does not exist`);
        continue;
      }
      if (bytes.byteLength !== lod.sizeBytes) {
        add(
          'error',
          `${file.id}: ${lod.file} is ${bytes.byteLength} bytes, manifest says ${lod.sizeBytes}`,
        );
      }
      if (lod.level === 0 && file.core) coreBytes += bytes.byteLength;

      let summary;
      try {
        summary = summarizeGlb(bytes);
      } catch (error) {
        add('error', `${file.id}: ${lod.file} cannot be read: ${String(error)}`);
        continue;
      }
      if (summary.version !== '2.0')
        add('error', `${lod.file}: glTF version is ${summary.version}`);
      if (summary.unnamedMeshNodes > 0) {
        add('error', `${lod.file}: ${summary.unnamedMeshNodes} mesh node(s) have no name`);
      }

      const expected = new Set(file.nodeIds);
      const found = new Set<string>();
      let triangles = 0;
      for (const mesh of summary.meshes) {
        triangles += mesh.triangles;
        if (found.has(mesh.name)) add('error', `${lod.file}: mesh name ${mesh.name} is used twice`);
        found.add(mesh.name);
        if (!expected.has(mesh.name)) {
          add(
            'error',
            `${lod.file}: mesh "${mesh.name}" is not listed in nodeIds (names must equal node IDs)`,
          );
        }
        if (!mesh.identityTransform) {
          add(
            'error',
            `${lod.file}: mesh "${mesh.name}" has a transform; apply all transforms before export`,
          );
        }
        // The size of the body; a detailed model is larger than life and stands where it likes.
        if (lod.level === 0 && file.core && mesh.min && mesh.max) {
          minY = Math.min(minY, mesh.min[1]);
          maxY = Math.max(maxY, mesh.max[1]);
        }
      }
      for (const nodeId of expected) {
        if (!found.has(nodeId)) add('error', `${lod.file}: mesh for ${nodeId} is missing`);
      }
      if (triangles !== lod.triangles) {
        add('warning', `${lod.file}: ${triangles} triangles found, manifest says ${lod.triangles}`);
      }
      if (lod.level === 0)
        lod0Triangles = file.core ? lod0Triangles + triangles : Math.max(lod0Triangles, triangles);

      const usesMeshopt = summary.extensionsUsed.some((name) => name.includes('meshopt'));
      const usesDraco = summary.extensionsUsed.includes('KHR_draco_mesh_compression');
      const declared = file.geometryCompression;
      if ((declared === 'meshopt') !== usesMeshopt || (declared === 'draco') !== usesDraco) {
        add(
          'warning',
          `${lod.file}: geometry compression does not match the manifest (${declared})`,
        );
      }
      const usesKtx2 = summary.extensionsUsed.includes('KHR_texture_basisu');
      if ((file.textureCompression === 'ktx2') !== usesKtx2) {
        add(
          'warning',
          `${lod.file}: texture compression does not match the manifest (${file.textureCompression})`,
        );
      }
    }
  }

  // Coverage: inside a system that has models, bones must exist; articular
  // surface features are optional and fall back to placeholders.
  const missingRequired: string[] = [];
  let missingOptional = 0;
  for (const node of structures) {
    if (!coveredSystems.has(node.systemId) || owner.has(node.id)) continue;
    if (node.kind === 'feature') missingOptional += 1;
    else missingRequired.push(node.id);
  }
  if (missingRequired.length > 0) {
    const shown = missingRequired.slice(0, 12).join(', ');
    const more = missingRequired.length > 12 ? `, ... (${missingRequired.length} in total)` : '';
    add('error', `No mesh for: ${shown}${more}`);
  }
  if (missingOptional > 0) {
    add(
      'warning',
      `${missingOptional} feature mesh(es) are missing; placeholders will be shown for them`,
    );
  }

  if (lod0Triangles > BUDGET.lod0Triangles) {
    add('error', `LOD 0 has ${lod0Triangles} triangles; the budget is ${BUDGET.lod0Triangles}`);
  }
  if (coreBytes > BUDGET.coreBytes) {
    add('warning', `Core bundles are ${(coreBytes / 1048576).toFixed(1)} MB; the target is 30 MB`);
  }
  if (Number.isFinite(minY) && Number.isFinite(maxY)) {
    const height = maxY - minY;
    const fullBody = manifest.files.some((file) => file.core);
    if (fullBody && (height < BUDGET.minBodyHeight || height > BUDGET.maxBodyHeight)) {
      add(
        'error',
        `Model height is ${height.toFixed(3)} units; expected metres (about 1.7). Check the export scale`,
      );
    }
    if (Math.abs(minY) > 0.05) {
      add(
        'warning',
        `Lowest point is at y = ${minY.toFixed(3)}; the origin should be on the floor between the feet`,
      );
    }
  }

  return issues;
}
