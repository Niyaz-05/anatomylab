import { describe, expect, it } from 'vitest';
import { table } from '@/features/anatomy/anatomy';
import { motionsFile } from '@/features/anatomy/motionFile';
import { CYCLE, loadMotions, momentOf, motionsOf, motionStage, progressAt } from './motion';

const node = (id: string) => table.require(id);
const SHORT = 'muscle.short-head-of-biceps-brachii.left';
const LONG = 'muscle.long-head-of-biceps-brachii.left';

describe('the movements of a muscle (F-51, INT-162)', () => {
  it('are named after the whole muscle, one for each thing it does', async () => {
    const items = await loadMotions(node(SHORT));
    expect(items.map((item) => item.name)).toEqual([
      'Biceps Brachii – Shoulder Flexion',
      'Biceps Brachii – Forearm Supination',
      'Biceps Brachii – Elbow Flexion',
    ]);
  });

  it('belong to muscles that exist on both sides, at joints that were measured', () => {
    for (const motion of motionsFile.motions) {
      expect(motionsFile.joints[motion.joint], motion.id).toBeDefined();
      for (const { slug } of motion.muscles) {
        for (const side of ['left', 'right']) {
          expect(table.get(`${slug}.${side}`)?.kind, slug).toBe('muscle');
        }
      }
    }
  });

  it('are none for a bone or a muscle no movement is written for', () => {
    expect(motionsOf(node('bone.humerus.left'))).toEqual([]);
    expect(motionsOf(node('muscle.risorius.left'))).toEqual([]);
  });

  it('have every head that makes them, with both of its ends', async () => {
    for (const motion of motionsFile.motions) {
      for (const { slug } of motion.muscles) {
        for (const side of ['left', 'right']) {
          const items = await loadMotions(node(`${slug}.${side}`));
          const item = items.find(({ id }) => id === motion.id);
          expect(item?.muscleMeshIds, `${motion.id} of ${slug}.${side}`).toContain(
            `${slug}.${side}`,
          );
        }
      }
    }
  });
});

describe('the stage of a movement', () => {
  it('turns the forearm with the hand, and shows the muscle on the whole skeleton', async () => {
    const items = await loadMotions(node(LONG));
    const stage = motionStage(node(LONG), items, 'elbow-flexion');
    expect(stage.meshIds).toEqual(expect.arrayContaining([SHORT, LONG, 'bone.femur.right']));
    const [turning] = stage.motion?.turning ?? [];
    expect(turning?.meshIds).toEqual(
      expect.arrayContaining(['bone.radius.left', 'bone.ulna.left', 'bone.capitate-bone.left']),
    );
    expect(turning?.meshIds).not.toContain('bone.humerus.left');
    // The surfaces of the joint go with their bones (D-57).
    expect(turning?.meshIds).toContain('feature.radius.carpal-articular-surface.left');
  });

  it('begins with a straight arm, although the model stands a little bent', async () => {
    const [, , flexion] = await loadMotions(node(LONG));
    expect(flexion?.turnFor(0)).toBeCloseTo(-0.24, 1);
    expect(flexion?.stage.start).toBe(flexion?.turnFor(0));
  });
});

describe('the pace', () => {
  it('goes there and back and rests at both ends', () => {
    expect(progressAt(0)).toBe(0);
    expect(progressAt(1.3)).toBeCloseTo(0.5, 5);
    expect(progressAt(2.8)).toBe(1);
    expect(progressAt(CYCLE - 0.1)).toBeCloseTo(0, 5);
    expect(progressAt(CYCLE + 1.3)).toBeCloseTo(0.5, 5);
  });

  it('goes on from where the slider was left', () => {
    for (const progress of [0, 0.2, 0.75, 1]) {
      expect(progressAt(momentOf(progress))).toBeCloseTo(progress, 5);
    }
  });
});
