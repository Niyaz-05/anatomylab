import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Box3, Vector3 } from 'three';
import { basisOf, stateOf } from '../../src/viewer/cameraMath';
import type { AnatomyNode } from '../../src/domain/hierarchy/schema';
import { frameBox, STAGE_MIN_HEIGHT } from '../../src/viewer/framing';
import type { AreaSubject } from '../../src/viewer/regions/areas';

/**
 * How much of each mesh can be seen in a view of the model: the view is drawn
 * with the numbers of the app, in a small picture that holds the name of the
 * front-most mesh at every place. It tells whether a quiz marks something
 * that nobody can see.
 */
interface Shape {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly triangles: Uint32Array;
  readonly box: Box3;
}
export type Shapes = ReadonlyMap<string, Shape>;

interface Manifest {
  files: { systemId: string; lods: { level: number; file: string }[] }[];
}

/**
 * The skeleton as the test needs it: without a level the lightest one, which is
 * the quickest to read and of the same shape as the others.
 */
export async function readShapes(level?: number): Promise<Shapes> {
  const manifest = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Manifest;
  const lods = manifest.files.find((file) => file.systemId === 'system.skeletal')?.lods ?? [];
  const chosen =
    level === undefined
      ? lods.toSorted((a, b) => b.level - a.level)[0]
      : lods.find((lod) => lod.level === level);
  if (!chosen) throw new Error('The manifest lists no skeleton.');
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const model = await io.readBinary(new Uint8Array(readFileSync(`public/assets/${chosen.file}`)));
  const shapes = new Map<string, Shape>();
  for (const node of model.getRoot().listNodes()) {
    const primitive = node.getMesh()?.listPrimitives()[0];
    const position = primitive?.getAttribute('POSITION');
    const normal = primitive?.getAttribute('NORMAL');
    const index = primitive?.getIndices();
    if (!position || !normal || !index) continue;
    const matrix = node.getWorldMatrix();
    const count = position.getCount();
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const element = [0, 0, 0];
    const box = new Box3();
    const point = new Vector3();
    for (let i = 0; i < count; i += 1) {
      position.getElement(i, element);
      const [x = 0, y = 0, z = 0] = element;
      const at = (row: number): number =>
        (matrix[row] ?? 0) * x +
        (matrix[4 + row] ?? 0) * y +
        (matrix[8 + row] ?? 0) * z +
        (matrix[12 + row] ?? 0);
      point.set(at(0), at(1), at(2));
      box.expandByPoint(point);
      point.toArray(positions, i * 3);
      normals.set(normal.getElement(i, element), i * 3);
    }
    const triangles = Uint32Array.from({ length: index.getCount() }, (_, i) => index.getScalar(i));
    shapes.set(node.getName(), { positions, normals, triangles, box });
  }
  return shapes;
}

/** A bone as the rules for its places ask for it (see regions/areas.ts). */
export function subjectOf(shapes: Shapes, owner: AnatomyNode): AreaSubject {
  const own = shapes.get(owner.meshIds[0] ?? '');
  if (!own) throw new Error(`${owner.id} has no mesh`);
  const { min, max } = own.box;
  return {
    positions: own.positions,
    normals: own.normals,
    frame: { min: min.toArray(), max: max.toArray(), mirrored: owner.side === 'R' },
    others: (meshId) => shapes.get(meshId)?.positions,
    centreOf: (meshIds) => {
      const boxes = meshIds.flatMap((id) => shapes.get(id)?.box ?? []);
      if (boxes.length === 0) return undefined;
      const all = boxes.reduce((sum, box) => sum.union(box), new Box3());
      return all.getCenter(new Vector3()).toArray();
    },
  };
}

export interface SeenView {
  /** Meshes in view. */
  readonly shown: readonly string[];
  /** Meshes the view is fitted to. */
  readonly framed: readonly string[];
  /** Degrees. */
  readonly turn: number;
  readonly tilt: number;
}

/** The room beside the panel of a quiz in a window of 1102 x 866. */
const WIDTH = 728;
const HEIGHT = 866;
/** One place of the small picture stands for so many pixels of the view, across and down. */
const STEP = 3;
const TAN_HALF_FOV = Math.tan((30 * Math.PI) / 360);

/** The pixels of the triangles that `marked` picks out are counted under this name as well. */
export const MARKED = 'marked';

/** How many pixels of the view belong to each mesh. `marked` says 1 for some triangles of a mesh. */
export function pixelsOf(
  shapes: Shapes,
  view: SeenView,
  marked?: ReadonlyMap<string, Uint8Array>,
): Map<string, number> {
  const box = new Box3();
  for (const id of view.framed) {
    const shape = shapes.get(id);
    if (shape) box.union(shape.box);
  }
  const { pose } = frameBox(
    box,
    { width: WIDTH, height: HEIGHT, tanHalfFov: TAN_HALF_FOV },
    {
      side: { theta: (view.turn * Math.PI) / 180, phi: (view.tilt * Math.PI) / 180 },
      from: { position: [0, 0, 1], target: [0, 0, 0] },
      minHeight: STAGE_MIN_HEIGHT,
    },
  );
  const { eye, theta, phi } = stateOf(pose);
  const { right, up, back } = basisOf(theta, phi);
  const columns = Math.ceil(WIDTH / STEP);
  const rows = Math.ceil(HEIGHT / STEP);
  const depth = new Float32Array(columns * rows).fill(Infinity);
  const owner = new Int32Array(columns * rows).fill(-1);
  const inMarked = new Uint8Array(columns * rows);
  const scale = rows / 2 / TAN_HALF_FOV;

  view.shown.forEach((id, number) => {
    const shape = shapes.get(id);
    if (!shape) return;
    const { positions, triangles } = shape;
    const picked = marked?.get(id);
    const count = positions.length / 3;
    const seen = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const x = (positions[i * 3] ?? 0) - eye.x;
      const y = (positions[i * 3 + 1] ?? 0) - eye.y;
      const z = (positions[i * 3 + 2] ?? 0) - eye.z;
      const away = -(x * back.x + y * back.y + z * back.z);
      seen[i * 3] = columns / 2 + ((x * right.x + y * right.y + z * right.z) / away) * scale;
      seen[i * 3 + 1] = rows / 2 - ((x * up.x + y * up.y + z * up.z) / away) * scale;
      seen[i * 3 + 2] = away;
    }
    for (let t = 0; t < triangles.length; t += 3) {
      const [a = 0, b = 0, c = 0] = [triangles[t], triangles[t + 1], triangles[t + 2]].map(
        (corner) => (corner ?? 0) * 3,
      );
      const [ax = 0, ay = 0, az = 0] = seen.subarray(a, a + 3);
      const [bx = 0, by = 0, bz = 0] = seen.subarray(b, b + 3);
      const [cx = 0, cy = 0, cz = 0] = seen.subarray(c, c + 3);
      if (az <= 0.02 || bz <= 0.02 || cz <= 0.02) continue;
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (area === 0) continue;
      const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
      const far = Math.min(columns - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
      const low = Math.min(rows - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let row = top; row <= low; row += 1) {
        const y = row + 0.5;
        for (let column = left; column <= far; column += 1) {
          const x = column + 0.5;
          const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area;
          const v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area;
          const w = 1 - u - v;
          if (u < 0 || v < 0 || w < 0) continue;
          const away = u * az + v * bz + w * cz;
          const place = row * columns + column;
          if (away < (depth[place] ?? 0)) {
            depth[place] = away;
            owner[place] = number;
            inMarked[place] = picked?.[t / 3] ?? 0;
          }
        }
      }
    }
  });
  const pixels = new Map<string, number>();
  const count = (id: string): void => {
    pixels.set(id, (pixels.get(id) ?? 0) + STEP * STEP);
  };
  owner.forEach((number, place) => {
    const id = view.shown[number];
    if (id === undefined) return;
    count(id);
    if (inMarked[place] === 1) count(MARKED);
  });
  return pixels;
}
