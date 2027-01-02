import { type AssetManifest, assetManifestSchema } from '@/domain/assets/manifest';

export interface ModelFile {
  readonly url: string;
  readonly sizeBytes: number;
  readonly level: number;
}

/** The system the view opens with. */
export const MODEL_SYSTEM_ID = 'system.skeletal';
/** Systems that are added to it when they are first shown (useLaterSystem.ts). */
export const MUSCULAR_SYSTEM_ID = 'system.muscular';
export const CARDIOVASCULAR_SYSTEM_ID = 'system.cardiovascular';
export const NERVOUS_SYSTEM_ID = 'system.nervous';

/**
 * Whether this device gets the lightest model only. It does when the quality
 * setting is "Low", or when the browser draws without a graphics chip. "High"
 * asks for the full model even then.
 *
 * Our design (not observed): the reference's settings were never opened.
 */
export function wantsLightModel(quality: 'auto' | 'low' | 'high', software: boolean): boolean {
  return quality === 'low' || (quality === 'auto' && software);
}

/** The file that is shown first, and a more detailed one to add when it has arrived. */
export interface ModelPlan {
  readonly first: ModelFile;
  readonly detail?: ModelFile;
}

/**
 * Chooses the levels of detail of one system from the asset manifest
 * (docs/ASSET_SPEC.md; level 0 is the most detailed).
 *
 * - A light device (quality "Low", or no graphics chip) gets the lightest level only.
 * - Every other device starts with the middle level, which is quick to
 *   download and to draw, and receives the full level afterwards. The view
 *   uses the full level only for structures that are large on screen.
 */
export function chooseLevels(
  manifest: AssetManifest,
  systemId: string,
  light: boolean,
  baseUrl: string,
): ModelPlan | null {
  const bundle = manifest.files.find((file) => file.systemId === systemId);
  if (!bundle) return null;
  const levels = [...bundle.lods]
    .sort((a, b) => a.level - b.level)
    .map((lod) => ({
      url: `${baseUrl}assets/${lod.file}`,
      sizeBytes: lod.sizeBytes,
      level: lod.level,
    }));
  const full = levels[0];
  const lightest = levels[levels.length - 1];
  if (!full || !lightest) return null;
  if (light) return { first: lightest };
  const first = levels[1] ?? full;
  return first === full ? { first } : { first, detail: full };
}

/** Reads the asset manifest and chooses the files; null when the system has no model files. */
export async function planModel(
  systemId: string,
  light: boolean,
  signal?: AbortSignal,
): Promise<ModelPlan | null> {
  const baseUrl = import.meta.env.BASE_URL;
  const response = await fetch(`${baseUrl}assets/manifest.json`, signal ? { signal } : {});
  if (!response.ok) {
    throw new Error(`The list of model files answered with status ${response.status}`);
  }
  const manifest = assetManifestSchema.parse(await response.json());
  return chooseLevels(manifest, systemId, light, baseUrl);
}
