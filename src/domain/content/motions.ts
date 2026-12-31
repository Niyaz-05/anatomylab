import { z } from 'zod';

/**
 * The movements of the joints and the muscles that make them (F-51, DR-51).
 * The lists are written by hand (content-src/muscular/motions.ts); where a
 * joint turns, and how it stands in the model, is measured on the bones
 * (`pnpm models:joints`, D-97).
 */
const point = z.tuple([z.number(), z.number(), z.number()]);

export const motionMuscleSchema = z.strictObject({
  /** The structure of the left side: "muscle.brachialis". */
  slug: z.string(),
  passes: z.enum(['hinge', 'turn', 'pull']),
  /** For `turn`: the part of its length over which it goes over into the movement. */
  along: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
  /** How much of the turn its moving end makes. */
  share: z.number().min(0).max(1),
});

export const motionSchema = z.strictObject({
  id: z.string(),
  /** "Elbow Flexion". */
  name: z.string(),
  /** The word before the angle: "Flexion". */
  readout: z.string(),
  joint: z.string(),
  /** The angles the movement goes through, in degrees. */
  from: z.number(),
  to: z.number(),
  /** The range of the movement in a healthy adult, as text: "0°–150°". */
  range: z.string(),
  /** What the picture leaves out. */
  note: z.string().optional(),
  /** Where the view stands when it opens, for the left side; degrees round the body. */
  facing: z.number(),
  muscles: z.array(motionMuscleSchema).min(1),
});

export const jointSchema = z.strictObject({
  /** For each side: a place on the axis and its direction; a turn along it is the movement. */
  axis: z.strictObject({
    left: z.strictObject({ point, direction: point }),
    right: z.strictObject({ point, direction: point }),
  }),
  /** The angle of the joint as the model stands, in degrees. */
  rest: z.strictObject({ left: z.number(), right: z.number() }),
  /** Structures and groups that turn with it, without their side. */
  turning: z.array(z.strictObject({ ids: z.array(z.string()).min(1), share: z.number() })).min(1),
});

export const motionsFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedBy: z.string(),
  joints: z.record(z.string(), jointSchema),
  motions: z.array(motionSchema),
});

export type Motion = z.infer<typeof motionSchema>;
export type MotionJoint = z.infer<typeof jointSchema>;
export type MotionsFile = z.infer<typeof motionsFileSchema>;
