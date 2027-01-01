import { z } from 'zod';
import type { NodeContent } from './schema';

/**
 * Tabs of the selection sheet, in the order they appear on screen. Which tabs
 * a structure shows is decided by its content, never by hard-coded lists.
 */
export const TAB_IDS = [
  'description',
  'isolate',
  'motion',
  'parts',
  'surfaces',
  'landmarks',
  'slices',
  'attachments',
  'models',
  'arteries',
  'sutures',
  'craniometrics',
  'treatments',
  'conditions',
  'exercises',
  'stretches',
] as const;
export const tabIdSchema = z.enum(TAB_IDS);
export type TabId = z.infer<typeof tabIdSchema>;

export const TAB_LABELS: Readonly<Record<TabId, string>> = {
  description: 'Description',
  isolate: 'Isolate',
  motion: 'Motion',
  parts: 'Parts',
  surfaces: 'Surfaces',
  landmarks: 'Landmarks',
  slices: 'Slices',
  // As the reference calls it: origin and insertion (INT-164).
  attachments: 'O/I',
  models: 'Models',
  arteries: 'Arteries',
  sutures: 'Sutures',
  craniometrics: 'Craniometrics',
  treatments: 'Treatments',
  conditions: 'Conditions',
  exercises: 'Exercises',
  stretches: 'Stretches',
};

/** Tabs that a content file switches on. */
export function tabsOfContent(content: NodeContent): TabId[] {
  const present: Record<TabId, boolean> = {
    description: content.description !== undefined,
    isolate: false,
    // Said by the list of movements (motion.ts).
    motion: false,
    parts: content.parts.length > 0,
    surfaces: content.surfaces.length > 0,
    landmarks: content.landmarks.length > 0,
    // The slices are cut from the model: which structures have them is not
    // said by their content files (see sections.ts).
    slices: false,
    // Measured on the model as well (attachments.ts).
    attachments: false,
    models: content.relatedModels.length > 0,
    // Said by the list of what feeds each muscle (supply.ts).
    arteries: false,
    sutures: content.sutures.length > 0,
    craniometrics: content.craniometricPoints.length > 0,
    treatments: content.treatments.length > 0,
    conditions: content.conditions.length > 0,
    exercises: content.exercises.length > 0,
    stretches: content.stretches.length > 0,
  };
  return TAB_IDS.filter((tab) => present[tab]);
}

/** content/index.json: what the app must know about content before loading any of it. */
export const contentIndexSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedBy: z.string().min(1),
  entries: z.record(
    z.string(),
    z.strictObject({
      tabs: z.array(tabIdSchema),
      sample: z.boolean(),
    }),
  ),
});
export type ContentIndex = z.infer<typeof contentIndexSchema>;

/**
 * Tabs for a selected node.
 * - Description is always offered: it carries the names even when no text exists yet.
 * - Isolate is offered when the node, or anything inside it, has a mesh.
 * - Every other tab appears only when the content provides something for it:
 *   a content file of the node, or (`derivedTabs`) what the hierarchy and the
 *   model give without one, such as the joint surfaces of a bone.
 */
export function getAvailableTabs(options: {
  hasMeshes: boolean;
  contentTabs?: readonly TabId[] | undefined;
  derivedTabs?: readonly TabId[] | undefined;
}): TabId[] {
  const wanted = new Set<TabId>([...(options.contentTabs ?? []), ...(options.derivedTabs ?? [])]);
  wanted.add('description');
  if (options.hasMeshes) wanted.add('isolate');
  return TAB_IDS.filter((tab) => wanted.has(tab));
}
