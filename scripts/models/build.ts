import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { PATHS, readJson, ROOT } from '../../content-src/files';
import { hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { BP3D, loadPartFiles, requiredFiles, skeletonSources } from './bodyparts3d';
import { loadLevels, saveLevels } from './cache';
import {
  buildFeatures,
  type FeatureSpec,
  femoralHeadCentre,
  movedCopy,
  ossicleStandIns,
  raised,
  splitCostalArch,
  splitHipBone,
  splitSacrum,
} from './derive';
import { type Fidelity, fidelityOf } from './fidelity';
import { bakeLight } from './light';
import {
  bendOf,
  boundsOf,
  centreOf,
  compensate,
  computeNormals,
  diagonalOf,
  fromBodyParts3d,
  measure,
  merge,
  parseObj,
  relaxCreases,
  simplifierReady,
  simplify,
  subdivide,
  toLimit,
  translate,
  type TriMesh,
  triangleCount,
  vertexCount,
  weld,
  withoutFragments,
} from './mesh';
import { splitMeshId } from './sources';

/**
 * pnpm models:build
 *
 * Builds the skeleton from the BodyParts3D files (`pnpm models:fetch`):
 * turns them into our coordinate frame, refines and smooths the coarser
 * source meshes, bakes soft shading into the vertices, derives the meshes the
 * source lacks, and writes one compressed .glb per level of detail together
 * with public/assets/manifest.json. See docs/MODEL_PIPELINE.md.
 */

/** Triangles of bones, teeth and cartilages per level of detail (surfaces come on top). */
const BUDGET = [1_200_000, 400_000, 105_000] as const;
/** Refine until the triangles of a mesh are this small (metres), or a 45th of its size. */
const EDGE_TARGET = 0.0016;
const MAX_REFINEMENTS = 2;
/**
 * See `compensate` in mesh.ts. One round restores most of what smoothing takes
 * from ridges and thin plates. More rounds follow the source more closely, but
 * they also sharpen its creases until the surface folds: with three, the neck
 * of the humerus looked like a cracked shell.
 */
const COMPENSATION_ROUNDS = 1;
/**
 * See `relaxCreases` in mesh.ts: which edges count as a sharp crease (degrees
 * between the two triangles of the refined mesh), and how far a vertex may be
 * moved to even one out (share of the mean edge length of its mesh).
 */
const CREASES = { fromDegrees: 10, toDegrees: 25, most: 0.75, rounds: 20 } as const;
const LIGHT = {
  rays: 32,
  selfReach: 0.03,
  sceneReach: 0.09,
  enclosureReach: 0.3,
  creaseReach: 0.004,
} as const;
const CACHE = join(ROOT, BP3D.dir, 'cache', 'levels.bin');
/** Extra lift (metres) of a surface a level borrows from the finer one, by level. */
const BORROWED_LIFT = [0, 0.00015, 0.0004] as const;
const OUT_DIR = join(ROOT, 'public', 'assets', 'skeletal');
const REPORT = join(ROOT, 'docs', 'measurements', 'model-build.json');

const LICENCE = {
  name: 'Creative Commons Attribution 4.0 International',
  holder: 'The Database Center for Life Science (DBCLS)',
  spdx: 'CC-BY-4.0',
  url: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
  attribution:
    'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. ' +
    `Built from release ${BP3D.release} (polygon reduction ${BP3D.reduction}). ` +
    'Changed for this app: converted, loose fragments left out, smoothed and simplified; ' +
    'hip bone, sacrum and coccyx separated; the cartilage of the eighth to tenth ribs cut into three; ' +
    'articular surfaces computed; wisdom teeth and ear ossicles are stand-ins that are not part of BodyParts3D.',
};

const log = (message: string): void => {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`);
};

interface Piece {
  /** A mesh ID, or `piece:<name>` for a source part that is cut into several meshes. */
  readonly key: string;
  mesh: TriMesh;
}

const sizeFactor = (mesh: TriMesh): number =>
  Math.min(1, Math.max(0.25, diagonalOf(boundsOf(mesh)) / 0.1));

/** Simplifies every piece with one tolerance, scaled down for small bones. */
const simplifyAll = (pieces: readonly Piece[], tolerance: number): Piece[] =>
  pieces.map((piece) => ({
    key: piece.key,
    mesh: simplify(piece.mesh, tolerance * sizeFactor(piece.mesh)),
  }));

const totalTriangles = (pieces: readonly Piece[]): number =>
  pieces.reduce((sum, piece) => sum + triangleCount(piece.mesh), 0);

/** Finds the tolerance at which the pieces add up to about `budget` triangles. */
function simplifyTo(pieces: readonly Piece[], budget: number): Piece[] {
  if (totalTriangles(pieces) <= budget) return [...pieces];
  let low = 1e-7;
  let high = 4e-3;
  let best = simplifyAll(pieces, high);
  for (let round = 0; round < 10; round += 1) {
    const middle = Math.sqrt(low * high);
    const result = simplifyAll(pieces, middle);
    if (totalTriangles(result) > budget) low = middle;
    else {
      high = middle;
      best = result;
    }
  }
  log(`  tolerance ${(high * 1000).toFixed(3)} mm -> ${totalTriangles(best)} triangles`);
  return best;
}

async function writeGlb(meshes: ReadonlyMap<string, TriMesh>): Promise<Uint8Array> {
  const document = new Document();
  document.createExtension(KHRMeshQuantization).setRequired(true);
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const buffer = document.createBuffer();
  const scene = document.createScene('skeleton');
  for (const [meshId, mesh] of meshes) {
    const count = vertexCount(mesh);
    const normals = mesh.normals ?? computeNormals(mesh);
    // Positions stay plain numbers so that no node needs a transform (docs/ASSET_SPEC.md);
    // rounding them to a grid of 1/32768 m makes them compress much better.
    const positions = new Float32Array(mesh.positions.length);
    for (let i = 0; i < positions.length; i += 1) {
      positions[i] = Math.round((mesh.positions[i] ?? 0) * 32768) / 32768;
    }
    const packedNormals = new Int8Array(count * 3);
    for (let i = 0; i < packedNormals.length; i += 1) {
      packedNormals[i] = Math.round(Math.max(-1, Math.min(1, normals[i] ?? 0)) * 127);
    }
    // Red: light past the mesh itself. Green: light past the whole skeleton.
    // Blue: ridge (above the middle value) or groove (below it).
    const colours = new Uint8Array(count * 4).fill(255);
    for (let v = 0; v < count; v += 1) {
      colours[v * 4] = Math.round(255 * Math.max(0, Math.min(1, mesh.light?.[v * 2] ?? 1)));
      colours[v * 4 + 1] = Math.round(255 * Math.max(0, Math.min(1, mesh.light?.[v * 2 + 1] ?? 1)));
      colours[v * 4 + 2] = Math.round(
        127.5 + 127.5 * Math.max(-1, Math.min(1, mesh.bend?.[v] ?? 0)),
      );
    }
    const primitive = document
      .createPrimitive()
      .setAttribute(
        'POSITION',
        document.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer),
      )
      .setAttribute(
        'NORMAL',
        document
          .createAccessor()
          .setType('VEC3')
          .setArray(packedNormals)
          .setNormalized(true)
          .setBuffer(buffer),
      )
      .setAttribute(
        'COLOR_0',
        document
          .createAccessor()
          .setType('VEC4')
          .setArray(colours)
          .setNormalized(true)
          .setBuffer(buffer),
      )
      .setIndices(
        document
          .createAccessor()
          .setType('SCALAR')
          .setArray(count < 65_535 ? new Uint16Array(mesh.indices) : new Uint32Array(mesh.indices))
          .setBuffer(buffer),
      );
    scene.addChild(
      document.createNode(meshId).setMesh(document.createMesh(meshId).addPrimitive(primitive)),
    );
  }
  await document.transform(reorder({ encoder: MeshoptEncoder }));
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  return io.writeBinary(document);
}

/** Loose fragments of the data set that the build leaves out (`withoutFragments`). */
interface Fragments {
  pieces: number;
  triangles: number;
  /** The parts that had any. */
  parts: string[];
}

interface Prepared {
  levels: Piece[][];
  sourceParts: number;
  /** Triangles of the data set, its loose fragments included. */
  sourceTriangles: number;
  fragments: Fragments;
  height: number;
}

/** Steps 1 and 2: the parts of the data set, in our frame and standing on the origin. */
function readPieces(
  sources: ReturnType<typeof skeletonSources>,
  files: ReadonlyMap<string, string>,
): { pieces: Piece[]; height: number; fragments: Fragments } {
  // 1. Read the source parts. Parts that are cut into several meshes are read once.
  //    A few parts come with loose fragments of a few triangles, which are left out.
  const pieces: Piece[] = [];
  const seen = new Set<string>();
  const fragments: Fragments = { pieces: 0, triangles: 0, parts: [] };
  for (const { meshId, origin } of sources) {
    const key =
      origin.kind === 'parts' ? meshId : origin.kind === 'region' ? `piece:${origin.of}` : '';
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    const names = origin.kind === 'parts' ? origin.names : [(origin as { of: string }).of];
    const cleaned = withoutFragments(
      weld(
        fromBodyParts3d(
          merge(
            names.map((name) => {
              const file = files.get(name);
              if (!file) throw new Error(`BodyParts3D has no part named "${name}"`);
              return parseObj(readFileSync(join(BP3D.objDir, `${file}.obj`), 'utf8'));
            }),
          ),
        ),
      ),
    );
    if (cleaned.pieces > 0) {
      fragments.pieces += cleaned.pieces;
      fragments.triangles += cleaned.triangles;
      fragments.parts.push(key);
    }
    pieces.push({ key, mesh: cleaned.mesh });
  }

  // 2. Stand the model on the origin: floor at y = 0, midway between the feet.
  const everything = boundsOf(pieces.map((piece) => piece.mesh));
  const feet = boundsOf(
    pieces
      .filter((piece) =>
        /calcaneus|talus|navicular|cuboid|cuneiform|metatarsal|toe/.test(piece.key),
      )
      .map((piece) => piece.mesh),
  );
  const feetCentre = centreOf(feet);
  for (const piece of pieces)
    translate(piece.mesh, -feetCentre[0], -everything.min[1], -feetCentre[2]);
  return { pieces, height: everything.max[1] - everything.min[1], fragments };
}

/** Steps 1 to 4: from the source files to the lit meshes of the three levels. */
function prepare(
  sources: ReturnType<typeof skeletonSources>,
  files: ReadonlyMap<string, string>,
): Prepared {
  log('Reading the source files');
  const { pieces, height, fragments } = readPieces(sources, files);
  const sourceTriangles = totalTriangles(pieces) + fragments.triangles;
  log(`${pieces.length} source parts, ${sourceTriangles} triangles, height ${height.toFixed(3)} m`);
  log(
    `  left out: ${fragments.pieces} loose fragments (${fragments.triangles} triangles) ` +
      `of ${fragments.parts.length} parts`,
  );

  // 3. Refine: the long bones and the hip bones are coarse in the source (a femur has
  //    about 13,000 triangles, 3 mm across). Loop subdivision gives them smooth outlines
  //    close up without inventing detail the source does not have. The vertices are moved
  //    outwards first, so that the smooth surface passes through the places of the source
  //    vertices instead of well inside them. Parts that are fine enough stay as they are.
  log('Refining');
  let evened = 0;
  for (const piece of pieces) {
    const source = piece.mesh;
    const target = Math.min(EDGE_TARGET, diagonalOf(boundsOf(source)) / 45);
    const steps = Math.max(
      0,
      Math.min(MAX_REFINEMENTS, Math.ceil(Math.log2(measure(source).meanEdge / target))),
    );
    if (steps > 0) {
      let mesh = compensate(source, COMPENSATION_ROUNDS);
      for (let step = 0; step < steps; step += 1) mesh = subdivide(mesh);
      mesh = toLimit(mesh);
      const relaxed = relaxCreases(mesh, {
        from: (CREASES.fromDegrees * Math.PI) / 180,
        to: (CREASES.toDegrees * Math.PI) / 180,
        most: CREASES.most * measure(mesh).meanEdge,
        rounds: CREASES.rounds,
      });
      mesh = relaxed.mesh;
      evened += relaxed.moved;
      piece.mesh = mesh;
    }
    piece.mesh.normals = computeNormals(piece.mesh);
    piece.mesh.bend = bendOf(piece.mesh);
  }
  log(
    `  ${totalTriangles(pieces)} triangles after refining; ` +
      `${evened} vertices near a sharp crease evened out`,
  );

  // 4. Levels of detail. Each level is made from the one before, so its vertices are a
  //    subset and keep their normals and baked light.
  log('Level 0');
  const level0 = simplifyTo(pieces, BUDGET[0]);
  log(
    `Baking light for ${level0.reduce((sum, piece) => sum + vertexCount(piece.mesh), 0)} vertices`,
  );
  let lastShown = 0;
  bakeLight(
    level0.map((piece) => piece.mesh),
    LIGHT,
    (done, total) => {
      const percent = Math.floor((done / total) * 10) * 10;
      if (percent > lastShown) {
        lastShown = percent;
        log(`  ${percent}%`);
      }
    },
  );
  log('Level 1');
  const level1 = simplifyTo(level0, BUDGET[1]);
  log('Level 2');
  const level2 = simplifyTo(level1, BUDGET[2]);
  return {
    levels: [level0, level1, level2],
    sourceParts: pieces.length,
    sourceTriangles,
    fragments,
    height,
  };
}

async function main(): Promise<void> {
  if (!existsSync(BP3D.objDir)) throw new Error('Run "pnpm models:fetch" first.');
  await Promise.all([simplifierReady(), MeshoptEncoder.ready]);
  const files = loadPartFiles();
  const sources = skeletonSources();

  const cacheKey = createHash('sha256')
    .update(
      JSON.stringify({
        version: 7,
        BUDGET,
        EDGE_TARGET,
        MAX_REFINEMENTS,
        COMPENSATION_ROUNDS,
        CREASES,
        LIGHT,
        sources,
        release: [BP3D.release, BP3D.reduction],
        files: [...requiredFiles(sources, files)]
          .sort()
          .map((name) => [name, statSync(join(BP3D.objDir, `${name}.obj`)).size]),
      }),
    )
    .digest('hex');
  const summaryFile = `${CACHE}.json`;
  const cached = loadLevels(CACHE, cacheKey);
  let prepared: Prepared;
  if (cached && existsSync(summaryFile)) {
    log('Using the cached meshes (sources and settings are unchanged)');
    prepared = { ...(readJson(summaryFile) as Omit<Prepared, 'levels'>), levels: cached };
  } else {
    prepared = prepare(sources, files);
    saveLevels(CACHE, cacheKey, prepared.levels);
    const { levels: _levels, ...summary } = prepared;
    writeFileSync(summaryFile, JSON.stringify(summary));
  }
  const { sourceParts, sourceTriangles, fragments, height } = prepared;
  const [level0 = [], level1 = [], level2 = []] = prepared.levels;

  // 5. Facts that must be the same at every level.
  const at0 = new Map(level0.map((piece) => [piece.key, piece.mesh]));
  const need = (map: ReadonlyMap<string, TriMesh>, key: string): TriMesh => {
    const mesh = map.get(key);
    if (!mesh) throw new Error(`The build has no mesh "${key}"`);
    return mesh;
  };
  const sockets = {
    left: femoralHeadCentre(need(at0, 'bone.femur.left')),
    right: femoralHeadCentre(need(at0, 'bone.femur.right')),
  };
  const ossicles = {
    left: ossicleStandIns(need(at0, 'bone.temporal-bone.left'), 1),
    right: ossicleStandIns(need(at0, 'bone.temporal-bone.right'), -1),
  };
  const centre = (key: string): [number, number, number] => centreOf(boundsOf(need(at0, key)));

  // How far the finest level lies from the data set (see fidelity.ts). Measured on
  // every build, also when the meshes come from the cache, so the number that the
  // documents quote is always the one of the files that ship.
  log('Measuring how far the finest level lies from the vertices of the data set');
  const fidelity: Fidelity = fidelityOf(
    readPieces(sources, files).pieces.map((piece) => ({
      key: piece.key,
      source: piece.mesh,
      surface: need(at0, piece.key),
    })),
  );
  log(
    `  ${fidelity.vertices} vertices: ${fidelity.mean} mm on average, 99 % within ` +
      `${fidelity.within99} mm, furthest ${fidelity.furthest} mm (${fidelity.furthestIn})`,
  );

  const hierarchy = hierarchyFileSchema.parse(readJson(PATHS.skeletal));
  const nodes = new Map(hierarchy.nodes.map((node) => [node.id, node]));
  const featureSpecs: FeatureSpec[] = [];
  for (const node of hierarchy.nodes) {
    if (node.kind !== 'feature' || node.parentId === null) continue;
    const host = hierarchy.nodes.find(
      (other) => other.parentId === node.parentId && other.kind === 'bone',
    );
    const meshId = node.meshIds[0];
    const hostMeshId = host?.meshIds[0];
    if (!meshId || !hostMeshId) continue;
    featureSpecs.push({
      meshId,
      hostMeshId,
      towardMeshIds: (node.relations?.articulatesWith ?? []).flatMap(
        (id) => nodes.get(id)?.meshIds ?? [],
      ),
    });
  }

  // 6. Turn the pieces of each level into the meshes of the hierarchy.
  const standIns: string[] = [];
  const levels: Map<string, TriMesh>[] = [];
  const skippedFeatures = new Set<string>();
  const borrowed: string[] = [];
  for (const level of [level0, level1, level2]) {
    const byKey = new Map(level.map((piece) => [piece.key, piece.mesh]));
    const meshes = new Map<string, TriMesh>();
    // A part that is cut into several meshes is cut once per level.
    const cuts = new Map<string, Map<string, TriMesh>>();
    const cutOf = (of: string, side: 'left' | 'right'): Map<string, TriMesh> => {
      let cut = cuts.get(of);
      if (!cut) {
        const piece = need(byKey, `piece:${of}`);
        const parts: Record<string, TriMesh> =
          of === 'sacrum'
            ? splitSacrum(piece)
            : of.endsWith('costal cartilage')
              ? splitCostalArch(
                  piece,
                  [
                    need(byKey, `bone.rib-8.${side}`),
                    need(byKey, `bone.rib-9.${side}`),
                    need(byKey, `bone.rib-10.${side}`),
                  ],
                  need(byKey, `cartilage.costal-cartilage-7.${side}`),
                )
              : splitHipBone(piece, sockets[side]);
        cut = new Map(Object.entries(parts));
        cuts.set(of, cut);
      }
      return cut;
    };
    for (const { meshId, origin } of sources) {
      if (origin.kind === 'parts') meshes.set(meshId, need(byKey, meshId));
      else if (origin.kind === 'region') {
        const mesh = need(cutOf(origin.of, splitMeshId(meshId).side ?? 'left'), origin.region);
        // A coarse level must not lose a structure: every level has the same meshes.
        if (triangleCount(mesh) === 0) throw new Error(`The cut left nothing of ${meshId}`);
        meshes.set(meshId, mesh);
      }
    }
    for (const { meshId, origin } of sources) {
      const side = splitMeshId(meshId).side ?? 'left';
      if (origin.kind === 'generated') meshes.set(meshId, ossicles[side][origin.shape]);
      else if (origin.kind === 'copy') {
        // A wisdom tooth: the second molar again, one tooth further back and a little smaller.
        const second = centre(origin.of);
        const first = centre(origin.of.replace('second-molar', 'first-molar'));
        const shift = [0, 1, 2].map((k) => ((second[k] ?? 0) - (first[k] ?? 0)) * 0.95);
        meshes.set(
          meshId,
          movedCopy(need(meshes, origin.of), [shift[0] ?? 0, shift[1] ?? 0, shift[2] ?? 0], 0.9),
        );
      } else continue;
      if (level === level0) standIns.push(meshId);
    }
    const { features, skipped } = buildFeatures(meshes, featureSpecs);
    const finer = levels.at(-1);
    for (const meshId of skipped) {
      // A small surface can vanish between the few triangles of a coarse level. It is
      // then borrowed from the finer level and raised a little more, because it was
      // shaped on a slightly different surface.
      const above = finer?.get(meshId);
      if (above) {
        features.set(meshId, raised(above, BORROWED_LIFT[levels.length] ?? 0.0004));
        borrowed.push(`${meshId} (level ${levels.length})`);
      } else skippedFeatures.add(meshId);
    }
    for (const [meshId, mesh] of features) meshes.set(meshId, mesh);
    levels.push(meshes);
    log(`Level ${levels.length - 1}: ${meshes.size} meshes, ${features.size} articular surfaces`);
  }
  // Every level has the same meshes: a surface the finest level lacks is left out of all.
  for (const meshes of levels) for (const meshId of skippedFeatures) meshes.delete(meshId);

  // 7. Write the files and the manifest.
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const lods = [];
  for (const [level, meshes] of levels.entries()) {
    const bytes = await writeGlb(meshes);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
    const file = `skeletal/skeleton.lod${level}.${hash}.glb`;
    writeFileSync(join(ROOT, 'public', 'assets', file), bytes);
    const triangles = [...meshes.values()].reduce((sum, mesh) => sum + triangleCount(mesh), 0);
    lods.push({ level, file, sizeBytes: bytes.byteLength, triangles });
    log(`Wrote ${file}: ${(bytes.byteLength / 1e6).toFixed(2)} MB, ${triangles} triangles`);
  }
  const nodeIds = [...(levels[0]?.keys() ?? [])].sort();
  const manifest = {
    schemaVersion: 1,
    units: 'metres',
    upAxis: 'Y',
    forwardAxis: '+Z',
    files: [
      {
        id: 'skeletal',
        systemId: 'system.skeletal',
        nodeIds,
        lods,
        geometryCompression: 'meshopt',
        textureCompression: 'none',
        core: true,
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
        sourceParts,
        sourceTriangles,
        sourceFragmentsLeftOut: { ...fragments, parts: [...fragments.parts].sort() },
        heightMetres: Number(height.toFixed(4)),
        sourceVertexDistanceFromFinestLevelMm: fidelity,
        levels: lods,
        meshes: nodeIds.length,
        articularSurfaces: nodeIds.filter((id) => id.startsWith('feature.')).length,
        articularSurfacesWithoutMesh: [...skippedFeatures].sort(),
        articularSurfacesBorrowedFromFinerLevel: borrowed.sort(),
        standIns: standIns.sort(),
      },
      null,
      2,
    )}\n`,
  );
  log(
    `Done. ${skippedFeatures.size} articular surface(s) have no mesh; ${standIns.length} mesh(es) are stand-ins.`,
  );
  // Old files of the same kind would otherwise pile up in the folder.
  for (const name of readdirSync(OUT_DIR)) {
    if (!lods.some((lod) => lod.file.endsWith(name))) rmSync(join(OUT_DIR, name));
  }
}

await main();
