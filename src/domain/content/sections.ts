import { z } from 'zod';

/**
 * content/sections.json: the rules for Slices (F-21, D-71). The cuts are
 * worked out from the model, so nothing is listed for a single bone but the
 * fact that it has none.
 */
export const sectionRulesSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** The cuts run across the long axis of the body. */
  plane: z.literal('axial'),
  slices: z.strictObject({
    /** How many slices a structure has, by its height. */
    short: z.number().int().min(1),
    long: z.number().int().min(1),
    /** A structure at least this tall counts as long, in metres. */
    longFromMetres: z.number().positive(),
  }),
  /** Content keys of the bones that have no Slices section. */
  without: z.array(z.string().regex(/^bone\.[a-z0-9]+(?:-[a-z0-9]+)*$/)),
});
export type SectionRules = z.infer<typeof sectionRulesSchema>;
