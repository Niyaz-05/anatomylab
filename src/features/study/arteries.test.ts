import { describe, expect, it } from 'vitest';
import { table, tabsOf } from '@/features/anatomy/anatomy';
import { arteriesOf } from '@/features/anatomy/supplyFile';
import { supplyMeshes, supplyStage } from './arteries';
import { FROM_THE_FRONT } from './views';

const soleus = table.require('muscle.soleus.left');
const head = table.require('muscle.sternocostal-head-of-pectoralis-major.right');
const diaphragm = table.require('muscle.diaphragm');

describe('the arteries of a muscle (F-53, INT-172)', () => {
  it('are a tab of the muscles the model has an artery for', () => {
    expect(tabsOf(soleus)).toContain('arteries');
    expect(tabsOf(table.require('muscle.deep-part-of-masseter.left'))).not.toContain('arteries');
    expect(tabsOf(table.require('bone.femur.left'))).not.toContain('arteries');
  });

  it('lie on the side of the muscle, or on both for one in the middle', () => {
    expect(supplyMeshes(soleus).own).toEqual([
      'artery.posterior-tibial-artery.left',
      'artery.fibular-artery.left',
    ]);
    expect(supplyMeshes(head).before).toContain('artery.axillary-artery.right');
    expect(supplyMeshes(head).before).not.toContain('artery.axillary-artery.left');
    expect(supplyMeshes(diaphragm).own).toEqual(
      expect.arrayContaining([
        'artery.inferior-phrenic-artery.left',
        'artery.inferior-phrenic-artery.right',
      ]),
    );
  });

  it('are named also when the model lacks them', () => {
    const lacking = arteriesOf(diaphragm.id).filter(({ node }) => node === undefined);
    expect(lacking.map(({ name }) => name)).toEqual([
      'Superior Phrenic Arteries',
      'Pericardiacophrenic Artery',
    ]);
  });

  it('stand with the muscle and its bones, or in the translucent body', () => {
    const isolated = supplyStage(soleus, 'isolate', FROM_THE_FRONT, false);
    expect(isolated.meshIds).toEqual(expect.arrayContaining(['bone.tibia.left', soleus.id]));
    expect(isolated.fadedMeshIds).toEqual([]);
    expect(isolated.markedMeshIds).toEqual([soleus.id]);
    expect(isolated.marks?.get('artery.fibular-artery.left')).toBe('supply');

    const highlighted = supplyStage(soleus, 'highlight', FROM_THE_FRONT, false);
    expect(highlighted.key).toBe(isolated.key);
    expect(highlighted.meshIds).not.toContain('bone.tibia.left');
    expect(highlighted.fadedMeshIds).toContain('bone.tibia.left');
    expect(highlighted.fadedMeshIds).not.toContain(soleus.id);
  });

  it('can be seen through the muscle', () => {
    for (const path of ['isolate', 'highlight'] as const) {
      const stage = supplyStage(soleus, path, FROM_THE_FRONT, true);
      expect(stage.meshIds).not.toContain(soleus.id);
      expect(stage.fadedMeshIds).toContain(soleus.id);
      expect(stage.markedMeshIds).toEqual([soleus.id]);
    }
  });
});
