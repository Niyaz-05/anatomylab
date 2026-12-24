import { describe, expect, it } from 'vitest';
import { trailEndFor } from './trail';

const FEMUR = 'bone.femur.left';
const THIGH = 'group.bones-of-thigh-and-leg.left';

describe('path in the top bar', () => {
  it('ends at the selection, and there is none without a selection', () => {
    expect(trailEndFor(FEMUR, undefined)).toBe(FEMUR);
    expect(trailEndFor(undefined, FEMUR)).toBeUndefined();
    expect(trailEndFor(undefined, undefined)).toBeUndefined();
    expect(trailEndFor(FEMUR, FEMUR)).toBe(FEMUR);
  });

  it('keeps its lower levels when a level above is selected', () => {
    // Research screenshot 12_35: the femur path stayed with Skeletal System selected.
    expect(trailEndFor('system.skeletal', FEMUR)).toBe(FEMUR);
    expect(trailEndFor(THIGH, FEMUR)).toBe(FEMUR);
    // ...and going down the same path again keeps it too.
    expect(trailEndFor('group.femur.left', FEMUR)).toBe(FEMUR);
  });

  it('starts again for a selection that is not on the path', () => {
    expect(trailEndFor('bone.femur.right', FEMUR)).toBe('bone.femur.right');
    expect(trailEndFor('feature.femur.head.left', FEMUR)).toBe('feature.femur.head.left');
    expect(trailEndFor(FEMUR, THIGH)).toBe(FEMUR);
    expect(trailEndFor(FEMUR, 'no.such.node')).toBe(FEMUR);
  });
});
