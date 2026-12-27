import type { AnatomyNode } from '@/domain/hierarchy/schema';

/**
 * The views a structure can be turned to in Isolate (F-15).
 *
 * Seen in the reference: a single bone of one side of the body has six,
 * Anterior, Lateral, Posterior, Medial, Inferior and Superior (ADD-109). A
 * group of several bones has the first three only (the foot, ADD-78). A bone
 * of the midline begins with Anterior, L.Lateral and Posterior; its strip was
 * never moved further.
 *
 * Our completion (not observed): what follows for the midline, in the order
 * the bones of one side have, with the other lateral view in place of Medial.
 */
export interface ViewPreset {
  readonly id: string;
  readonly label: string;
  /** The direction to look from, as the angles of the camera (see `ViewDirection`). */
  readonly theta: number;
  readonly phi: number;
}

const LEVEL = Math.PI / 2;
/** The left of the model lies on +X: a quarter turn puts the eye there. */
const FROM_LEFT = Math.PI / 2;

const ANTERIOR: ViewPreset = { id: 'anterior', label: 'Anterior', theta: 0, phi: LEVEL };
const POSTERIOR: ViewPreset = { id: 'posterior', label: 'Posterior', theta: Math.PI, phi: LEVEL };

// From above and from below the front of the body is at the top of the picture.
const INFERIOR: ViewPreset = { id: 'inferior', label: 'Inferior', theta: 0, phi: Math.PI };
const SUPERIOR: ViewPreset = { id: 'superior', label: 'Superior', theta: Math.PI, phi: 0 };

const MIDLINE: readonly ViewPreset[] = [
  ANTERIOR,
  { id: 'left-lateral', label: 'L.Lateral', theta: FROM_LEFT, phi: LEVEL },
  POSTERIOR,
  { id: 'right-lateral', label: 'R.Lateral', theta: -FROM_LEFT, phi: LEVEL },
  INFERIOR,
  SUPERIOR,
];

/** The views of a bone whose outer side is seen from `lateral`. */
const ofOneSide = (lateral: number): readonly ViewPreset[] => [
  ANTERIOR,
  { id: 'lateral', label: 'Lateral', theta: lateral, phi: LEVEL },
  POSTERIOR,
  { id: 'medial', label: 'Medial', theta: -lateral, phi: LEVEL },
  INFERIOR,
  SUPERIOR,
];
// Lateral is the outer side of the limb: the left one is seen from the left.
const LEFT = ofOneSide(FROM_LEFT);
const RIGHT = ofOneSide(-FROM_LEFT);
/** How many of them a group of several bones has: the first three. */
const OF_A_GROUP = 3;

export function presetsOf(node: AnatomyNode): readonly ViewPreset[] {
  if (node.side === 'none') return MIDLINE;
  const presets = node.side === 'L' ? LEFT : RIGHT;
  return node.kind === 'group' ? presets.slice(0, OF_A_GROUP) : presets;
}
