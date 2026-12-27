import { describe, expect, it, vi } from 'vitest';
import { viewportTokens } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import { loadNodeContent } from '@/features/anatomy/content';
import type { ViewerHandle } from '@/viewer';
import { meshesNamed } from './placeRules';
import { poreAt } from './pores';
import { paintOf, regionMeshIds, regionsOf } from './regions';
import { sectionAt, sliceLevelsOf } from './slices';

const node = (id: string) => table.require(id);
const FEMUR = node('bone.femur.left');

describe('the places of a bone', () => {
  it('are listed by name, each with the ID of its node', async () => {
    const content = await loadNodeContent('bone.femur');
    for (const family of ['parts', 'surfaces', 'landmarks'] as const) {
      const regions = regionsOf(FEMUR, content, family);
      const names = regions.map((region) => region.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      for (const region of regions) expect(table.has(region.id), region.id).toBe(true);
    }
    expect(regionsOf(FEMUR, content, 'parts').map((region) => region.id)).toContain(
      'part.femur.head.left',
    );
    // The right bone has the same places under its own IDs.
    const right = regionsOf(node('bone.femur.right'), content, 'parts');
    expect(right.map((region) => region.id)).toContain('part.femur.head.right');
  });

  it('list the joint surfaces of a bone among its surfaces, each once (D-70)', async () => {
    const content = await loadNodeContent('bone.femur');
    const surfaces = regionsOf(FEMUR, content, 'surfaces');
    expect(surfaces.map((region) => region.name)).toEqual([
      'Head of Femur',
      'Lateral Condyle of Femur',
      'Medial Condyle of Femur',
      'Patellar Surface of Femur',
      'Popliteal Surface',
    ]);
    // The patellar surface is written about, so it has that text and the mesh of the joint surface.
    const patellar = surfaces.find((region) => region.name === 'Patellar Surface of Femur');
    expect(patellar?.shape).toEqual({
      kind: 'patch',
      meshId: 'feature.femur.patellar-surface.left',
    });
    expect(patellar?.text).toMatch(/patella glides/);
    // The others say what they meet.
    expect(surfaces[0]?.text).toMatch(/It meets: /);
    // The view shows them with the bone; the parts need the bone only.
    expect(regionMeshIds(FEMUR, surfaces)).toHaveLength(5);
    expect(regionMeshIds(FEMUR, regionsOf(FEMUR, content, 'parts'))).toEqual(['bone.femur.left']);
  });

  it('name other structures without their side: the same side, or the twin', () => {
    const left = node('bone.parietal-bone.left');
    expect(meshesNamed(table, ['bone.temporal-bone'], left)).toEqual(['bone.temporal-bone.left']);
    expect(meshesNamed(table, ['bone.parietal-bone'], left)).toEqual(['bone.parietal-bone.right']);
    expect(meshesNamed(table, ['bone.frontal-bone'], left)).toEqual(['bone.frontal-bone']);
    // A bone of the midline means both sides.
    expect(meshesNamed(table, ['bone.clavicle'], node('bone.sternum'))).toEqual([
      'bone.clavicle.left',
      'bone.clavicle.right',
    ]);
    expect(meshesNamed(table, ['bone.no-such-bone'], left)).toEqual([]);
  });
});

describe('what is painted for a list', () => {
  const { regionChosen, regionOther, partTints } = viewportTokens;

  it('gives every part a tint of its own and the chosen one the colour of the selection', async () => {
    const content = await loadNodeContent('bone.femur');
    const parts = regionsOf(FEMUR, content, 'parts');
    const paint = paintOf(FEMUR, parts, 'part.femur.neck.left');
    expect(paint).toMatchObject({ meshId: 'bone.femur.left', mirrored: false, patches: [] });
    // In the order of the content file, whose last part takes the rest.
    expect(paint?.areas.at(-1)?.area).toEqual({ type: 'rest' });
    expect(paint?.areas.map((area) => area.colour)).toEqual([
      partTints[0],
      regionChosen,
      partTints[2],
      partTints[3],
      partTints[4],
    ]);
    expect(paint?.areas.filter((area) => area.chosen)).toHaveLength(1);
    // Another choice is another paint; the tints of the rest stay.
    const other = paintOf(FEMUR, parts, 'part.femur.head.left');
    expect(other?.key).not.toBe(paint?.key);
    expect(other?.areas[2]?.colour).toBe(partTints[2]);
    expect(paintOf(node('bone.femur.right'), parts, null)?.mirrored).toBe(true);
  });

  it('tints the places of the other lists alike and paints the chosen one first', async () => {
    const content = await loadNodeContent('bone.humerus');
    const humerus = node('bone.humerus.left');
    const landmarks = regionsOf(humerus, content, 'landmarks');
    const paint = paintOf(humerus, landmarks, 'landmark.humerus.olecranon-fossa.left');
    expect(paint?.areas[0]).toMatchObject({ colour: regionChosen, chosen: true });
    for (const area of paint?.areas.slice(1) ?? []) {
      expect(area).toMatchObject({ colour: regionOther, chosen: false });
    }
    // Two landmarks are joint surfaces, which have meshes of their own.
    expect(paint?.patches).toEqual([
      { meshId: 'feature.humerus.capitulum.left', colour: regionOther },
      { meshId: 'feature.humerus.trochlea.left', colour: regionOther },
    ]);
  });

  it('marks the measuring points of the skull, the chosen one apart', async () => {
    const content = await loadNodeContent('bone.parietal-bone');
    const parietal = node('bone.parietal-bone.left');
    const points = regionsOf(parietal, content, 'craniometrics');
    const paint = paintOf(parietal, points, 'point.parietal-bone.bregma.left');
    expect(paint?.points.filter((point) => point.chosen)).toEqual([
      {
        place: { type: 'meeting', meshIds: ['bone.frontal-bone', 'bone.parietal-bone.right'] },
        colour: regionChosen,
        chosen: true,
      },
    ]);
    expect(paint?.points).toHaveLength(4);
    expect(paintOf(parietal, [], null)).toBeUndefined();
  });
});

describe('the slices of a bone', () => {
  const handleFor = (height: number, section = vi.fn(() => [])): ViewerHandle => ({
    flushGesture: () => undefined,
    frame: () => null,
    snapshot: () => false,
    bounds: () => ({ min: [0, 1, 0], max: [0.1, 1 + height, 0.1] }),
    section,
  });

  it('are five for a short bone and seven for a long one, from the top down (D-71)', () => {
    const short = sliceLevelsOf(handleFor(0.1), node('bone.frontal-bone'));
    expect(short).toHaveLength(5);
    expect(short[0]).toBeCloseTo(1.09, 9);
    expect(short[4]).toBeCloseTo(1.01, 9);
    expect(sliceLevelsOf(handleFor(0.35), node('bone.tibia.left'))).toHaveLength(7);
    const nothing: ViewerHandle = { ...handleFor(0.1), bounds: () => null };
    expect(sliceLevelsOf(nothing, node('bone.tibia.left'))).toEqual([]);
  });

  it('are cut once, and again when the model has changed', () => {
    const section = vi.fn(() => []);
    const handle = handleFor(0.1, section);
    sectionAt(handle, 1.234, 0);
    sectionAt(handle, 1.234, 0);
    expect(section).toHaveBeenCalledTimes(1);
    sectionAt(handle, 1.234, 1);
    expect(section).toHaveBeenCalledTimes(2);
  });

  it('are filled with a pattern that repeats without a seam', () => {
    let sum = 0;
    for (let i = 0; i < 200; i += 1) {
      const at = i / 200;
      const pore = poreAt(at, 0.37);
      expect(pore).toBeGreaterThanOrEqual(0);
      expect(pore).toBeLessThanOrEqual(1);
      sum += pore;
      // The left edge goes on where the right one ends, and the top where the bottom ends.
      expect(poreAt(1 - 1e-7, at)).toBeCloseTo(poreAt(0, at), 3);
      expect(poreAt(at, 1 - 1e-7)).toBeCloseTo(poreAt(at, 0), 3);
    }
    // Neither solid nor empty.
    expect(sum / 200).toBeGreaterThan(0.15);
    expect(sum / 200).toBeLessThan(0.75);
  });
});
