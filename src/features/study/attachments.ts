import { viewportTokens } from '@/design-system';
import {
  ATTACHMENT_STEP,
  type AttachmentPlace,
  type AttachmentsFile,
  attachmentsFileSchema,
} from '@/domain/content/attachments';
import type { NodeContent } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { contentKeyOf } from '@/domain/ids';
import { bodyStructures, headsOf, table, wholeMuscleOf } from '@/features/anatomy/anatomy';
import { loadNodeContent } from '@/features/anatomy/content';
import type { StagePaint, ViewDirection } from '@/viewer';
import type { StudyStage } from './stage';
import { FROM_THE_FRONT } from './views';

/**
 * Origin and insertion of a muscle (F-52, DR-50, INT-164). The list names one
 * insertion for all the heads of a muscle where they share it, and the origin
 * of each head: "Insertion of Biceps Brachii Muscle", "Origin of Long Head of
 * Biceps Brachii". Where each lies was measured on the model (D-96).
 */
export interface AttachmentItem {
  readonly id: string;
  readonly name: string;
  /** The muscles, or heads, that are attached there. */
  readonly muscleIds: readonly string[];
  /** One sentence about the place: what the Quick Facts say. */
  readonly text: string | undefined;
  /** The bones it lies on, with the measured place on each. */
  readonly places: readonly {
    readonly meshId: string;
    readonly points: readonly number[];
    readonly radius: number;
  }[];
  /** From where the muscle is best looked at. */
  readonly direction: ViewDirection;
  /** From where its place on the bones is seen. */
  readonly placeDirection: ViewDirection;
}

export const withoutSide = (name: string): string => name.replace(/ \((?:Left|Right)\)$/, '');
const LEVEL = Math.PI / 2;
/** The view goes to the nearest of eight directions round the body. */
const EIGHTH = 45;

const files = import.meta.glob<unknown>('/content/attachments/muscular.json', {
  import: 'default',
});
let pending: Promise<AttachmentsFile> | null = null;

export function loadPlaces(): Promise<AttachmentsFile> {
  const loader = files['/content/attachments/muscular.json'];
  if (!loader) return Promise.reject(new Error('The places of the muscles are missing.'));
  pending ??= loader().then((raw) => attachmentsFileSchema.parse(raw));
  // A failed load may be tried again later.
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

/** A place on the upper or lower side of a bone is looked at from a slant, not from straight above. */
const STEEPEST = Math.PI / 5;

/** The side from which the places of an end are seen, the large ones counting for more. */
function sideOf(places: readonly AttachmentPlace[], otherwise: ViewDirection): ViewDirection {
  const sum = [0, 0, 0];
  for (const { outward, points, radius } of places) {
    const size = points.length * radius * radius;
    outward.forEach((value, i) => {
      sum[i] = (sum[i] ?? 0) + value * size;
    });
  }
  const [x = 0, y = 0, z = 0] = sum;
  const length = Math.hypot(x, y, z);
  if (length === 0) return otherwise;
  const phi = Math.acos(y / length);
  return {
    // Straight from above or below every side is as good as any other: that of the muscle.
    theta: Math.hypot(x, z) < 0.2 * length ? otherwise.theta : Math.atan2(x, z),
    phi: Math.max(STEEPEST, Math.min(Math.PI - STEEPEST, phi)),
  };
}

const ENDS = [
  ['insertion', 'Insertion'],
  ['origin', 'Origin'],
] as const;

/** The list of a muscle, from what was measured and what is written about it. */
export function attachmentItems(
  node: AnatomyNode,
  measured: AttachmentsFile,
  contents: ReadonlyMap<string, NodeContent | undefined>,
): AttachmentItem[] {
  const heads = headsOf(node);
  const [first] = heads;
  if (!first) return [];
  const whole = wholeMuscleOf(first);
  const textOf = (head: AnatomyNode, end: 'origin' | 'insertion'): string | undefined =>
    contents.get(contentKeyOf(head))?.description?.quickFacts?.[end];
  const itemOf = (
    end: 'origin' | 'insertion',
    word: string,
    owner: AnatomyNode,
    muscles: readonly AnatomyNode[],
  ): AttachmentItem => {
    const entries = muscles.flatMap(({ id }) => measured.muscles[id] ?? []);
    const facing = Math.round((entries[0]?.facing ?? 0) / EIGHTH) * EIGHTH;
    const direction = { theta: (facing * Math.PI) / 180, phi: LEVEL };
    return {
      id: `${end}.${owner.id}`,
      name: `${word} of ${withoutSide(owner.name)}`,
      muscleIds: muscles.map(({ id }) => id),
      text: textOf(muscles[0] ?? owner, end),
      places: entries.flatMap((entry) =>
        entry[end].map(({ meshId, points, radius }) => ({
          meshId,
          points: points.map((value) => value * ATTACHMENT_STEP),
          radius: radius * ATTACHMENT_STEP,
        })),
      ),
      direction,
      placeDirection: sideOf(
        entries.flatMap((entry) => entry[end]),
        direction,
      ),
    };
  };
  return ENDS.flatMap(([end, word]) => {
    const text = textOf(first, end);
    const shared = heads.length > 1 && heads.every((head) => textOf(head, end) === text);
    return shared && whole
      ? [itemOf(end, word, whole, heads)]
      : heads
          .map((head) => itemOf(end, word, head, [head]))
          .sort((a, b) => a.name.localeCompare(b.name));
  });
}

const arrived = new Map<string, readonly AttachmentItem[]>();
/** The list of a muscle if it has been worked out before. */
export const knownAttachments = (nodeId: string): readonly AttachmentItem[] | undefined =>
  arrived.get(nodeId);

export async function loadAttachments(node: AnatomyNode): Promise<readonly AttachmentItem[]> {
  const known = arrived.get(node.id);
  if (known) return known;
  const keys = [...new Set(headsOf(node).map(contentKeyOf))];
  const [measured, ...contents] = await Promise.all([loadPlaces(), ...keys.map(loadNodeContent)]);
  const items = attachmentItems(node, measured, new Map(keys.map((key, i) => [key, contents[i]])));
  arrived.set(node.id, items);
  return items;
}

/** Every bone, cartilage and joint surface of the body. */
export const skeletonMeshIds: readonly string[] = bodyStructures
  .filter((node) => node.systemId === 'system.skeletal')
  .flatMap((node) => node.meshIds);
const meshIdsOf = (ids: readonly string[]): string[] =>
  ids.flatMap((id) => table.get(id)?.meshIds ?? []);

/** What is painted on the bones for one origin or insertion. */
export function attachmentPaint(item: AttachmentItem): StagePaint | undefined {
  const [first] = item.places;
  if (!first) return undefined;
  // A bone two heads are attached to has one place made of both.
  const byBone = new Map<string, { points: number[]; radius: number }>();
  for (const { meshId, points, radius } of item.places) {
    const known = byBone.get(meshId);
    if (known) {
      known.points.push(...points);
      known.radius = Math.max(known.radius, radius);
    } else byBone.set(meshId, { points: [...points], radius });
  }
  return {
    key: item.id,
    meshId: first.meshId,
    mirrored: false,
    areas: [],
    patches: [],
    points: [],
    also: [...byBone].map(([meshId, { points, radius }]) => ({
      meshId,
      area: { type: 'dabs', points, radius },
      colour: viewportTokens.attachment,
    })),
  };
}

/** The bones a muscle is attached to, whole. */
const bonesOf = (items: readonly AttachmentItem[]): string[] => [
  ...new Set(items.flatMap((item) => item.places.map(({ meshId }) => meshId))),
];

/**
 * The meshes of a small picture of the list: the bones the place lies on. The
 * pictures of the reference never arrived in the recording (`15_19`), so this
 * is our design (not observed). With the muscle in it, as in the viewer, the
 * pictures of one list all looked the same and the muscle hid the place.
 */
export const pictureMeshIds = (item: AttachmentItem): readonly string[] => bonesOf([item]);

/**
 * The stage of the viewer. As in the reference (`15_20` to `15_22`) all heads
 * of the muscle stand on the whole skeleton, and the muscle whose place is
 * chosen has the colours of the selection. Ours (not observed): the place is
 * painted on the bone as well, and with `bare` the muscle and the bones it is
 * not attached to step aside, because most muscles cover their own origin.
 */
export function attachmentStage(
  node: AnatomyNode,
  items: readonly AttachmentItem[],
  placeId: string,
  bare: boolean,
): StudyStage {
  const heads = meshIdsOf(headsOf(node).map(({ id }) => id));
  const chosen = items.find(({ id }) => id === placeId);
  return {
    key: `attachments:${node.id}`,
    meshIds: bare ? bonesOf(items) : [...skeletonMeshIds, ...heads],
    markedMeshIds: bare || !chosen ? [] : meshIdsOf(chosen.muscleIds),
    paint: chosen && attachmentPaint(chosen),
    opening: { meshIds: heads, direction: chosen?.direction ?? FROM_THE_FRONT },
  };
}
