import { ATTACHMENT_STEP, type AttachmentsFile } from '@/domain/content/attachments';
import type { Motion, MotionJoint } from '@/domain/content/motions';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { sideOfId, SIDE_SUFFIX, stripSide } from '@/domain/ids';
import { headsOf, table, wholeMuscleOf } from '@/features/anatomy/anatomy';
import { motionsFile } from '@/features/anatomy/motionFile';
import { visibilityIdsOf } from '@/features/anatomy/visibility';
import type { MuscleCourse, StageMotion, ViewDirection } from '@/viewer';
import { loadPlaces, skeletonMeshIds, withoutSide } from './attachments';
import type { StudyStage } from './stage';
import { FROM_THE_FRONT } from './views';

/**
 * The movements of a muscle (F-51, DR-51, INT-162): one entry for each movement
 * it makes, "Biceps Brachii – Elbow Flexion". The joint of the model turns
 * about an axis measured on its bones, and the muscle follows it (D-97).
 */
export interface MotionItem {
  readonly id: string;
  readonly name: string;
  readonly motion: Motion;
  /** What the view turns and bends. */
  readonly stage: StageMotion;
  /** The muscles in the picture: those heads that make the movement. */
  readonly muscleMeshIds: readonly string[];
  /** What the small picture shows, and what the view is fitted to at first. */
  readonly pictureMeshIds: readonly string[];
  readonly direction: ViewDirection;
  /** From an angle of the joint, in degrees, to a turn of the model, in radians. */
  readonly turnFor: (degrees: number) => number;
}

const RADIANS = Math.PI / 180;

const headIn = (motion: Motion, head: AnatomyNode): Motion['muscles'][number] | undefined =>
  motion.muscles.find(({ slug }) => slug === stripSide(head.id));

/** The movements that a muscle, or one of its heads, makes. */
export function motionsOf(node: AnatomyNode): readonly Motion[] {
  const heads = headsOf(node);
  return motionsFile.motions.filter((motion) =>
    heads.some((head) => headIn(motion, head) !== undefined),
  );
}

const meshIdsOf = (ids: readonly string[]): string[] =>
  ids.flatMap((id) => visibilityIdsOf(id)).flatMap((id) => table.get(id)?.meshIds ?? []);

export function motionItems(node: AnatomyNode, measured: AttachmentsFile): MotionItem[] {
  const heads = headsOf(node);
  const [first] = heads;
  if (!first) return [];
  const side = sideOfId(first.id) === 'R' ? 'right' : 'left';
  const ending = SIDE_SUFFIX[side === 'right' ? 'R' : 'L'];
  const owner = withoutSide((wholeMuscleOf(first) ?? first).name).replace(/ Muscle$/, '');
  const placesOf = (head: AnatomyNode, end: 'origin' | 'insertion'): number[] =>
    (measured.muscles[head.id]?.[end] ?? []).flatMap(({ points }) =>
      points.map((value) => value * ATTACHMENT_STEP),
    );
  return motionsOf(node).flatMap((motion) => {
    const joint: MotionJoint | undefined = motionsFile.joints[motion.joint];
    if (!joint) return [];
    const taking = heads.filter((head) => headIn(motion, head) !== undefined);
    const muscles = taking.flatMap((head) => {
      const how = headIn(motion, head);
      const [meshId] = head.meshIds;
      const still = placesOf(head, 'origin');
      // A head that ends in the tendon of another one moves with that one's end.
      const own = placesOf(head, 'insertion');
      const moving = own.length > 0 ? own : heads.flatMap((one) => placesOf(one, 'insertion'));
      if (!how || meshId === undefined || still.length === 0 || moving.length === 0) return [];
      const course: MuscleCourse = {
        passes: how.passes,
        still,
        moving,
        along: how.along,
        share: how.share,
      };
      return [{ meshId, course }];
    });
    if (muscles.length === 0) return [];
    const turning = joint.turning.map(({ ids, share }) => ({
      meshIds: meshIdsOf(ids.map((id) => id + ending)),
      share,
    }));
    const rest = joint.rest[side];
    const turnFor = (degrees: number): number => (degrees - rest) * RADIANS;
    const muscleMeshIds = muscles.map(({ meshId }) => meshId);
    const bones = taking.flatMap(({ relations }) => relations?.origin ?? []);
    const facing = side === 'right' ? -motion.facing : motion.facing;
    return [
      {
        id: motion.id,
        name: `${owner} – ${motion.name}`,
        motion,
        stage: {
          key: `${motion.id}:${taking.map(({ id }) => id).join(',')}`,
          axis: joint.axis[side],
          start: turnFor(motion.from),
          turning,
          muscles,
        },
        muscleMeshIds,
        pictureMeshIds: [
          ...new Set([
            ...muscleMeshIds,
            ...meshIdsOf(bones),
            ...turning.flatMap(({ meshIds }) => meshIds),
          ]),
        ],
        direction: { theta: facing * RADIANS, phi: Math.PI / 2 },
        turnFor,
      },
    ];
  });
}

const arrived = new Map<string, readonly MotionItem[]>();
export const knownMotions = (nodeId: string): readonly MotionItem[] | undefined =>
  arrived.get(nodeId);

export async function loadMotions(node: AnatomyNode): Promise<readonly MotionItem[]> {
  const known = arrived.get(node.id);
  if (known) return known;
  const items = motionItems(node, await loadPlaces());
  arrived.set(node.id, items);
  return items;
}

/** The muscle at work on the whole skeleton (`15_15`). */
export function motionStage(
  node: AnatomyNode,
  items: readonly MotionItem[],
  motionId: string,
): StudyStage {
  const chosen = items.find(({ id }) => id === motionId);
  return {
    // Each movement is seen from its own side, so the view starts anew.
    key: `motion:${node.id}:${motionId}`,
    meshIds: [...skeletonMeshIds, ...(chosen?.muscleMeshIds ?? [])],
    markedMeshIds: [],
    motion: chosen?.stage,
    opening: {
      meshIds: chosen?.pictureMeshIds ?? skeletonMeshIds,
      direction: chosen?.direction ?? FROM_THE_FRONT,
    },
  };
}

/** One way takes so long, in seconds, and it rests for a moment at each end. Ours: it was not measured. */
const ONE_WAY = 2.6;
const REST = 0.5;
export const CYCLE = 2 * (ONE_WAY + REST);

/** How far the movement is, from 0 to 1, so many seconds after its beginning. It goes to and fro. */
export function progressAt(seconds: number): number {
  const at = ((seconds % CYCLE) + CYCLE) % CYCLE;
  const forth = at < ONE_WAY + REST;
  const part = Math.min(1, (forth ? at : at - ONE_WAY - REST) / ONE_WAY);
  const eased = (1 - Math.cos(Math.PI * part)) / 2;
  return forth ? eased : 1 - eased;
}

/** The moment of the way out at which the movement is so far: how it goes on after the slider. */
export const momentOf = (progress: number): number =>
  (Math.acos(1 - 2 * Math.max(0, Math.min(1, progress))) / Math.PI) * ONE_WAY;
