import type { RegionFamily } from '@/stores/study';
import { sideOfId, stripSide } from '@/domain/ids';

export interface PlaceSide {
  /** Degrees round the bone from its front to the left side of the body. */
  readonly turn: number;
  /** Degrees from straight above; 90 is level. */
  readonly tilt: number;
}

const FRONT: PlaceSide = { turn: 0, tilt: 90 };

/**
 * Turn and tilt for the places that are not seen best straight from the front,
 * written for the left bone of a pair. `scripts/quizzes.test.ts` measures on
 * the model that each place can be seen from its side.
 */
const SIDES: Readonly<Record<string, readonly [number, number]>> = {
  'bone.femur/parts/head': [-30, 60],
  'bone.femur/parts/medial-condyle': [-30, 100],
  'bone.femur/parts/lateral-condyle': [30, 100],
  'bone.femur/surfaces/patellar-surface': [0, 110],
  'bone.femur/surfaces/popliteal-surface': [180, 90],
  'bone.femur/landmarks/greater-trochanter': [60, 75],
  'bone.femur/landmarks/lesser-trochanter': [-150, 90],
  'bone.femur/landmarks/linea-aspera': [180, 90],
  'bone.frontal-bone/parts/nasal-part': [0, 120],
  'bone.frontal-bone/parts/orbital-part-left': [30, 140],
  'bone.frontal-bone/parts/orbital-part-right': [-30, 140],
  'bone.frontal-bone/parts/squamous-part': [0, 80],
  'bone.frontal-bone/surfaces/external-surface': [0, 80],
  'bone.frontal-bone/surfaces/internal-surface': [180, 90],
  'bone.frontal-bone/surfaces/orbital-surface-left': [30, 140],
  'bone.frontal-bone/surfaces/orbital-surface-right': [-30, 140],
  'bone.frontal-bone/landmarks/supraorbital-margin-left': [0, 120],
  'bone.frontal-bone/landmarks/supraorbital-margin-right': [0, 120],
  'bone.frontal-bone/landmarks/zygomatic-process-left': [60, 110],
  'bone.frontal-bone/landmarks/zygomatic-process-right': [-60, 110],
  'bone.frontal-bone/landmarks/fossa-for-lacrimal-gland-left': [-150, 150],
  'bone.frontal-bone/landmarks/fossa-for-lacrimal-gland-right': [150, 150],
  'bone.frontal-bone/landmarks/frontal-crest': [180, 90],
  'bone.frontal-bone/sutures/coronal-suture': [180, 90],
  'bone.frontal-bone/sutures/frontoethmoidal-suture': [0, 150],
  'bone.frontal-bone/sutures/frontolacrimal-suture-left': [-60, 120],
  'bone.frontal-bone/sutures/frontolacrimal-suture-right': [60, 120],
  'bone.frontal-bone/sutures/frontomaxillary-suture-left': [0, 120],
  'bone.frontal-bone/sutures/frontomaxillary-suture-right': [0, 120],
  'bone.frontal-bone/sutures/frontonasal-suture': [0, 110],
  'bone.frontal-bone/sutures/frontozygomatic-suture-left': [30, 130],
  'bone.frontal-bone/sutures/frontozygomatic-suture-right': [-30, 130],
  'bone.frontal-bone/sutures/sphenofrontal-suture': [180, 120],
  'bone.frontal-bone/craniometrics/bregma': [180, 60],
  'bone.frontal-bone/craniometrics/nasion': [0, 100],
  'bone.frontal-bone/craniometrics/dacryon-left': [-60, 120],
  'bone.frontal-bone/craniometrics/dacryon-right': [60, 120],
  'bone.frontal-bone/craniometrics/pterion-left': [120, 90],
  'bone.frontal-bone/craniometrics/pterion-right': [-120, 90],
  'bone.humerus/parts/head': [-120, 75],
  'bone.humerus/landmarks/capitulum': [0, 120],
  'bone.humerus/landmarks/trochlea': [180, 100],
  'bone.humerus/landmarks/medial-epicondyle': [-60, 90],
  'bone.humerus/landmarks/lateral-epicondyle': [60, 90],
  'bone.humerus/landmarks/greater-tubercle': [60, 75],
  'bone.humerus/landmarks/olecranon-fossa': [180, 90],
  'bone.parietal-bone/surfaces/external-surface': [90, 90],
  'bone.parietal-bone/surfaces/internal-surface': [-90, 90],
  'bone.parietal-bone/landmarks/parietal-eminence': [90, 90],
  'bone.parietal-bone/sutures/coronal-suture': [45, 75],
  'bone.parietal-bone/sutures/sagittal-suture': [-150, 60],
  'bone.parietal-bone/sutures/lambdoid-suture': [150, 90],
  'bone.parietal-bone/sutures/squamous-suture': [90, 100],
  'bone.parietal-bone/craniometrics/bregma': [0, 75],
  'bone.parietal-bone/craniometrics/lambda': [-150, 90],
  'bone.parietal-bone/craniometrics/pterion': [30, 120],
  'bone.parietal-bone/craniometrics/asterion': [150, 130],
  'bone.patella/surfaces/articular-surface': [180, 90],
  'bone.patella/landmarks/base': [0, 60],
  'bone.patella/landmarks/apex': [0, 110],
  'bone.sternum/parts/xiphoid-process': [0, 100],
  'bone.sternum/surfaces/posterior-surface': [180, 90],
  'bone.sternum/landmarks/jugular-notch': [0, 50],
  'bone.sternum/landmarks/clavicular-notch': [45, 60],
  'bone.sternum/landmarks/sternal-angle': [45, 90],
  'bone.sternum/landmarks/costal-notches': [75, 90],
};

/** From where a place of a bone is seen best. */
export function sideOfPlace(boneId: string, family: RegionFamily, key: string): PlaceSide {
  const side = SIDES[`${stripSide(boneId)}/${family}/${key}`];
  if (!side) return FRONT;
  const [turn, tilt] = side;
  return { turn: sideOfId(boneId) === 'R' ? -turn : turn, tilt };
}
