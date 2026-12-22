import { z } from 'zod';
import { licenceSchema } from '../content/schema';

/**
 * public/assets/manifest.json lists every model file the app may load
 * (docs/ASSET_SPEC.md). `pnpm assets:check` validates it against the hierarchy.
 */

const relativeFileSchema = z
  .string()
  .regex(/^(?!\/)(?!.*\.\.)[\w./-]+\.(?:glb|ktx2)$/, 'Expected a relative path to a .glb or .ktx2');

export const assetLodSchema = z.strictObject({
  /** 0 is the full-detail model. */
  level: z.int().min(0).max(4),
  file: relativeFileSchema,
  sizeBytes: z.int().positive(),
  triangles: z.int().positive(),
});

export const assetFileSchema = z.strictObject({
  /** Stable name of the bundle, e.g. "skeletal-axial". */
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  systemId: z.string().min(1),
  /** Node IDs whose meshes this bundle contains. Mesh names equal node IDs. */
  nodeIds: z.array(z.string().min(1)).min(1),
  /**
   * Regions stored as named face sets instead of separate meshes:
   * region node ID -> name of the attribute or face set on the host mesh.
   */
  regions: z.record(z.string(), z.string().min(1)).optional(),
  lods: z.array(assetLodSchema).min(1),
  geometryCompression: z.enum(['meshopt', 'draco', 'none']),
  textureCompression: z.enum(['ktx2', 'none']),
  /** True for the bundle that must be available offline after the first visit. */
  core: z.boolean(),
  licence: licenceSchema,
});
export type AssetFile = z.infer<typeof assetFileSchema>;

export const assetManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  units: z.literal('metres'),
  upAxis: z.literal('Y'),
  /** The body faces +Z; +X is the body's left. */
  forwardAxis: z.literal('+Z'),
  files: z.array(assetFileSchema),
});
export type AssetManifest = z.infer<typeof assetManifestSchema>;
