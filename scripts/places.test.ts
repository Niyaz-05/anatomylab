import { readFileSync } from 'node:fs';
import { type Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { readNodeContents } from '../content-src/files';
import type { NodeContent } from '../src/domain/content/schema';
import { loadAnatomy } from '../src/domain/hierarchy/load';
import type { AnatomyNode } from '../src/domain/hierarchy/schema';
import { meshesNamed, toPaintArea, toPaintPlace } from '../src/features/study/placeRules';
import { type AreaSubject, fieldOf } from '../src/viewer/regions/areas';
import { cutPolygon } from '../src/viewer/regions/paint';
import { placeOf } from '../src/viewer/regions/places';
import type { Vec3Tuple } from '../src/viewer/types';

/**
 * The content files say by rules where the places of a bone lie (D-69). The
 * rules were written against the model that ships; this test applies them to
 * it, so that a new model or a slip in a number cannot leave a place empty,
 * in the wrong half of a bone, or different on the two sides of the body. It
 * reads the model file, so it lives here and not beside the code.
 */

interface Manifest {
  files: { systemId: string; lods: { level: number; file: string }[] }[];
}
interface Mesh {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Three vertices for every triangle. */
  readonly triangles: Uint32Array;
  /** Share of the surface that belongs to each triangle; all together 1. */
  readonly shares: Float32Array;
  readonly min: Vec3Tuple;
  readonly max: Vec3Tuple;
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const { table } = loadAnatomy(readJson('content/hierarchy/systems.json'), [
  readJson('content/hierarchy/skeletal.json'),
]);
const lods =
  (readJson('public/assets/manifest.json') as Manifest).files.find(
    (file) => file.systemId === 'system.skeletal',
  )?.lods ?? [];
// The lightest level is what a browser without a graphics chip gets, and the
// quickest to read. That the finer levels have the same shape is checked by
// `pnpm assets:check`.
const lightest = lods.toSorted((a, b) => b.level - a.level)[0];

let model: Document;
const meshes = new Map<string, Mesh>();

function meshOf(meshId: string): Mesh | undefined {
  const known = meshes.get(meshId);
  if (known) return known;
  const primitive = model
    .getRoot()
    .listNodes()
    .find((node) => node.getName() === meshId)
    ?.getMesh()
    ?.listPrimitives()[0];
  const position = primitive?.getAttribute('POSITION');
  const normal = primitive?.getAttribute('NORMAL');
  const index = primitive?.getIndices();
  if (!position || !normal || !index) return undefined;
  const count = position.getCount();
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const element = [0, 0, 0];
  for (let i = 0; i < count; i += 1) {
    position.getElement(i, element);
    for (let k = 0; k < 3; k += 1) {
      const value = element[k] ?? 0;
      positions[i * 3 + k] = value;
      min[k] = Math.min(min[k] ?? value, value);
      max[k] = Math.max(max[k] ?? value, value);
    }
    normals.set(normal.getElement(i, element), i * 3);
  }
  const triangles = Uint32Array.from({ length: index.getCount() }, (_, i) => index.getScalar(i));
  const shares = new Float32Array(triangles.length / 3);
  let whole = 0;
  const at = (corner: number): Vec3Tuple => {
    const vertex = (triangles[corner] ?? 0) * 3;
    return [positions[vertex] ?? 0, positions[vertex + 1] ?? 0, positions[vertex + 2] ?? 0];
  };
  for (let t = 0; t < shares.length; t += 1) {
    const [a, b, c] = [at(t * 3), at(t * 3 + 1), at(t * 3 + 2)];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const area =
      Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) /
      2;
    shares[t] = area;
    whole += area;
  }
  for (let t = 0; t < shares.length; t += 1) shares[t] = (shares[t] ?? 0) / whole;
  const mesh: Mesh = { positions, normals, triangles, shares, min, max };
  meshes.set(meshId, mesh);
  return mesh;
}

function subjectOf(owner: AnatomyNode): AreaSubject & { readonly mesh: Mesh } {
  const mesh = meshOf(owner.meshIds[0] ?? '');
  if (!mesh) throw new Error(`${owner.id} has no mesh`);
  return {
    mesh,
    positions: mesh.positions,
    normals: mesh.normals,
    frame: { min: mesh.min, max: mesh.max, mirrored: owner.side === 'R' },
    others: (meshId) => meshOf(meshId)?.positions,
    centreOf: (meshIds) => {
      const boxes = meshIds.map(meshOf).filter((item): item is Mesh => item !== undefined);
      if (boxes.length === 0) return undefined;
      const middle = (k: 0 | 1 | 2): number =>
        (Math.min(...boxes.map((box) => box.min[k])) +
          Math.max(...boxes.map((box) => box.max[k]))) /
        2;
      return [middle(0), middle(1), middle(2)];
    },
  };
}

/** The size of a piece of a triangle, given by shares of its corners; the whole triangle is 1. */
function sizeOf(polygon: readonly number[]): number {
  let twice = 0;
  for (let i = 0; i < polygon.length; i += 3) {
    const j = (i + 3) % polygon.length;
    twice += (polygon[i] ?? 0) * (polygon[j + 1] ?? 0) - (polygon[j] ?? 0) * (polygon[i + 1] ?? 0);
  }
  return Math.abs(twice);
}

/**
 * How the surface of a bone is divided between places, as the painter does it:
 * a triangle is cut along the edge of a place, and the first place that covers
 * a spot has it. Returns the share of each place, and what is left over.
 */
function divide(fields: readonly Float32Array[], mesh: Mesh): { shares: number[]; left: number } {
  const shares = fields.map(() => 0);
  let left = 0;
  for (let t = 0; t < mesh.shares.length; t += 1) {
    let rest: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const share = mesh.shares[t] ?? 0;
    fields.forEach((field, place) => {
      if (rest.length < 9) return;
      const [a, b, c] = [0, 1, 2].map((k) => field[mesh.triangles[t * 3 + k] ?? 0] ?? 0);
      const { inside, outside } = cutPolygon(rest, a ?? 0, b ?? 0, c ?? 0);
      shares[place] = (shares[place] ?? 0) + share * sizeOf(inside);
      rest = outside;
    });
    left += share * sizeOf(rest);
  }
  return { shares, left };
}

/** The share of the surface of a bone that lies inside one place. */
const shareOf = (field: Float32Array, mesh: Mesh): number => divide([field], mesh).shares[0] ?? 0;

const contents = readNodeContents();
/** The bones a content file is about: one, or a left and a right one. */
const ownersOf = (content: NodeContent): AnatomyNode[] =>
  [content.key, `${content.key}.left`, `${content.key}.right`]
    .map((id) => table.get(id))
    .filter((node): node is AnatomyNode => node !== undefined && node.meshIds.length > 0);

beforeAll(async () => {
  if (!lightest) throw new Error('The manifest lists no skeleton; run "pnpm models:build".');
  await MeshoptDecoder.ready;
  model = await new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    .readBinary(new Uint8Array(readFileSync(`public/assets/${lightest.file}`)));
}, 60_000);

describe('the places of the content files on the model that ships', () => {
  it('finds every part, surface and landmark, and none of them everywhere', () => {
    let checked = 0;
    for (const content of contents) {
      for (const owner of ownersOf(content)) {
        const subject = subjectOf(owner);
        for (const family of ['parts', 'surfaces', 'landmarks'] as const) {
          for (const entry of content[family]) {
            const what = `${owner.id}: ${entry.key}`;
            if (entry.area.type === 'joint-surface') {
              const [meshId] = meshesNamed(table, [entry.area.structure], owner);
              expect(meshId && meshOf(meshId), what).toBeTruthy();
              continue;
            }
            const share = shareOf(
              fieldOf(toPaintArea(table, entry.area, owner), subject),
              subject.mesh,
            );
            // "The rest" is everything; it is painted last (see the next test).
            if (entry.area.type === 'rest') continue;
            expect(share, what).toBeGreaterThan(0.002);
            expect(share, what).toBeLessThan(family === 'landmarks' ? 0.25 : 0.75);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(40);
  });

  it('divides a bone with parts between them, so that nothing is left and none is empty', () => {
    for (const content of contents) {
      if (content.parts.length === 0) continue;
      for (const owner of ownersOf(content)) {
        const subject = subjectOf(owner);
        const fields = content.parts.map((entry) => {
          if (entry.area.type === 'joint-surface') throw new Error('A part is no joint surface');
          return fieldOf(toPaintArea(table, entry.area, owner), subject);
        });
        const { shares, left } = divide(fields, subject.mesh);
        expect(left, `${owner.id}: surface without a part`).toBeLessThan(0.001);
        content.parts.forEach((entry, i) => {
          expect(shares[i], `${owner.id}: ${entry.key}`).toBeGreaterThan(0.01);
        });
      }
    }
  });

  it('gives the left and the right bone of a pair the same places', () => {
    for (const content of contents) {
      const [left, right] = ownersOf(content);
      if (!left || !right) continue;
      for (const family of ['parts', 'surfaces', 'landmarks'] as const) {
        for (const entry of content[family]) {
          if (entry.area.type === 'joint-surface') continue;
          const { area } = entry;
          const [a, b] = [left, right].map((owner) => {
            const subject = subjectOf(owner);
            return shareOf(fieldOf(toPaintArea(table, area, owner), subject), subject.mesh);
          });
          // The two bones of a pair are not quite mirror images in the data set.
          const apart = Math.abs((a ?? 0) - (b ?? 0));
          expect(apart, `${content.key}: ${entry.key}`).toBeLessThan(0.01 + (a ?? 0) * 0.12);
        }
      }
    }
  });

  it('gives the two halves of a bone of the midline the same places', () => {
    let pairs = 0;
    for (const content of contents) {
      const [owner] = ownersOf(content);
      if (owner?.side !== 'none') continue;
      const subject = subjectOf(owner);
      for (const family of ['parts', 'surfaces', 'landmarks'] as const) {
        for (const entry of content[family]) {
          const twin = content[family].find(
            (other) =>
              entry.key.endsWith('-left') && other.key === entry.key.replace(/left$/, 'right'),
          );
          if (!twin || entry.area.type === 'joint-surface' || twin.area.type === 'joint-surface') {
            continue;
          }
          const [a, b] = [entry.area, twin.area].map((area) =>
            shareOf(fieldOf(toPaintArea(table, area, owner), subject), subject.mesh),
          );
          const apart = Math.abs((a ?? 0) - (b ?? 0));
          expect(apart, `${content.key}: ${entry.key}`).toBeLessThan(0.004 + (a ?? 0) * 0.15);
          pairs += 1;
        }
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });

  it('finds the sutures along the border of the bone, and the measuring points at its corners', () => {
    let points = 0;
    for (const content of contents) {
      for (const owner of ownersOf(content)) {
        const subject = subjectOf(owner);
        for (const suture of content.sutures) {
          const area = toPaintArea(
            table,
            { type: 'near', structures: suture.with, withinMm: suture.withinMm },
            owner,
          );
          const share = shareOf(fieldOf(area, subject), subject.mesh);
          // The shortest: a centimetre between the frontal and the lacrimal bone.
          expect(share, `${owner.id}: ${suture.key}`).toBeGreaterThan(0.001);
          expect(share, `${owner.id}: ${suture.key}`).toBeLessThan(0.25);
        }
        for (const point of content.craniometricPoints) {
          const place = toPaintPlace(table, point.place, owner);
          const found = placeOf(place, subject);
          expect(found, `${owner.id}: ${point.key}`).not.toBeNull();
          points += 1;
        }
      }
    }
    expect(points).toBeGreaterThan(0);
  });

  it('puts the Glabella on the front of the forehead, not on the wall behind it', () => {
    // The forehead is hollow, and the lightest level has few vertices in front:
    // the rule "furthest forward in a box" once found one inside.
    const content = contents.find((item) => item.key === 'bone.frontal-bone');
    const [owner] = content ? ownersOf(content) : [];
    const point = content?.craniometricPoints.find((item) => item.key === 'glabella');
    if (!owner || !point) throw new Error('No glabella');
    const subject = subjectOf(owner);
    const found = placeOf(toPaintPlace(table, point.place, owner), subject);
    expect(found?.[2]).toBeGreaterThan(subject.mesh.max[2] - 0.002);
    expect(Math.abs(found?.[0] ?? 1)).toBeLessThan(0.007);
  });

  it('puts Bregma in front of Lambda, both in the midline at the top of the skull', () => {
    const content = contents.find((item) => item.key === 'bone.parietal-bone');
    if (!content) throw new Error('No content for the parietal bone');
    for (const owner of ownersOf(content)) {
      const subject = subjectOf(owner);
      const at = (key: string): Vec3Tuple => {
        const point = content.craniometricPoints.find((item) => item.key === key);
        const found = point && placeOf(toPaintPlace(table, point.place, owner), subject);
        if (!found) throw new Error(`${owner.id} has no ${key}`);
        return found;
      };
      const [bregma, lambda, pterion, asterion] = [
        at('bregma'),
        at('lambda'),
        at('pterion'),
        at('asterion'),
      ];
      for (const middle of [bregma, lambda]) expect(Math.abs(middle[0])).toBeLessThan(0.008);
      expect(bregma[2]).toBeGreaterThan(lambda[2] + 0.08);
      // The other two lie at the side of the skull, further down.
      for (const side of [pterion, asterion]) {
        expect(Math.abs(side[0])).toBeGreaterThan(0.04);
        expect(side[1]).toBeLessThan(lambda[1]);
      }
      expect(pterion[2]).toBeGreaterThan(asterion[2] + 0.05);
    }
  });
});
