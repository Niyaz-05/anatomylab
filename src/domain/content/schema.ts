import { z } from 'zod';

/**
 * Schemas for everything a content author supplies as JSON (docs/CONTENT_SPEC.md).
 * The field families follow the information architecture seen in the research
 * (tab families, Quick Facts fields); the wording of all content is our own.
 */

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected lower-case kebab-case');

/** A site-relative path under /public, or an absolute https URL. */
const assetPathSchema = z
  .string()
  .regex(/^(?:\/[\w./-]+|https:\/\/\S+)$/, 'Expected a path starting with "/" or an https URL');

/** DR-44: every asset and every piece of content names its licence and owner. */
export const licenceSchema = z.strictObject({
  name: z.string().min(1),
  holder: z.string().min(1),
  spdx: z.string().min(1).optional(),
  url: z.url().optional(),
  /** Credit line shown on the About screen. */
  attribution: z.string().min(1).optional(),
});
export type Licence = z.infer<typeof licenceSchema>;

export const quickFactsSchema = z.strictObject({
  location: z.string().min(1).optional(),
  boneType: z.string().min(1).optional(),
  keyFeatures: z.array(z.string().min(1)).optional(),
  articulatesWith: z.array(z.string().min(1)).optional(),
  arterialSupply: z.string().min(1).optional(),
});
export type QuickFacts = z.infer<typeof quickFactsSchema>;

export const descriptionSchema = z.strictObject({
  summary: z.string().min(1),
  quickFacts: quickFactsSchema.optional(),
  sections: z.array(
    z.strictObject({
      heading: z.string().min(1),
      paragraphs: z.array(z.string().min(1)).min(1),
    }),
  ),
  references: z.array(
    z.strictObject({
      citation: z.string().min(1),
      url: z.url().optional(),
    }),
  ),
});
export type Description = z.infer<typeof descriptionSchema>;

export const alternativeNameSchema = z.strictObject({
  name: z.string().min(1),
  /** BCP 47 language tag: "en", "la", ... */
  language: z.string().min(2).optional(),
  note: z.string().min(1).optional(),
});

export const pronunciationSchema = z.strictObject({
  ipa: z.string().min(1).optional(),
  respelling: z.string().min(1).optional(),
  audio: z
    .strictObject({
      src: assetPathSchema,
      mimeType: z.string().min(1),
      /** True for generated stand-in audio that is not a real recording. */
      placeholder: z.boolean().optional(),
    })
    .optional(),
});

/**
 * A named region of a structure (part, surface or landmark). The matching
 * hierarchy node is `<kind>.<structure-slug>.<key>[.left|.right]`.
 */
export const regionEntrySchema = z.strictObject({
  key: slugSchema,
  name: z.string().min(1),
  latinName: z.string().min(1).optional(),
  summary: z.string().min(1).optional(),
});
export type RegionEntry = z.infer<typeof regionEntrySchema>;

export const sutureSchema = z.strictObject({
  key: slugSchema,
  name: z.string().min(1),
  latinName: z.string().min(1).optional(),
  /** Display names of the bones the suture joins. */
  between: z.array(z.string().min(1)).min(2),
  summary: z.string().min(1).optional(),
});

export const craniometricPointSchema = z.strictObject({
  key: slugSchema,
  name: z.string().min(1),
  definition: z.string().min(1),
});

export const sliceSetSchema = z.strictObject({
  key: slugSchema,
  title: z.string().min(1),
  plane: z.enum(['axial', 'coronal', 'sagittal']),
  modality: z.enum(['illustration', 'ct', 'mri', 'cryosection']),
  /** Name of the structure outlined in every image of the set. */
  highlightedStructure: z.string().min(1),
  images: z
    .array(
      z.strictObject({
        src: assetPathSchema,
        alt: z.string().min(1),
        /** Position along the slicing axis, 0 (first) to 1 (last). */
        position: z.number().min(0).max(1),
        /** Outline of the highlighted structure as a polygon in 0..1 image coordinates. */
        highlight: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).min(3),
      }),
    )
    .min(1),
});

export const clinicalEntrySchema = z.strictObject({
  key: slugSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  mediaId: z.string().min(1).optional(),
});

/** Content for one structure, shared by its left and right nodes. */
export const nodeContentSchema = z.strictObject({
  /** Content key: the node ID without its side, e.g. "bone.femur". */
  key: z.string().regex(/^[a-z]+(?:\.[a-z0-9]+(?:-[a-z0-9]+)*){1,2}$/),
  /** True for placeholder text written for development. Replace before release. */
  sample: z.boolean().optional(),
  licence: licenceSchema,
  alternativeNames: z.array(alternativeNameSchema),
  pronunciation: pronunciationSchema.optional(),
  description: descriptionSchema.optional(),
  parts: z.array(regionEntrySchema),
  surfaces: z.array(regionEntrySchema),
  landmarks: z.array(regionEntrySchema),
  sutures: z.array(sutureSchema),
  craniometricPoints: z.array(craniometricPointSchema),
  slices: z.array(sliceSetSchema),
  /** IDs of files in content/models. */
  relatedModels: z.array(z.string().min(1)),
  /** IDs of files in content/media. */
  media: z.array(z.string().min(1)),
  /** IDs of files in content/quizzes. */
  quizzes: z.array(z.string().min(1)),
  treatments: z.array(clinicalEntrySchema),
  conditions: z.array(clinicalEntrySchema),
  exercises: z.array(clinicalEntrySchema),
  stretches: z.array(clinicalEntrySchema),
});
export type NodeContent = z.infer<typeof nodeContentSchema>;

export const mediaItemSchema = z.strictObject({
  id: z.string().regex(/^media\.[a-z0-9]+(?:-[a-z0-9]+)*$/),
  sample: z.boolean().optional(),
  licence: licenceSchema,
  kind: z.enum(['video', 'image', 'audio']),
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  src: assetPathSchema,
  mimeType: z.string().min(1),
  poster: assetPathSchema.optional(),
  durationSeconds: z.number().positive().optional(),
  /** Required for video: the app refuses video without a text track. */
  captions: z.array(
    z.strictObject({
      src: assetPathSchema,
      language: z.string().min(2),
      label: z.string().min(1),
    }),
  ),
  /** Text alternative for images. */
  alt: z.string().min(1).optional(),
});
export type MediaItem = z.infer<typeof mediaItemSchema>;

/**
 * A curated 3D scene. Our design (not observed in detail): the research shows
 * that a "Models" tab lists related models, but not how they are stored.
 */
export const modelPresetSchema = z.strictObject({
  id: z.string().regex(/^model\.[a-z0-9]+(?:-[a-z0-9]+)*$/),
  sample: z.boolean().optional(),
  licence: licenceSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  /** Node IDs shown in the scene; everything else is hidden. */
  visibleNodeIds: z.array(z.string().min(1)).min(1),
  /** Node the scene opens on. */
  focusNodeId: z.string().min(1).optional(),
});
export type ModelPreset = z.infer<typeof modelPresetSchema>;

/**
 * Quiz schema. Our design (not observed): the research did not record any quiz
 * question screens, so the question types here are a proposal for Phase 7.
 */
export const quizSchema = z.strictObject({
  id: z.string().regex(/^quiz\.[a-z0-9]+(?:-[a-z0-9]+)*$/),
  sample: z.boolean().optional(),
  licence: licenceSchema,
  title: z.string().min(1),
  questions: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({
          type: z.literal('single-choice'),
          key: slugSchema,
          prompt: z.string().min(1),
          options: z.array(z.strictObject({ key: slugSchema, text: z.string().min(1) })).min(2),
          answer: slugSchema,
          explanation: z.string().min(1).optional(),
        }),
        z.strictObject({
          type: z.literal('identify-structure'),
          key: slugSchema,
          prompt: z.string().min(1),
          /** Content key of the structure the learner must select in 3D. */
          answer: z.string().min(1),
          explanation: z.string().min(1).optional(),
        }),
      ]),
    )
    .min(1),
});
export type Quiz = z.infer<typeof quizSchema>;
