import { describe, expect, it } from 'vitest';
import type { AssetManifest } from '@/domain/assets/manifest';
import { chooseLevels, wantsLightModel } from './modelFiles';

const lod = (level: number): AssetManifest['files'][number]['lods'][number] => ({
  level,
  file: `skeletal/skeleton.lod${level}.glb`,
  sizeBytes: 1000 * (3 - level),
  triangles: 100 * (3 - level),
});

const manifest = (levels: readonly number[]): AssetManifest => ({
  schemaVersion: 1,
  units: 'metres',
  upAxis: 'Y',
  forwardAxis: '+Z',
  files: [
    {
      id: 'skeletal',
      systemId: 'system.skeletal',
      nodeIds: ['bone.femur.left'],
      lods: levels.map(lod),
      geometryCompression: 'meshopt',
      textureCompression: 'none',
      core: true,
      licence: { name: 'Test licence', holder: 'Nobody' },
    },
  ],
});

describe('choosing the model files', () => {
  it('starts with the middle level and adds the full one afterwards', () => {
    const plan = chooseLevels(manifest([2, 0, 1]), 'system.skeletal', false, '/app/');
    expect(plan?.first).toEqual({
      url: '/app/assets/skeletal/skeleton.lod1.glb',
      sizeBytes: 2000,
      level: 1,
    });
    expect(plan?.detail?.level).toBe(0);
  });

  it('gives a light device the lightest level and nothing more', () => {
    const plan = chooseLevels(manifest([0, 1, 2]), 'system.skeletal', true, '/');
    expect(plan?.first.level).toBe(2);
    expect(plan?.detail).toBeUndefined();
  });

  it('works with a single level', () => {
    expect(chooseLevels(manifest([0]), 'system.skeletal', false, '/')).toEqual({
      first: { url: '/assets/skeletal/skeleton.lod0.glb', sizeBytes: 3000, level: 0 },
    });
  });

  it('has no plan for a system without model files', () => {
    expect(chooseLevels(manifest([0, 1]), 'system.muscular', false, '/')).toBeNull();
  });

  it('treats a device as light by its graphics and by the quality setting', () => {
    expect(wantsLightModel('auto', false)).toBe(false);
    expect(wantsLightModel('auto', true)).toBe(true);
    expect(wantsLightModel('low', false)).toBe(true);
    // "High" asks for the full model even where the browser draws without a graphics chip.
    expect(wantsLightModel('high', true)).toBe(false);
  });
});
