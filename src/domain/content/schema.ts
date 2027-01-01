import { z } from 'zod';
import { regionAreaSchema, regionPlaceSchema } from './areas';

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
  /** Muscles (F-54, INT-161). */
  origin: z.string().min(1).optional(),
  insertion: z.string().min(1).optional(),
  action: z.string().min(1).optional(),
  innervation: z.string().min(1).optional(),
  arterialSupply: z.string().min(1).optional(),
  /** The heart and the vessels (D-105). */
  role: z.string().min(1).optional(),
  arisesFrom: z.string().min(1).optional(),
  drains: z.string().min(1).optional(),
  course: z.string().min(1).optional(),
  branches: z.string().min(1).optional(),
  tributaries: z.string().min(1).optional(),
  supplies: z.string().min(1).optional(),
  endsIn: z.string().min(1).optional(),
});
export type QuickFacts = z.infer<typeof quickFactsSchema>;

export const descriptionSchema = z.strictObject({
  /** Left out where the Quick Facts are all that is written yet. */
  summary: z.string().min(1).optional(),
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
 *
 * `area` says where the region lies (see areas.ts). The parts of a structure
 * divide it between them: where two overlap, the one listed first has the
 * spot, and the last one usually takes "the rest".
 */
export const regionEntrySchema = z.strictObject({
  key: slugSchema,
  name: z.string().min(1),
  latinName: z.string().min(1).optional(),
  summary: z.string().min(1).optional(),
  area: regionAreaSchema,
});
export type RegionEntry = z.infer<typeof regionEntrySchema>;

export const sutureSchema = z.strictObject({
  key: slugSchema,
  name: z.string().min(1),
  latinName: z.string().min(1).optional(),
  /** Display names of the bones the suture joins. */
  between: z.array(z.string().min(1)).min(2),
  /**
   * The structures this bone meets at the suture, named as in an area of the
   * kind "near" (areas.ts). The suture is shown as the border of the bone
   * that lies within `withinMm` of them.
   */
  with: z.array(z.string().min(1)).min(1),
  withinMm: z.number().positive(),
  summary: z.string().min(1).optional(),
});

export const craniometricPointSchema = z.strictObject({
  key: slugSchema,
  name: z.string().min(1),
  definition: z.string().min(1),
  /** Where the point lies on this bone (see areas.ts). */
  place: regionPlaceSchema,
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

const placeSchema = z.tuple([z.number(), z.number(), z.number()]).readonly();

/**
 * A model the picker offers (F-23, F-24). A "region" is the body with only the
 * named structures in it; a "detailed" one is a model of its own, whose
 * hierarchy has the named root. Our design (not observed): how they are stored.
 */
export const modelPresetSchema = z.strictObject({
  id: z.string().regex(/^model\.[a-z0-9]+(?:-[a-z0-9]+)*$/),
  kind: z.enum(['region', 'detailed']),
  /** Its place in the picker. */
  order: z.int().min(1),
  sample: z.boolean().optional(),
  licence: licenceSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  /** Node IDs shown; everything else is left out. */
  visibleNodeIds: z.array(z.string().min(1)).min(1),
  /**
   * What else belongs to a region, but does not decide how it is framed: its
   * vessels, which are fetched later than the bones and may reach beyond them.
   */
  alsoNodeIds: z.array(z.string().min(1)).optional(),
  /** From which side a region is shown when it opens; the front without it (ADD-100). */
  view: z.enum(['front', 'back']).optional(),
  /** The view of the whole of a detailed model: where the eye is and what it looks at, in metres. */
  home: z.strictObject({ position: placeSchema, target: placeSchema }).optional(),
});
export type ModelPreset = z.infer<typeof modelPresetSchema>;

/**
 * A ready-made view of the atlas (F-41): a region or the whole body, some of
 * it left out, seen from a side. Written by us; the reference has thousands
 * of them, of which only the kind was looked at (ADD-105).
 */
export const screenPresetSchema = z.strictObject({
  id: z.string().regex(/^screen\.[a-z0-9]+(?:-[a-z0-9]+)*$/),
  order: z.int().min(1),
  licence: licenceSchema,
  title: z.string().min(1),
  description: z.string().min(1),
  /** The region it shows; the whole body without it. */
  regionId: z.string().min(1).optional(),
  /** What the view is made to show whole. */
  nodeIds: z.array(z.string().min(1)).min(1),
  /** Left out of the view. */
  hiddenNodeIds: z.array(z.string().min(1)),
  /** Degrees: `turn` round the body from the front to its left, `tilt` from above (90 is level). */
  direction: z.strictObject({
    turn: z.number().min(-180).max(180),
    tilt: z.number().min(0).max(180),
  }),
});
export type ScreenPreset = z.infer<typeof screenPresetSchema>;

/**
 * How the model stands while a question is asked. Every part may be left out:
 * a question then takes it from its quiz.
 */
const quizViewSchema = z.strictObject({
  /** Node IDs in view; everything else is out of view. */
  show: z.array(z.string().min(1)).min(1).optional(),
  /** What the view is fitted to; everything that is in view without it. */
  frame: z.array(z.string().min(1)).min(1).optional(),
  /** Degrees, as in a screen: `turn` round the body from the front to its left, `tilt` from above. */
  turn: z.number().min(-180).max(180).optional(),
  tilt: z.number().min(0).max(180).optional(),
});
export type QuizViewRule = z.infer<typeof quizViewSchema>;

export const PLACE_FAMILIES = [
  'parts',
  'surfaces',
  'landmarks',
  'sutures',
  'craniometrics',
] as const;

const question = {
  key: slugSchema,
  prompt: z.string().min(1),
  /** A line under the question; a general one stands there without it. */
  hint: z.string().min(1).optional(),
  /** One or two sentences, shown with the right answer. */
  explanation: z.string().min(1).optional(),
  view: quizViewSchema.optional(),
};

/**
 * The questions of a quiz (F-40, DR-39). Our design (not observed): the
 * research reached the start panel of a quiz and none of its questions. The
 * four kinds were shown to the owner before they were built (D-87).
 */
export const questionSchema = z.discriminatedUnion('type', [
  /** "Find it": the structure is chosen on the model. */
  z.strictObject({
    ...question,
    type: z.literal('identify-structure'),
    /** A node ID. Written without its side, the left and the right one are both right. */
    answer: z.string().min(1),
  }),
  /** "Name it": a structure is marked, and its name is chosen among others. */
  z.strictObject({
    ...question,
    type: z.literal('name-structure'),
    subject: z.string().min(1),
    /** The wrong names, as node IDs; without a side the one of the subject is meant. */
    others: z.array(z.string().min(1)).min(1),
  }),
  /** "Name the place": the same for a part, a surface, a landmark, a suture or a point of a bone. */
  z.strictObject({
    ...question,
    type: z.literal('name-place'),
    /** The node ID of the bone. */
    subject: z.string().min(1),
    family: z.enum(PLACE_FAMILIES),
    /** Keys of entries of that list in the content file of the bone. */
    answer: slugSchema,
    others: z.array(slugSchema).min(1),
  }),
  /** "Choose": a written question. */
  z.strictObject({
    ...question,
    type: z.literal('single-choice'),
    options: z.array(z.strictObject({ key: slugSchema, text: z.string().min(1) })).min(2),
    answer: slugSchema,
    /** Node IDs that are marked on the model while it is asked. */
    marked: z.array(z.string().min(1)).optional(),
  }),
]);
export type QuizQuestion = z.infer<typeof questionSchema>;

export const QUIZ_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

const quizFields = {
  id: z.string().regex(/^quiz\.[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1),
  /** The model it belongs to, for the filter of the library: a region, or the whole body without it. */
  regionId: z.string().min(1).optional(),
  view: quizViewSchema.required({ show: true }),
  questions: z.array(questionSchema).min(1),
};

/** A quiz that comes with the app. */
export const quizSchema = z.strictObject({
  ...quizFields,
  order: z.int().min(1),
  sample: z.boolean().optional(),
  licence: licenceSchema,
  level: z.enum(QUIZ_LEVELS),
  description: z.string().min(1),
  objectives: z.array(z.string().min(1)).min(1),
  /** The parts of the body of "New Quiz" that may take its written questions (src/features/quiz/make.ts). */
  parts: z.array(slugSchema).min(1),
  /** The node its card shows bright, among the others that are faded. */
  cover: z.string().min(1),
});
export type Quiz = z.infer<typeof quizSchema>;

/** A quiz put together on this device with "New Quiz". */
export const ownQuizSchema = z.strictObject({ ...quizFields, savedAt: z.string() });
export type OwnQuiz = z.infer<typeof ownQuizSchema>;

/** What asking the questions needs to know of a quiz, whoever has made it. */
export type AnyQuiz = Quiz | OwnQuiz;
