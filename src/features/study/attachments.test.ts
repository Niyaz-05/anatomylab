import { describe, expect, it } from 'vitest';
import type { AttachmentsFile } from '@/domain/content/attachments';
import { headsOf, table, tabsOf, wholeMuscleOf } from '@/features/anatomy/anatomy';
import { attachmentItems, attachmentPaint, attachmentStage, loadAttachments } from './attachments';

const node = (id: string) => table.require(id);
const SHORT = 'muscle.short-head-of-biceps-brachii.left';
const LONG = 'muscle.long-head-of-biceps-brachii.left';

describe('which muscles have origin and insertion', () => {
  it('takes the heads of one muscle together', () => {
    expect(wholeMuscleOf(node(SHORT))?.id).toBe('group.biceps-brachii.left');
    for (const id of [SHORT, LONG]) {
      expect(headsOf(node(id)).map((head) => head.id)).toEqual(
        expect.arrayContaining([SHORT, LONG]),
      );
      expect(headsOf(node(id))).toHaveLength(2);
    }
  });

  it('leaves a muscle that only shares a compartment with others by itself', () => {
    expect(headsOf(node('muscle.brachialis.left')).map((head) => head.id)).toEqual([
      'muscle.brachialis.left',
    ]);
  });

  it('offers the section O/I for muscles and for nothing else', () => {
    expect(tabsOf(node(SHORT))).toContain('attachments');
    for (const id of [
      'bone.femur.left',
      'system.muscular',
      'group.muscles-of-head',
      'group.biceps-brachii.left',
    ])
      expect(tabsOf(node(id))).not.toContain('attachments');
  });
});

describe('the list of origins and insertions (INT-164)', () => {
  it('names the shared insertion once and the origin of every head', async () => {
    const items = await loadAttachments(node(SHORT));
    expect(items.map((item) => item.name)).toEqual([
      'Insertion of Biceps Brachii Muscle',
      'Origin of Long Head of Biceps Brachii',
      'Origin of Short Head of Biceps Brachii',
    ]);
    const [insertion, , origin] = items;
    expect(insertion?.muscleIds).toHaveLength(2);
    // The short head ends in the tendon of the long one, which reaches the radius.
    expect(insertion?.places.map((place) => place.meshId)).toEqual(['bone.radius.left']);
    expect(origin?.muscleIds).toEqual([SHORT]);
    expect(origin?.places.map((place) => place.meshId)).toEqual(['bone.scapula.left']);
    expect(origin?.text).toContain('coracoid process');
    // The roughness of the radius lies on its inner side: the small picture is taken from there.
    expect(Math.sin(insertion?.placeDirection.theta ?? 0)).toBeLessThan(0);
  });

  it('still lists an end that reaches no bone, with its sentence and nothing to paint', () => {
    const id = 'muscle.risorius.left';
    const measured: AttachmentsFile = { schemaVersion: 1, generatedBy: 'test', muscles: {} };
    const items = attachmentItems(node(id), measured, new Map());
    expect(items.map((item) => item.name)).toEqual([
      'Insertion of Risorius Muscle',
      'Origin of Risorius Muscle',
    ]);
    expect(items[0] && attachmentPaint(items[0])).toBeUndefined();
  });
});

describe('the stage of the viewer', () => {
  it('shows the muscle on the skeleton, and only its bones when it is taken away', async () => {
    const items = await loadAttachments(node(SHORT));
    const origin = items[2]?.id ?? '';
    const stage = attachmentStage(node(SHORT), items, origin, false);
    expect(stage.meshIds).toEqual(expect.arrayContaining([SHORT, LONG, 'bone.femur.right']));
    expect(stage.markedMeshIds).toEqual([SHORT]);
    expect(stage.paint?.also?.map(({ meshId }) => meshId)).toEqual(['bone.scapula.left']);
    expect(stage.opening?.meshIds).toHaveLength(2);

    const bare = attachmentStage(node(SHORT), items, origin, true);
    expect([...bare.meshIds].sort()).toEqual(['bone.radius.left', 'bone.scapula.left']);
    expect(bare.markedMeshIds).toEqual([]);
    // The view stays where it is.
    expect(bare.key).toBe(stage.key);
  });
});
