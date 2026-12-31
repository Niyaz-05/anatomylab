import type { NodeTable } from '@/domain/hierarchy/nodeTable';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { stripSide } from '@/domain/ids';

/**
 * From where a bone can be seen well among its neighbours: what is in view,
 * what the view is fitted to, and the side it is looked at from. A question
 * that marks a bone, and the answer to one that was not found, are shown this
 * way (our design, D-87). `scripts/quizzes.test.ts` measures on the model that
 * every bone can be seen in its scene.
 */
export interface Scene {
  readonly show: readonly string[];
  readonly frame: readonly string[];
  /** Degrees round the body from its front to its left; for a bone of the right side the other way. */
  readonly turn: number;
  /** Degrees from straight above; 90 is level. */
  readonly tilt: number;
}

/** Written for the left side of the body: `.left` stands for the side of the bone. */
interface SceneRule extends Scene {
  /** The groups or bones this is for; the rule that names the nearest one counts. */
  readonly of: readonly string[];
}

const SKULL = ['group.bones-of-head'];
const COLUMN = ['group.vertebral-column'];
const CAGE = ['group.bones-of-thorax', 'group.thoracic-vertebrae'];
const HAND = ['group.bones-of-hand.left'];
const FOOT = ['group.bones-of-foot.left'];
const HIPS = ['group.hip-bone.left', 'group.hip-bone.right', 'bone.sacrum', 'bone.coccyx'];
const LEG = ['group.hip-bone.left', 'group.bones-of-free-part-of-lower-limb.left'];
const ARM = ['group.bones-of-upper-limb.left'];

const skull = (of: string[], turn: number, tilt = 90): SceneRule => ({
  of,
  show: SKULL,
  frame: SKULL,
  turn,
  tilt,
});

export const SCENE_RULES: readonly SceneRule[] = [
  skull(['group.bones-of-head'], 0),
  skull(['bone.occipital-bone'], 180),
  skull(['bone.parietal-bone', 'bone.temporal-bone', 'bone.sphenoid-bone'], 90),
  skull(['bone.zygomatic-bone', 'bone.maxilla', 'bone.lacrimal-bone'], 45),
  {
    of: ['bone.hyoid-bone'],
    show: ['group.bones-of-head', 'bone.hyoid-bone', 'group.cervical-vertebrae'],
    frame: ['bone.mandible', 'bone.hyoid-bone', 'group.cervical-vertebrae'],
    turn: 50,
    tilt: 95,
  },
  {
    of: ['group.vertebral-column'],
    show: COLUMN,
    frame: COLUMN,
    turn: 130,
    tilt: 90,
  },
  {
    of: ['group.cervical-vertebrae'],
    show: COLUMN,
    frame: ['group.cervical-vertebrae', 'bone.thoracic-vertebra-1'],
    turn: 120,
    tilt: 85,
  },
  {
    of: ['group.thoracic-vertebrae'],
    show: COLUMN,
    frame: ['group.thoracic-vertebrae'],
    turn: 130,
    tilt: 90,
  },
  {
    of: ['group.lumbar-vertebrae'],
    show: COLUMN,
    frame: ['group.lumbar-vertebrae', 'bone.sacrum'],
    turn: 130,
    tilt: 90,
  },
  {
    of: ['bone.sacrum', 'bone.coccyx'],
    show: HIPS,
    frame: ['bone.sacrum', 'bone.coccyx'],
    turn: 160,
    tilt: 90,
  },
  { of: ['group.bones-of-thorax'], show: CAGE, frame: CAGE, turn: 0, tilt: 90 },
  { of: ['group.true-ribs'], show: CAGE, frame: CAGE, turn: 40, tilt: 90 },
  { of: ['group.false-ribs'], show: CAGE, frame: CAGE, turn: 70, tilt: 90 },
  { of: ['group.floating-ribs'], show: CAGE, frame: CAGE, turn: 150, tilt: 90 },
  {
    of: ['bone.scapula'],
    show: ARM,
    frame: ['group.bones-of-pectoral-girdle.left', 'bone.humerus.left'],
    turn: 180,
    tilt: 90,
  },
  {
    of: ['bone.clavicle'],
    show: ARM,
    frame: ['group.bones-of-pectoral-girdle.left', 'bone.humerus.left'],
    turn: 0,
    tilt: 80,
  },
  { of: ['group.bones-of-arm-and-forearm'], show: ARM, frame: ARM, turn: 0, tilt: 90 },
  { of: ['group.bones-of-hand'], show: HAND, frame: HAND, turn: 0, tilt: 90 },
  {
    of: ['group.carpal-bones'],
    show: HAND,
    frame: ['group.carpal-bones.left', 'group.metacarpal-bones.left'],
    turn: 0,
    tilt: 90,
  },
  {
    of: ['bone.triquetrum-bone', 'bone.trapezoid-bone'],
    show: HAND,
    frame: ['group.carpal-bones.left', 'group.metacarpal-bones.left'],
    turn: 180,
    tilt: 90,
  },
  {
    of: ['group.phalanges-of-hand'],
    show: HAND,
    frame: ['group.phalanges-of-hand.left'],
    turn: 0,
    tilt: 90,
  },
  { of: ['group.hip-bone'], show: HIPS, frame: HIPS, turn: 30, tilt: 90 },
  { of: ['group.bones-of-thigh-and-leg'], show: LEG, frame: LEG, turn: 0, tilt: 90 },
  { of: ['bone.fibula'], show: LEG, frame: LEG, turn: 60, tilt: 90 },
  // Alone it would be a dot in a view of the whole limb.
  { of: ['bone.patella'], show: LEG, frame: ['bone.patella.left'], turn: 20, tilt: 90 },
  { of: ['group.bones-of-foot'], show: FOOT, frame: FOOT, turn: 30, tilt: 35 },
  {
    of: ['group.phalanges-of-foot'],
    show: FOOT,
    frame: ['group.phalanges-of-foot.left', 'group.metatarsal-bones.left'],
    turn: 10,
    tilt: 35,
  },
  {
    of: ['group.tarsal-bones'],
    show: FOOT,
    frame: ['group.tarsal-bones.left', 'group.metatarsal-bones.left'],
    turn: 40,
    tilt: 45,
  },
  {
    of: ['bone.calcaneus', 'bone.cuboid-bone'],
    show: FOOT,
    frame: FOOT,
    turn: 90,
    tilt: 80,
  },
  {
    of: ['bone.navicular-bone', 'bone.medial-cuneiform-bone'],
    show: FOOT,
    frame: FOOT,
    turn: -60,
    tilt: 60,
  },
];

/** Bones that lie behind or inside others from every side: no quiz marks them (without their side). */
export const SEEN_TOO_LITTLE: ReadonlySet<string> = new Set([
  'bone.incus',
  'bone.malleus',
  'bone.stapes',
  'bone.palatine-bone',
]);

const ruleOf = new Map(SCENE_RULES.flatMap((rule) => rule.of.map((id) => [id, rule] as const)));

/** The scene for a bone; none for one that no rule reaches. */
export function sceneOf(table: NodeTable, node: AnatomyNode): Scene | null {
  const rule = table
    .path(node.id)
    .map((step) => ruleOf.get(stripSide(step.id)))
    .findLast((found) => found !== undefined);
  if (!rule) return null;
  if (node.side !== 'R') return rule;
  const turned = (ids: readonly string[]): string[] =>
    ids.map((id) =>
      id.endsWith('.left')
        ? `${stripSide(id)}.right`
        : id.endsWith('.right')
          ? `${stripSide(id)}.left`
          : id,
    );
  return { ...rule, show: turned(rule.show), frame: turned(rule.frame), turn: -rule.turn };
}
