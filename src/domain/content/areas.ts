import { z } from 'zod';

/**
 * How a content file says where a place lies on a structure.
 *
 * The model has one mesh for each bone; the data set it is built from does
 * not divide a bone into its parts, surfaces and landmarks. A content file
 * therefore describes each such place by a rule, and the app applies the rule
 * to the mesh it draws. Places found this way are computed and approximate,
 * and the app says so (D-29, D-69).
 *
 * Coordinates. A point is given in the box round the structure, as three
 * numbers from 0 to 1 (values outside are allowed, for a plane or a ball that
 * lies beside the bone):
 *   across   0 at the side of the box that faces the midline of the body,
 *            1 at its outer side; for a structure of the midline 0 is the
 *            body's right and 1 its left
 *   up       0 at the lowest point, 1 at the highest
 *   forward  0 at the back, 1 at the front
 * So one description fits the left and the right structure of a pair. A
 * direction is given along the same three axes and need not have length 1.
 */
const point = z.tuple([z.number(), z.number(), z.number()]);
const direction = z
  .tuple([z.number(), z.number(), z.number()])
  .refine((value) => value.some((part) => part !== 0), 'A direction cannot be all zeros');
/** Content key or node ID of another structure: "bone.frontal-bone", "bone.tibia". */
const structure = z.string().regex(/^[a-z]+(?:\.[a-z0-9]+(?:-[a-z0-9]+)*){1,3}$/);

/** A rule that says where a place lies. Rules can be put together. */
export type RegionRule =
  | { type: 'box'; min: [number, number, number]; max: [number, number, number] }
  | { type: 'ball'; centre: [number, number, number]; radiusMm: number }
  | { type: 'tube'; from: [number, number, number]; to: [number, number, number]; radiusMm: number }
  | { type: 'side'; point: [number, number, number]; toward: [number, number, number] }
  | { type: 'facing'; toward: [number, number, number]; least?: number | undefined }
  | { type: 'facing-out'; from: string; inward?: boolean | undefined }
  | { type: 'near'; structures: string[]; withinMm: number }
  | { type: 'all'; of: RegionRule[] }
  | { type: 'any'; of: RegionRule[] }
  | { type: 'not'; of: RegionRule }
  | { type: 'rest' };

const regionRuleSchema: z.ZodType<RegionRule> = z.lazy(() =>
  z.union([
    /** A box, by two opposite corners. */
    z.strictObject({ type: z.literal('box'), min: point, max: point }),
    /** Everything within a distance of a point. */
    z.strictObject({ type: z.literal('ball'), centre: point, radiusMm: z.number().positive() }),
    /** Everything within a distance of the line between two points. */
    z.strictObject({
      type: z.literal('tube'),
      from: point,
      to: point,
      radiusMm: z.number().positive(),
    }),
    /** The side of the plane through `point` that `toward` points to. */
    z.strictObject({ type: z.literal('side'), point, toward: direction }),
    /**
     * Where the surface faces a direction. `least` is the cosine of the angle
     * it may make with that direction at most: 0 (default) takes the whole
     * half that faces there, 0.5 only what faces there within 60 degrees.
     */
    z.strictObject({
      type: z.literal('facing'),
      toward: direction,
      least: z.number().min(-1).max(1).optional(),
    }),
    /**
     * Where the surface faces away from the middle of another structure, or
     * towards it with `inward`: the outer and the inner surface of a bone of
     * the skull, seen from the middle of the braincase.
     */
    z.strictObject({
      type: z.literal('facing-out'),
      from: structure,
      inward: z.boolean().optional(),
    }),
    /**
     * Everything within a distance of other structures. A structure of one
     * side is named without its side: the one on the same side is meant, and
     * for the structure's own name its twin on the other side.
     */
    z.strictObject({
      type: z.literal('near'),
      structures: z.array(structure).min(1),
      withinMm: z.number().positive(),
    }),
    /** Inside every one of the areas. */
    z.strictObject({ type: z.literal('all'), of: z.array(regionRuleSchema).min(2) }),
    /** Inside at least one of the areas. */
    z.strictObject({ type: z.literal('any'), of: z.array(regionRuleSchema).min(2) }),
    z.strictObject({ type: z.literal('not'), of: regionRuleSchema }),
    /** Everything: for the last part of a bone, which is what the parts before it leave. */
    z.strictObject({ type: z.literal('rest') }),
  ]),
);

/**
 * Where a part, a surface or a landmark lies: a rule, or a joint surface of
 * the bone, which the model has as a mesh of its own. A joint surface is
 * shown as that mesh and cannot be combined with a rule.
 */
export const regionAreaSchema = z.union([
  regionRuleSchema,
  z.strictObject({ type: z.literal('joint-surface'), structure }),
]);
export type RegionArea = z.infer<typeof regionAreaSchema>;

/** A single point on a structure: a measuring point of the skull. */
export const regionPlaceSchema = z.union([
  /** Where the structure meets all of the given structures at once (named as in `near`). */
  z.strictObject({ type: z.literal('meeting'), structures: z.array(structure).min(1) }),
  /** The point furthest in a direction, inside an area if one is given. */
  z.strictObject({
    type: z.literal('extreme'),
    toward: direction,
    within: regionRuleSchema.optional(),
  }),
  /** The point of the surface nearest to a point of the box. */
  z.strictObject({ type: z.literal('at'), point }),
]);
export type RegionPlace = z.infer<typeof regionPlaceSchema>;

/** Every structure an area or a place names, for the check of the content. */
export function structuresNamedIn(shape: RegionArea | RegionPlace): string[] {
  switch (shape.type) {
    case 'near':
    case 'meeting':
      return [...shape.structures];
    case 'facing-out':
      return [shape.from];
    case 'joint-surface':
      return [shape.structure];
    case 'all':
    case 'any':
      return shape.of.flatMap(structuresNamedIn);
    case 'not':
      return structuresNamedIn(shape.of);
    case 'extreme':
      return shape.within ? structuresNamedIn(shape.within) : [];
    default:
      return [];
  }
}
