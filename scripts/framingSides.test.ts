import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadAnatomy } from '../src/domain/hierarchy/load';
import { OBSERVED_SIDE_IDS, observedSide } from '../src/features/viewport/framingSides';
import { sideFor } from '../src/viewer/framing';
import { summarizeGlb } from './lib/glb';

/**
 * The side a structure is shown from is written down where the reference was
 * seen to do it (ADD-37); everything else follows a rule (`sideFor`). The
 * research addendum says that the rule agrees with every observation
 * (ADD-38). This test holds the model to that: it reads the real model file,
 * so it lives here and not beside the code.
 */

interface Manifest {
  files: { systemId: string; lods: { level: number; file: string }[] }[];
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const { table } = loadAnatomy(readJson('content/hierarchy/systems.json'), [
  readJson('content/hierarchy/skeletal.json'),
]);
const manifest = readJson('public/assets/manifest.json') as Manifest;
const skeleton = manifest.files.find((file) => file.systemId === 'system.skeletal');
const lod = skeleton?.lods.toSorted((a, b) => a.level - b.level)[0];
if (!lod)
  throw new Error('public/assets/manifest.json lists no skeleton; run "pnpm models:build".');

const boxes = new Map<string, Box3>();
const whole = new Box3();
for (const mesh of summarizeGlb(readFileSync(`public/assets/${lod.file}`)).meshes) {
  if (!mesh.min || !mesh.max) continue;
  const box = new Box3(new Vector3(...mesh.min), new Vector3(...mesh.max));
  boxes.set(mesh.name, box);
  whole.union(box);
}
const middleZ = (whole.min.z + whole.max.z) / 2;
const WHOLE_SKELETON = 'system.skeletal';

function boxOf(nodeId: string): Box3 {
  const box = new Box3();
  for (const meshId of table.meshIds(nodeId)) {
    const own = boxes.get(meshId);
    if (own) box.union(own);
  }
  return box;
}

describe('the side a structure is shown from', () => {
  it('knows every structure of the list', () => {
    expect(OBSERVED_SIDE_IDS.length).toBeGreaterThan(30);
    for (const id of OBSERVED_SIDE_IDS) {
      expect(table.has(id), id).toBe(true);
      expect(boxOf(id).isEmpty(), `${id} has a shape`).toBe(false);
    }
  });

  it('follows a rule that agrees with what was seen in the reference (ADD-38)', () => {
    const disagreeing = OBSERVED_SIDE_IDS.filter(
      (id) => sideFor(boxOf(id), middleZ) !== observedSide(id),
    );
    // The whole skeleton is shown from behind (ADD-43). Its middle is the middle
    // of the body, so no line through the body can say that; the list has to.
    expect(disagreeing).toEqual([WHOLE_SKELETON]);
    expect(observedSide(WHOLE_SKELETON)).toBe('behind');
  });

  it('treats left and right alike (ADD-38)', () => {
    expect(observedSide('bone.tibia.right')).toBe('behind');
    expect(observedSide('bone.parietal-bone.right')).toBe('behind');
    expect(observedSide('group.bones-of-foot.right')).toBe('front');
    for (const id of OBSERVED_SIDE_IDS) {
      const twin = table.twin(id);
      if (twin) expect(sideFor(boxOf(twin.id), middleZ), twin.id).toBe(observedSide(id));
    }
  });

  it('leaves structures that were not seen to the rule', () => {
    expect(observedSide('bone.ulna.left')).toBeUndefined();
    expect(sideFor(boxOf('bone.ulna.left'), middleZ)).toBe('behind');
    expect(sideFor(boxOf('bone.frontal-bone'), middleZ)).toBe('front');
  });
});
