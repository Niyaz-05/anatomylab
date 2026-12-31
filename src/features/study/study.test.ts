import { describe, expect, it } from 'vitest';
import { table } from '@/features/anatomy/anatomy';
import { columnWidthFor } from './layout';
import { presetsOf } from './presets';
import { isolateStage } from './stage';

const node = (id: string) => table.require(id);
const QUARTER = Math.PI / 2;

describe('the view presets of Isolate', () => {
  it('gives a single bone of one side six (ADD-109)', () => {
    const left = presetsOf(node('bone.femur.left'));
    expect(left.map((preset) => preset.label)).toEqual([
      'Anterior',
      'Lateral',
      'Posterior',
      'Medial',
      'Inferior',
      'Superior',
    ]);
    // The left of the model lies on +X: the eye goes there for the outer side
    // of a left bone, and to the opposite side for its inner one.
    expect(left[1]).toMatchObject({ theta: QUARTER, phi: QUARTER });
    expect(left[3]).toMatchObject({ theta: -QUARTER, phi: QUARTER });
    const right = presetsOf(node('bone.femur.right'));
    expect(right[1]).toMatchObject({ label: 'Lateral', theta: -QUARTER, phi: QUARTER });
    expect(right[3]).toMatchObject({ label: 'Medial', theta: QUARTER, phi: QUARTER });
  });

  it('gives a group of one side the first three only (ADD-78; INT-082, INT-093)', () => {
    for (const id of ['group.carpal-bones.left', 'group.bones-of-foot.left']) {
      expect(presetsOf(node(id)).map((preset) => preset.label)).toEqual([
        'Anterior',
        'Lateral',
        'Posterior',
      ]);
    }
  });

  it('begins the presets of the midline as the reference does, and goes on with our own', () => {
    const labels = presetsOf(node('bone.frontal-bone')).map((preset) => preset.label);
    // Seen: the first three (`06_21`).
    expect(labels.slice(0, 3)).toEqual(['Anterior', 'L.Lateral', 'Posterior']);
    // Ours: what follows, in the order seen at the thigh bone.
    expect(labels.slice(3)).toEqual(['R.Lateral', 'Inferior', 'Superior']);
  });

  it('looks level from the front and from behind, down from above and up from below', () => {
    const byId = new Map(presetsOf(node('bone.sternum')).map((preset) => [preset.id, preset]));
    expect(byId.get('anterior')).toMatchObject({ theta: 0, phi: QUARTER });
    expect(byId.get('posterior')).toMatchObject({ theta: Math.PI, phi: QUARTER });
    expect(byId.get('superior')?.phi).toBe(0);
    expect(byId.get('inferior')?.phi).toBe(Math.PI);
  });
});

describe('what Isolate shows (ADD-76)', () => {
  const surfacesOfRadius = table
    .children('group.radius.left')
    .filter((child) => child.kind === 'feature')
    .map((child) => child.id);

  it('shows a bone with its joint surfaces, and only the bone in the colour of the selection', () => {
    const stage = isolateStage('bone.radius.left');
    expect(surfacesOfRadius.length).toBeGreaterThan(0);
    expect([...stage.meshIds].sort()).toEqual(['bone.radius.left', ...surfacesOfRadius].sort());
    expect(stage.markedMeshIds).toEqual(['bone.radius.left']);
  });

  it('shows the group of a bone in its own colours', () => {
    const stage = isolateStage('group.radius.left');
    expect([...stage.meshIds].sort()).toEqual(['bone.radius.left', ...surfacesOfRadius].sort());
    expect(stage.markedMeshIds).toEqual([]);
  });

  it('shows a bone without joint surfaces in its own colour', () => {
    expect(isolateStage('bone.frontal-bone')).toMatchObject({
      meshIds: ['bone.frontal-bone'],
      markedMeshIds: [],
    });
  });

  it('shows every bone of a group, with the joint surfaces between them', () => {
    const stage = isolateStage('group.carpal-bones.left');
    expect(stage.markedMeshIds).toEqual([]);
    expect(stage.meshIds).toContain('bone.scaphoid-bone.left');
    expect(stage.meshIds.filter((id) => id.startsWith('bone.'))).toHaveLength(8);
    expect(stage.meshIds.some((id) => id.startsWith('feature.'))).toBe(true);
  });

  it('shows a muscle in its own red with the bones it is attached to (INT-178)', () => {
    const stage = isolateStage('muscle.long-head-of-biceps-brachii.left');
    expect(stage.markedMeshIds).toEqual([]);
    expect(stage.meshIds).toContain('muscle.long-head-of-biceps-brachii.left');
    expect(stage.meshIds.filter((id) => id.startsWith('bone.')).sort()).toEqual([
      'bone.radius.left',
      'bone.scapula.left',
    ]);
    // The bones come with their joint surfaces, as everywhere.
    expect(stage.meshIds).toEqual(expect.arrayContaining(surfacesOfRadius));
    // Both heads of the muscle stand with the same bones.
    const both = isolateStage('group.biceps-brachii.left').meshIds;
    expect(both.filter((id) => id.startsWith('muscle.'))).toHaveLength(2);
    expect(both.filter((id) => id.startsWith('bone.'))).toHaveLength(2);
  });

  it('shows a head that runs into the tendon of another one together with it', () => {
    const short = 'muscle.short-head-of-biceps-brachii.left';
    const stage = isolateStage(short);
    expect(stage.meshIds).toContain('muscle.long-head-of-biceps-brachii.left');
    // Coloured, so that the two can be told apart; the whole muscle needs no colour.
    expect(stage.markedMeshIds).toEqual([short]);
    expect(isolateStage('group.biceps-brachii.left').markedMeshIds).toEqual([]);
  });

  it('starts the view anew for another structure', () => {
    const femur = isolateStage('bone.femur.left');
    const tibia = isolateStage('bone.tibia.left');
    expect(femur.key).toBe('isolate:bone.femur.left');
    expect(tibia.key).not.toBe(femur.key);
  });
});

describe('the column of a study mode', () => {
  it('takes 28 % of the window, as in the reference (ADD-79)', () => {
    expect(columnWidthFor(882)).toBe(247);
    expect(columnWidthFor(1102)).toBe(309);
  });

  it('stays readable in a narrow window and does not grow with a very wide one', () => {
    expect(columnWidthFor(700)).toBe(216);
    expect(columnWidthFor(1920)).toBe(320);
    // A phone held upright: less than half of the width.
    expect(columnWidthFor(375)).toBe(169);
  });
});
