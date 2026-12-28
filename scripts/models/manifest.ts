import { existsSync } from 'node:fs';
import { PATHS, readJson } from '../../content-src/files';
import { type AssetFile, assetManifestSchema } from '../../src/domain/assets/manifest';

/** What the asset manifest lists besides one bundle: each build writes its own and keeps the rest. */
export function otherFiles(id: string): readonly AssetFile[] {
  if (!existsSync(PATHS.assetManifest)) return [];
  const { files } = assetManifestSchema.parse(readJson(PATHS.assetManifest));
  return files.filter((file) => file.id !== id);
}
