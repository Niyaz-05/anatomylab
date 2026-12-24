import { twinIdOf } from '@/domain/ids';

/**
 * From which side the reference shows a structure that is chosen in its tree,
 * for the structures where that was seen (ADD-37). The side belongs to the
 * structure: it was the same from whatever direction the view came.
 *
 * Structures that are not listed follow a rule that fits everything listed
 * here (see `sideFor` in the viewer): behind, when the structure lies in the
 * back half of the body. Two entries are within a millimetre of that line in
 * our model (the kneecap and the axial skeleton), which is why what was seen
 * is written down and not left to the rule.
 *
 * Where a bone has a group row and a bone row, both get the side that was
 * seen for one of them; left and right behave alike (ADD-38), so one side of
 * the body stands for both.
 *
 * The whole skeleton is the one entry the rule cannot give: its middle is the
 * middle of the body, and the reference shows it from behind (ADD-43).
 */
const OBSERVED_SIDE: Readonly<Record<string, 'front' | 'behind'>> = {
  'bone.sternum': 'front',
  'group.mandible': 'front',
  'bone.mandible': 'front',
  'group.appendicular-skeleton': 'front',
  'group.bones-of-hand.left': 'front',
  'group.carpal-bones.left': 'front',
  'group.bones-of-lower-limb.left': 'front',
  'group.bones-of-free-part-of-lower-limb.left': 'front',
  'group.patella.left': 'front',
  'bone.patella.left': 'front',
  'group.bones-of-foot.left': 'front',

  'system.skeletal': 'behind',
  'group.axial-skeleton': 'behind',
  'bone.parietal-bone.left': 'behind',
  'group.atlas': 'behind',
  'bone.atlas': 'behind',
  'group.thoracic-vertebra-6': 'behind',
  'bone.thoracic-vertebra-6': 'behind',
  'group.rib-6.left': 'behind',
  'bone.rib-6.left': 'behind',
  'group.scapula.left': 'behind',
  'bone.scapula.left': 'behind',
  'group.clavicle.left': 'behind',
  'bone.clavicle.left': 'behind',
  'group.humerus.left': 'behind',
  'bone.humerus.left': 'behind',
  'group.radius.left': 'behind',
  'bone.radius.left': 'behind',
  'group.hip-bone.left': 'behind',
  'group.femur.left': 'behind',
  'bone.femur.left': 'behind',
  'group.tibia.left': 'behind',
  'bone.tibia.left': 'behind',
  'group.fibula.left': 'behind',
  'bone.fibula.left': 'behind',
  'group.calcaneus.left': 'behind',
  'bone.calcaneus.left': 'behind',
};

/** The side the reference was seen to show a structure from, if it was seen. */
export function observedSide(nodeId: string): 'front' | 'behind' | undefined {
  const own = OBSERVED_SIDE[nodeId];
  if (own) return own;
  const twinId = twinIdOf(nodeId);
  return twinId === undefined ? undefined : OBSERVED_SIDE[twinId];
}

/** Every structure with an observed side: for the test that checks the rule against them. */
export const OBSERVED_SIDE_IDS: readonly string[] = Object.keys(OBSERVED_SIDE);
