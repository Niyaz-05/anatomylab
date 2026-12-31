/**
 * The movements that can be watched, and which muscles make them (F-51,
 * INT-162). Written for this project from general anatomical knowledge and not
 * checked by anybody with training, as the Quick Facts (facts.ts).
 *
 * The angles are those of the joint: 0 is the anatomical position, except for
 * the forearm, which turns from the middle position (thumb to the front).
 */
export type JointId =
  | 'elbow'
  | 'forearm-out'
  | 'forearm-in'
  | 'shoulder-flexion'
  | 'shoulder-extension'
  | 'shoulder-abduction'
  | 'shoulder-lateral'
  | 'shoulder-medial'
  | 'knee';

/**
 * How a muscle passes the joint (src/viewer/motion/bend.ts): along the limb
 * and past it, drawn from the trunk after its end, or round the joint. For the last:
 * over which part of its length.
 */
type Way = 'past' | 'drawn' | readonly [begin: number, end: number];
const ROUND: Way = [0, 1];
/** Its upper end lies close above the joint, and nearly all of it goes with the limb. */
const TOP: Way = [0, 0.3];
/** Only the last piece goes with the limb. */
const TAIL: Way = [0.75, 1];

export interface MotionSource {
  readonly id: string;
  readonly name: string;
  readonly readout: string;
  readonly joint: JointId;
  readonly from: number;
  readonly to: number;
  readonly range: string;
  readonly note?: string;
  readonly facing: number;
  readonly muscles: Readonly<Record<string, Way>>;
  /** How much of the turn the moving end of the muscles makes; 1 without this. */
  readonly share?: number;
}

/** How far the kneecap goes with the leg: it slides in front of the thigh bone. */
export const KNEECAP = 0.62;

const GIRDLE =
  'Beyond 90° the shoulder blade turns as well. Only the shoulder joint itself is shown.';

/** In the order of the lists: shoulder, forearm, elbow, as in the reference (`15_11`). */
export const MOTIONS: readonly MotionSource[] = [
  {
    id: 'shoulder-flexion',
    name: 'Shoulder Flexion',
    readout: 'Flexion',
    joint: 'shoulder-flexion',
    from: 0,
    to: 90,
    range: '0°–180°',
    note: GIRDLE,
    facing: 60,
    muscles: {
      'clavicular-part-of-deltoid': ROUND,
      'clavicular-head-of-pectoralis-major': 'drawn',
      coracobrachialis: TOP,
      'long-head-of-biceps-brachii': TOP,
      'short-head-of-biceps-brachii': TOP,
    },
  },
  {
    id: 'shoulder-extension',
    name: 'Shoulder Extension',
    readout: 'Extension',
    joint: 'shoulder-extension',
    from: 0,
    to: 50,
    range: '0°–50°',
    facing: 120,
    muscles: {
      'scapular-spinal-part-of-deltoid': ROUND,
      'latissimus-dorsi': 'drawn',
      'teres-major': 'drawn',
      'long-head-of-triceps-brachii': TOP,
    },
  },
  {
    id: 'shoulder-abduction',
    name: 'Shoulder Abduction',
    readout: 'Abduction',
    joint: 'shoulder-abduction',
    from: 0,
    to: 90,
    range: '0°–180°',
    note: GIRDLE,
    facing: 180,
    muscles: { 'acromial-part-of-deltoid': ROUND, supraspinatus: ROUND },
  },
  {
    id: 'shoulder-lateral-rotation',
    name: 'Shoulder Lateral Rotation',
    readout: 'Lateral Rotation',
    joint: 'shoulder-lateral',
    from: 0,
    to: 80,
    range: '0°–80°',
    facing: 135,
    muscles: {
      infraspinatus: ROUND,
      'teres-minor': ROUND,
      'scapular-spinal-part-of-deltoid': ROUND,
    },
  },
  {
    id: 'shoulder-medial-rotation',
    name: 'Shoulder Medial Rotation',
    readout: 'Medial Rotation',
    joint: 'shoulder-medial',
    from: 0,
    to: 70,
    range: '0°–70°',
    facing: 45,
    muscles: {
      subscapularis: 'drawn',
      'teres-major': 'drawn',
      'latissimus-dorsi': 'drawn',
      'clavicular-head-of-pectoralis-major': 'drawn',
      'sternocostal-head-of-pectoralis-major': 'drawn',
      'clavicular-part-of-deltoid': ROUND,
    },
  },
  {
    id: 'forearm-supination',
    name: 'Forearm Supination',
    readout: 'Supination',
    joint: 'forearm-out',
    from: 0,
    to: 85,
    range: '0°–85°',
    note: 'It begins in the middle position, with the thumb to the front.',
    facing: 30,
    muscles: {
      'long-head-of-biceps-brachii': TAIL,
      'short-head-of-biceps-brachii': TAIL,
      supinator: ROUND,
    },
  },
  {
    id: 'forearm-pronation',
    name: 'Forearm Pronation',
    readout: 'Pronation',
    joint: 'forearm-in',
    from: 0,
    to: 80,
    range: '0°–80°',
    note: 'It begins in the middle position, with the thumb to the front.',
    // From the side of the palm: the muscles lie there, and behind the bones from anywhere else.
    facing: -50,
    muscles: {
      'humeral-head-of-pronator-teres': ROUND,
      'ulnar-head-of-pronator-teres': ROUND,
      'pronator-quadratus': ROUND,
    },
  },
  {
    id: 'elbow-flexion',
    name: 'Elbow Flexion',
    readout: 'Flexion',
    joint: 'elbow',
    from: 0,
    to: 150,
    range: '0°–150°',
    facing: 60,
    muscles: {
      'long-head-of-biceps-brachii': 'past',
      'short-head-of-biceps-brachii': 'past',
      brachialis: 'past',
      brachioradialis: 'past',
      'humeral-head-of-pronator-teres': 'past',
    },
  },
  {
    id: 'elbow-extension',
    name: 'Elbow Extension',
    readout: 'Flexion',
    joint: 'elbow',
    from: 150,
    to: 0,
    range: '150°–0°',
    facing: 120,
    muscles: {
      'long-head-of-triceps-brachii': TAIL,
      'lateral-head-of-triceps-brachii': TAIL,
      'medial-head-of-triceps-brachii': TAIL,
      anconeus: ROUND,
    },
  },
  {
    id: 'knee-flexion',
    name: 'Knee Flexion',
    readout: 'Flexion',
    joint: 'knee',
    from: 0,
    to: 135,
    range: '0°–135°',
    facing: 120,
    muscles: {
      'long-head-of-biceps-femoris': 'past',
      'short-head-of-biceps-femoris': 'past',
      semitendinosus: 'past',
      semimembranosus: 'past',
      gracilis: 'past',
      sartorius: 'past',
      popliteus: ROUND,
    },
  },
  {
    id: 'knee-extension',
    name: 'Knee Extension',
    readout: 'Flexion',
    joint: 'knee',
    from: 135,
    to: 0,
    range: '135°–0°',
    facing: 60,
    share: KNEECAP,
    muscles: {
      'rectus-femoris': TAIL,
      'vastus-lateralis': TAIL,
      'vastus-intermedius': TAIL,
      'vastus-medialis': TAIL,
    },
  },
];
