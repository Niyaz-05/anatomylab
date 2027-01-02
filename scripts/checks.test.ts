import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PATHS, readJson, ROOT } from '../content-src/files';
import {
  type AnatomyNode,
  hierarchyFileSchema,
  systemsFileSchema,
} from '../src/domain/hierarchy/schema';
import { BUDGET, checkAssets, type CheckIssue } from './lib/assetsCheck';
import { checkContent } from './lib/contentCheck';
import { buildGlb, type GltfJson, summarizeGlb } from './lib/glb';

const nodes: AnatomyNode[] = [
  ...systemsFileSchema.parse(readJson(PATHS.systems)).nodes,
  ...hierarchyFileSchema.parse(readJson(PATHS.skeletal)).nodes,
  ...hierarchyFileSchema.parse(readJson(PATHS.muscular)).nodes,
  ...hierarchyFileSchema.parse(readJson(PATHS.cardiovascular)).nodes,
  ...hierarchyFileSchema.parse(readJson(PATHS.nervous)).nodes,
  ...hierarchyFileSchema.parse(readJson(PATHS.boneTissue)).nodes,
];
const errors = (issues: CheckIssue[]): string[] =>
  issues.filter((issue) => issue.level === 'error').map((issue) => issue.message);

describe('content:check', () => {
  it('finds no problem in the committed content', () => {
    expect(errors(checkContent())).toEqual([]);
  });
});

describe('the pictures of the models, the screens and the quizzes', () => {
  it('are there for each of them, the whole body included', () => {
    // Made by `pnpm pictures`; the names are those of modelPicture, screenPicture and quizPicture.
    const names = (folder: string): string[] =>
      readdirSync(join(ROOT, 'content', folder)).map((file) =>
        (readJson(join(ROOT, 'content', folder, file)) as { id: string }).id
          .replace('model.', '')
          .replace('screen.', 'screen-')
          .replace('quiz.', 'quiz-'),
      );
    const wanted = ['body', ...names('models'), ...names('screens'), ...names('quizzes')].map(
      (name) => `${name}.jpg`,
    );
    expect(readdirSync(join(ROOT, 'public', 'pictures')).sort()).toEqual(wanted.sort());
  });
});

/** A .glb holding one named mesh per ID, each a quad standing between y = 0 and `height`. */
function glb(
  ids: readonly string[],
  options: { height?: number; translate?: boolean } = {},
): Uint8Array {
  const height = options.height ?? 1.7;
  const json: GltfJson = {
    asset: { version: '2.0' },
    nodes: ids.map((name, index) => ({
      name,
      mesh: index,
      ...(options.translate ? { translation: [0, 1, 0] } : {}),
    })),
    meshes: ids.map(() => ({ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] })),
    accessors: [{ count: 4, min: [-0.2, 0, -0.1], max: [0.2, height, 0.1] }, { count: 6 }],
  };
  return buildGlb(json);
}

function manifest(
  ids: readonly string[],
  bytes: Uint8Array,
  extra: Record<string, unknown> = {},
): unknown {
  return {
    schemaVersion: 1,
    units: 'metres',
    upAxis: 'Y',
    forwardAxis: '+Z',
    files: [
      {
        id: 'skeletal-test',
        systemId: 'system.skeletal',
        nodeIds: ids,
        lods: [
          {
            level: 0,
            file: 'skeletal/test.glb',
            sizeBytes: bytes.byteLength,
            triangles: ids.length * 2,
          },
        ],
        geometryCompression: 'none',
        textureCompression: 'none',
        core: true,
        licence: { name: 'Test licence', holder: 'Tester' },
        ...extra,
      },
    ],
  };
}

const requiredIds = nodes
  .filter(
    (node) =>
      node.systemId === 'system.skeletal' &&
      (node.kind === 'bone' || node.kind === 'tooth' || node.kind === 'cartilage'),
  )
  .map((node) => node.id);

describe('assets:check', () => {
  it('reads mesh names, triangle counts and bounds from a .glb', () => {
    const summary = summarizeGlb(glb(['bone.femur.left', 'bone.femur.right']));
    expect(summary.version).toBe('2.0');
    expect(summary.meshes.map((mesh) => mesh.name)).toEqual([
      'bone.femur.left',
      'bone.femur.right',
    ]);
    expect(summary.meshes[0]).toMatchObject({
      triangles: 2,
      identityTransform: true,
      max: [0.2, 1.7, 0.1],
    });
    expect(() => summarizeGlb(new Uint8Array(32))).toThrow(/Not a binary glTF/);
  });

  it('accepts a manifest without model files: the app then draws its stand-in shapes', () => {
    const empty = { schemaVersion: 1, units: 'metres', upAxis: 'Y', forwardAxis: '+Z', files: [] };
    const issues = checkAssets(empty, nodes, () => undefined);
    expect(errors(issues)).toEqual([]);
    expect(issues[0]?.level).toBe('info');
  });

  it('finds no problem in the model files that ship with the repository', () => {
    const issues = checkAssets(readJson(PATHS.assetManifest), nodes, (file) => {
      const path = join(PATHS.assetManifest, '..', file);
      return existsSync(path) ? new Uint8Array(readFileSync(path)) : undefined;
    });
    expect(issues.filter((issue) => issue.level !== 'info')).toEqual([]);
  });

  it('accepts a complete bundle and only warns about optional facet meshes', () => {
    const bytes = glb(requiredIds);
    const issues = checkAssets(manifest(requiredIds, bytes), nodes, () => bytes);
    expect(errors(issues)).toEqual([]);
    expect(
      issues.some((issue) => issue.level === 'warning' && issue.message.includes('feature mesh')),
    ).toBe(true);
  });

  it('reports missing bones, unknown names and names that are not listed', () => {
    const some = requiredIds.slice(0, 5);
    const bytes = glb([...some, 'Cube.001']);
    const found = errors(checkAssets(manifest(some, bytes), nodes, () => bytes));
    expect(found.some((message) => message.includes('"Cube.001" is not listed'))).toBe(true);
    expect(found.some((message) => message.startsWith('No mesh for:'))).toBe(true);

    const unknown = errors(checkAssets(manifest(['bone.not-a-bone'], bytes), nodes, () => bytes));
    expect(unknown.some((message) => message.includes('is not in the hierarchy'))).toBe(true);
  });

  it('reports wrong units, unapplied transforms and missing files', () => {
    const centimetres = glb(requiredIds, { height: 170 });
    expect(
      errors(checkAssets(manifest(requiredIds, centimetres), nodes, () => centimetres)).some(
        (message) => message.includes('expected metres'),
      ),
    ).toBe(true);

    const moved = glb(requiredIds, { translate: true });
    expect(
      errors(checkAssets(manifest(requiredIds, moved), nodes, () => moved)).some((message) =>
        message.includes('apply all transforms'),
      ),
    ).toBe(true);

    const bytes = glb(requiredIds);
    expect(
      errors(checkAssets(manifest(requiredIds, bytes), nodes, () => undefined)).some((message) =>
        message.includes('does not exist'),
      ),
    ).toBe(true);
  });

  it('enforces the size and triangle budgets and the manifest schema', () => {
    expect(BUDGET.lod0Triangles).toBe(1_500_000);
    const bytes = glb(requiredIds);
    const wrongSize = manifest(requiredIds, new Uint8Array(3));
    expect(
      errors(checkAssets(wrongSize, nodes, () => bytes)).some((m) => m.includes('manifest says 3')),
    ).toBe(true);
    expect(errors(checkAssets({ files: [] }, nodes, () => undefined))[0]).toMatch(
      /does not match the schema/,
    );
  });
});

/** Product identity: the names of the reference product must never ship. */
describe('identity', () => {
  const FORBIDDEN = /complete\s*anatomy|3d4medical|elsevier/i;
  const TEXT = new Set([
    '.ts',
    '.tsx',
    '.css',
    '.html',
    '.json',
    '.svg',
    '.vtt',
    '.webmanifest',
    '.js',
  ]);

  function* walk(directory: string): Generator<string> {
    for (const name of readdirSync(directory)) {
      const path = join(directory, name);
      if (statSync(path).isDirectory()) yield* walk(path);
      else if (TEXT.has(extname(name))) yield path;
    }
  }

  it('keeps the reference product names out of code, content and metadata', () => {
    const offenders: string[] = [];
    const roots = ['src', 'content', 'content-src', 'public', 'e2e'].map((name) =>
      join(ROOT, name),
    );
    for (const path of [...roots.flatMap((root) => [...walk(root)]), join(ROOT, 'index.html')]) {
      // This file names the forbidden words in order to search for them.
      if (path.endsWith('checks.test.ts')) continue;
      if (FORBIDDEN.test(readFileSync(path, 'utf8'))) offenders.push(path);
    }
    expect(offenders).toEqual([]);
  });
});
