import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { PATHS, readJson, ROOT } from '../../content-src/files';
import { ATTACHMENTS, type Attachment, endOf } from '../../content-src/muscular/attachments';
import { assetManifestSchema } from '../../src/domain/assets/manifest';
import { BP3D, loadPartFiles } from './bodyparts3d';
import { loadLevels, saveLevels } from './cache';
import { type Ends, fibresOf, ringFibres } from './fibres';
import { bakeLight } from './light';
import { otherFiles } from './manifest';
import {
  bendOf,
  boundsOf,
  centreOf,
  computeNormals,
  diagonalOf,
  fromBodyParts3d,
  parseObj,
  pieceOfVertex,
  selectFaces,
  simplifierReady,
  simplify,
  subMesh,
  translate,
  type TriMesh,
  triangleCount,
  vertexCount,
  weld,
  withoutFragments,
} from './mesh';
import { type MuscleSource, muscleSources } from './muscleSources';
import { writeGlb } from './writeGlb';

/**
 * pnpm models:muscles
 *
 * Builds the muscles and tendons from the BodyParts3D files, onto the finished
 * skeleton (run `pnpm models:build` first). Three steps:
 *
 * 1. Each part on its own: read, moved to where our skeleton stands, thinned to
 *    a tenth of a millimetre, and given its fibres (fibres.ts). The result of
 *    every part is kept on disk, so a change of one line of the table of
 *    attachments repeats that one part only.
 * 2. All together: three levels of detail, and the light. A muscle is shaded by
 *    the bones and by the muscles of its own layer and of the deeper ones,
 *    because the layers above it may be off while it is shown (D-92).
 * 3. The files and the entry in public/assets/manifest.json.
 *
 * `--shard 0/2` does the first step for every second part only, so that two
 * processes can share it; `--parts biceps,deltoid` for a few parts, to look at
 * them. Both stop after step 1.
 */

/** Triangles per level of detail. */
const BUDGET = [900_000, 330_000, 95_000] as const;
/** How far the thinned mesh of step 1 may lie from the source (metres). */
const FINE = 0.00008;
const LIGHT = {
  rays: 32,
  selfReach: 0.03,
  sceneReach: 0.07,
  enclosureReach: 0.3,
  creaseReach: 0.004,
} as const;
/** Change it when the code of step 1 changes: the parts on disk are then made again. */
const VERSION = 2;
/** A tendon at least this long (share of the fibre) ends in a point, unless it is a sheet. */
const TIP_FROM = 0.25;
/** Muscles that end in a broad sheet however long it is. */
const SHEETS: ReadonlySet<string> = new Set([
  'latissimus-dorsi',
  'external-oblique',
  'internal-oblique',
  'transversus-abdominis',
  'diaphragm',
  'serratus-posterior-superior',
  'serratus-posterior-inferior',
  'iliocostalis-lumborum',
  'longissimus-thoracis',
  'semimembranosus',
]);
/** Muscles whose fibres run round an opening. */
const RINGS: Readonly<Record<string, 'y' | 'z'>> = {
  'orbicularis-oris': 'z',
  'orbital-part-of-orbicularis-oculi': 'z',
  'palpebral-part-of-orbicularis-oculi': 'z',
  'external-anal-sphincter': 'y',
};

const CACHE = join(ROOT, BP3D.dir, 'cache', 'muscles');
const OUT_DIR = join(ROOT, 'public', 'assets', 'muscular');
const REPORT = join(ROOT, 'docs', 'measurements', 'muscle-build.json');

const LICENCE = {
  name: 'Creative Commons Attribution 4.0 International',
  holder: 'The Database Center for Life Science (DBCLS)',
  spdx: 'CC-BY-4.0',
  url: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
  attribution:
    'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. ' +
    `Built from release ${BP3D.release} (polygon reduction ${BP3D.reduction}). ` +
    'Changed for this app: converted, loose fragments left out and simplified; ' +
    'parts that hold both sides separated into left and right; ' +
    'the course of the fibres and the length of the tendons are estimates that are not part of BodyParts3D.',
};

const log = (message: string): void => {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`);
};

// --- The skeleton the muscles are put on -----------------------------------------

/** The meshes of a level of the finished skeleton, by mesh ID. */
async function readSkeleton(level: number): Promise<Map<string, TriMesh>> {
  const manifest = assetManifestSchema.parse(readJson(PATHS.assetManifest));
  const file = manifest.files
    .find(({ id }) => id === 'skeletal')
    ?.lods.find((lod) => lod.level === level)?.file;
  if (!file) throw new Error('No skeleton in the manifest. Run "pnpm models:build" first.');
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.read(join(ROOT, 'public', 'assets', file));
  const meshes = new Map<string, TriMesh>();
  for (const node of document.getRoot().listNodes()) {
    const primitive = node.getMesh()?.listPrimitives()[0];
    const positions = primitive?.getAttribute('POSITION')?.getArray();
    const indices = primitive?.getIndices()?.getArray();
    if (!positions || !indices) continue;
    meshes.set(node.getName(), {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
    });
  }
  return meshes;
}

const readPart = (file: string): TriMesh =>
  fromBodyParts3d(parseObj(readFileSync(join(BP3D.objDir, `${file}.obj`), 'utf8')));

/**
 * How far the skeleton was moved when it was stood on the origin (build.ts,
 * step 2). Read off one foot bone per side and checked against a bone far away
 * from them, so that muscles and bones are sure to share one place.
 */
function shiftOf(
  skeleton: ReadonlyMap<string, TriMesh>,
  files: ReadonlyMap<string, string>,
): [number, number, number] {
  const shiftBy = (meshId: string, part: string): [number, number, number] => {
    const built = skeleton.get(meshId);
    const file = files.get(part);
    if (!built || !file) throw new Error(`Cannot compare ${meshId} with "${part}"`);
    const a = centreOf(boundsOf(built));
    const b = centreOf(boundsOf(readPart(file)));
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  };
  const shifts = [
    shiftBy('bone.calcaneus.left', 'left calcaneus'),
    shiftBy('bone.calcaneus.right', 'right calcaneus'),
    shiftBy('bone.humerus.left', 'left humerus'),
    shiftBy('bone.mandible', 'mandible'),
  ];
  const mean = [0, 1, 2].map((k) => shifts.reduce((sum, s) => sum + (s[k] ?? 0), 0) / 4);
  for (const shift of shifts) {
    const off = Math.hypot(...shift.map((value, k) => value - (mean[k] ?? 0)));
    // The two are not the same mesh: the built one is smoothed and thinned.
    if (off > 0.0006)
      throw new Error(`The skeleton stands elsewhere: ${(off * 1000).toFixed(2)} mm`);
  }
  return [mean[0] ?? 0, mean[1] ?? 0, mean[2] ?? 0];
}

// --- Step 1: one part ---------------------------------------------------------------

/** The pieces of a mesh whose middle lies on one side of the body (+x is the left). */
function half(mesh: TriMesh, side: 'left' | 'right'): TriMesh {
  const piece = pieceOfVertex(mesh);
  const sum = new Map<number, [x: number, n: number]>();
  for (let v = 0; v < vertexCount(mesh); v += 1) {
    const entry = sum.get(piece[v] ?? 0) ?? [0, 0];
    entry[0] += mesh.positions[v * 3] ?? 0;
    entry[1] += 1;
    sum.set(piece[v] ?? 0, entry);
  }
  const wanted = (v: number): boolean => {
    const entry = sum.get(piece[v] ?? 0);
    return entry !== undefined && (side === 'left' ? entry[0] > 0 : entry[0] <= 0);
  };
  return subMesh(
    mesh,
    selectFaces(mesh, (face) => wanted(mesh.indices[face * 3] ?? 0)),
  );
}

interface Neighbours {
  readonly skeleton: ReadonlyMap<string, TriMesh>;
  /** The bare outline of another muscle, read when it is asked for. */
  readonly muscle: (slug: string, side: MuscleSource['side']) => TriMesh[];
}

function targetsOf(text: string, side: MuscleSource['side'], near: Neighbours): TriMesh[] {
  const { bones, muscles } = endOf(text);
  const out: TriMesh[] = [];
  for (const bone of bones) {
    const sides = side ? [`${bone}.${side}`, bone] : [bone, `${bone}.left`, `${bone}.right`];
    const found = sides.flatMap((id) => near.skeleton.get(id) ?? []);
    if (found.length === 0) throw new Error(`The skeleton has no ${bone}`);
    out.push(...found);
  }
  for (const slug of muscles) out.push(...near.muscle(slug, side));
  return out;
}

/** One muscle: thinned, with normals, bend and fibres, but without its light. */
function prepare(
  source: MuscleSource,
  attachment: Attachment,
  outline: TriMesh,
  near: Neighbours,
): TriMesh {
  const [origin, insertion, tendonAtOrigin, tendonAtInsertion] = attachment;
  outline.normals = computeNormals(outline);
  outline.bend = bendOf(outline);
  const size = Math.min(1, Math.max(0.3, diagonalOf(boundsOf(outline)) / 0.1));
  const mesh = simplify(outline, FINE * size);
  const ring = RINGS[source.slug];
  const isTip = (share: number): boolean =>
    share >= TIP_FROM && share < 1 && !SHEETS.has(source.slug);
  const ends: Ends = {
    origin: targetsOf(origin, source.side, near),
    insertion: targetsOf(insertion, source.side, near),
    originIsTip: isTip(tendonAtOrigin),
    insertionIsTip: isTip(tendonAtInsertion),
  };
  const fibres = ring ? ringFibres(mesh, ring) : fibresOf(mesh, ends);
  const count = vertexCount(mesh);
  const fibre = new Float32Array(count * 4);
  for (let v = 0; v < count; v += 1) {
    const along = fibres.along[v] ?? 0.5;
    const length = fibres.length[v] ?? 0;
    // How far inside the nearer tendon, counted in the length over which the red
    // part and the tendon run into each other: an eighth of the fibre, 1.5 to 12 mm.
    const seam = Math.min(0.012, Math.max(0.0015, length / 8));
    const depth = Math.max(tendonAtOrigin - along, tendonAtInsertion - (1 - along)) * length;
    for (let k = 0; k < 3; k += 1) fibre[v * 4 + k] = fibres.middle[v * 3 + k] ?? 0;
    // Two seams away is as far as counts: a tendon through and through, or no tendon at all.
    fibre[v * 4 + 3] = source.isTendon
      ? 2
      : tendonAtOrigin + tendonAtInsertion === 0
        ? -2
        : Math.max(-2, Math.min(2, depth / seam));
  }
  mesh.fibre = fibre;
  return mesh;
}

// --- Steps 2 and 3 --------------------------------------------------------------------

const sizeFactor = (mesh: TriMesh): number =>
  Math.min(1, Math.max(0.25, diagonalOf(boundsOf(mesh)) / 0.1));
const total = (meshes: Iterable<TriMesh>): number => {
  let sum = 0;
  for (const mesh of meshes) sum += triangleCount(mesh);
  return sum;
};

/** The meshes with one tolerance for all, chosen so that they add up to about `budget` triangles. */
function thinTo(meshes: ReadonlyMap<string, TriMesh>, budget: number): Map<string, TriMesh> {
  const thin = (tolerance: number): Map<string, TriMesh> =>
    new Map([...meshes].map(([id, mesh]) => [id, simplify(mesh, tolerance * sizeFactor(mesh))]));
  if (total(meshes.values()) <= budget) return new Map(meshes);
  let low = 1e-5;
  let high = 6e-3;
  let best = thin(high);
  for (let round = 0; round < 9; round += 1) {
    const middle = Math.sqrt(low * high);
    const result = thin(middle);
    if (total(result.values()) > budget) low = middle;
    else {
      high = middle;
      best = result;
    }
  }
  log(`  tolerance ${(high * 1000).toFixed(3)} mm -> ${total(best.values())} triangles`);
  return best;
}

function light(
  meshes: ReadonlyMap<string, TriMesh>,
  sources: readonly MuscleSource[],
  skeleton: ReadonlyMap<string, TriMesh>,
): void {
  const bones = [...skeleton].flatMap(([id, mesh]) => (id.startsWith('feature.') ? [] : [mesh]));
  const layerOf = new Map(sources.map(({ meshId, layer }) => [meshId, layer]));
  const layers = [...new Set(layerOf.values())].sort((a, b) => a - b);
  for (const layer of layers) {
    const own: TriMesh[] = [];
    const below: TriMesh[] = [];
    for (const [id, mesh] of meshes) {
      const at = layerOf.get(id) ?? 0;
      if (at === layer) own.push(mesh);
      else if (at < layer) below.push(mesh);
    }
    bakeLight(own, LIGHT, undefined, [...bones, ...below]);
    log(`  layer ${layer + 1}: ${own.length} meshes`);
  }
}

async function main(): Promise<void> {
  if (!existsSync(BP3D.objDir)) throw new Error('Run "pnpm models:fetch" first.');
  await Promise.all([simplifierReady(), MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const argument = (name: string): string | undefined => {
    const at = process.argv.indexOf(`--${name}`);
    return at < 0 ? undefined : process.argv[at + 1];
  };
  const files = loadPartFiles();
  const sources = muscleSources(files);
  const skeleton = await readSkeleton(1);
  const shift = shiftOf(await readSkeleton(0), files);
  log(
    `${sources.length} muscles and tendons; moved by ${shift.map((v) => v.toFixed(4)).join(', ')} m`,
  );

  // Step 1.
  const outlineOf = (source: MuscleSource): { mesh: TriMesh; pieces: number } => {
    const cleaned = withoutFragments(weld(readPart(source.file)));
    translate(cleaned.mesh, ...shift);
    const mesh = source.half && source.side ? half(cleaned.mesh, source.side) : cleaned.mesh;
    if (triangleCount(mesh) === 0) throw new Error(`Nothing of ${source.meshId} on its side`);
    return { mesh, pieces: cleaned.pieces };
  };
  const neighbours = new Map<string, TriMesh>();
  const near: Neighbours = {
    skeleton,
    muscle: (slug, side) =>
      sources
        .filter((other) => other.slug === slug && (!side || !other.side || other.side === side))
        .map((other) => {
          let mesh = neighbours.get(other.meshId);
          if (!mesh) {
            // Only where it lies is asked: a rough outline will do.
            mesh = simplify(outlineOf(other).mesh, 0.0004);
            neighbours.set(other.meshId, mesh);
          }
          return mesh;
        }),
  };
  const [shard = 0, shards = 1] = (argument('shard') ?? '0/1').split('/').map(Number);
  const only = argument('parts')?.split(',');
  const chosen = sources.filter(
    ({ slug, meshId }, index) =>
      index % shards === shard &&
      (!only || only.some((word) => slug.includes(word) || meshId === word)),
  );
  mkdirSync(CACHE, { recursive: true });
  const finest = new Map<string, TriMesh>();
  let made = 0;
  for (const source of chosen) {
    const attachment = ATTACHMENTS[source.slug];
    if (!attachment) throw new Error(`No attachments for ${source.slug}`);
    const key = createHash('sha256')
      .update(
        JSON.stringify({
          VERSION,
          FINE,
          source: { ...source, layer: 0 },
          size: statSync(join(BP3D.objDir, `${source.file}.obj`)).size,
          attachment,
          shift: shift.map((value) => value.toFixed(5)),
        }),
      )
      .digest('hex');
    const file = join(CACHE, `${source.meshId}.bin`);
    let mesh = loadLevels(file, key)?.[0]?.[0]?.mesh;
    if (!mesh) {
      mesh = prepare(source, attachment, outlineOf(source).mesh, near);
      saveLevels(file, key, [[{ key: source.meshId, mesh }]]);
      made += 1;
      if (made % 25 === 0) log(`  ${made} parts made`);
    }
    finest.set(source.meshId, mesh);
  }
  log(`Step 1: ${finest.size} parts (${made} made now), ${total(finest.values())} triangles`);
  if (shards > 1 || only) return;

  // Step 2.
  const level0 = thinTo(finest, BUDGET[0]);
  finest.clear();
  log(
    `Baking light for ${[...level0.values()].reduce((sum, m) => sum + vertexCount(m), 0)} vertices`,
  );
  light(level0, sources, skeleton);
  const level1 = thinTo(level0, BUDGET[1]);
  const level2 = thinTo(level1, BUDGET[2]);

  // Step 3.
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const lods = [];
  for (const [level, meshes] of [level0, level1, level2].entries()) {
    const bytes = await writeGlb(meshes, 'muscles');
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
    const file = `muscular/muscles.lod${level}.${hash}.glb`;
    writeFileSync(join(ROOT, 'public', 'assets', file), bytes);
    const triangles = total(meshes.values());
    lods.push({ level, file, sizeBytes: bytes.byteLength, triangles });
    log(`Wrote ${file}: ${(bytes.byteLength / 1e6).toFixed(2)} MB, ${triangles} triangles`);
  }
  const manifest = {
    schemaVersion: 1,
    units: 'metres',
    upAxis: 'Y',
    forwardAxis: '+Z',
    files: [
      ...otherFiles('muscular'),
      {
        id: 'muscular',
        systemId: 'system.muscular',
        nodeIds: [...level0.keys()].sort(),
        lods,
        geometryCompression: 'meshopt',
        textureCompression: 'none',
        // Fetched when the muscles are first shown, and kept for offline use then.
        core: false,
        licence: LICENCE,
      },
    ],
  };
  writeFileSync(PATHS.assetManifest, `${JSON.stringify(manifest, null, 2)}\n`);
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(
    REPORT,
    `${JSON.stringify(
      {
        source: `BodyParts3D ${BP3D.release} (polygon reduction ${BP3D.reduction})`,
        meshes: level0.size,
        sourceFiles: new Set(sources.map(({ file }) => file)).size,
        levels: lods,
      },
      null,
      2,
    )}\n`,
  );
  log('Done.');
}

await main();
