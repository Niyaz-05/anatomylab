import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PATHS, readJson } from '../content-src/files';
import { hierarchyFileSchema, systemsFileSchema } from '../src/domain/hierarchy/schema';
import { checkAssets } from './lib/assetsCheck';

/**
 * pnpm assets:check
 * Validates public/assets/manifest.json and every model file it lists against
 * the hierarchy: naming, units, transforms, missing and extra IDs, budgets.
 */
function main(): void {
  const systems = systemsFileSchema.parse(readJson(PATHS.systems));
  const skeletal = hierarchyFileSchema.parse(readJson(PATHS.skeletal));
  const muscular = hierarchyFileSchema.parse(readJson(PATHS.muscular));
  const cardiovascular = hierarchyFileSchema.parse(readJson(PATHS.cardiovascular));
  const nervous = hierarchyFileSchema.parse(readJson(PATHS.nervous));
  const boneTissue = hierarchyFileSchema.parse(readJson(PATHS.boneTissue));
  const nodes = [
    ...systems.nodes,
    ...skeletal.nodes,
    ...muscular.nodes,
    ...cardiovascular.nodes,
    ...nervous.nodes,
    ...boneTissue.nodes,
  ];

  if (!existsSync(PATHS.assetManifest)) {
    console.error(`Missing ${PATHS.assetManifest}`);
    process.exit(1);
  }
  const assetsDir = dirname(PATHS.assetManifest);
  const issues = checkAssets(readJson(PATHS.assetManifest), nodes, (relativePath) => {
    const path = join(assetsDir, relativePath);
    return existsSync(path) ? new Uint8Array(readFileSync(path)) : undefined;
  });

  for (const issue of issues) {
    const line = `${issue.level.toUpperCase().padEnd(7)} ${issue.message}`;
    if (issue.level === 'error') console.error(line);
    else console.log(line);
  }
  const errors = issues.filter((issue) => issue.level === 'error').length;
  const warnings = issues.filter((issue) => issue.level === 'warning').length;
  console.log(`assets:check finished with ${errors} error(s) and ${warnings} warning(s).`);
  if (errors > 0) process.exit(1);
}

main();
