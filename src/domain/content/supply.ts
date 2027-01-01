import { z } from 'zod';

/**
 * content/supply/muscular.json: which arteries feed a muscle (F-53, INT-172).
 * Everything is named without its side; the app adds that of the muscle.
 */
export const supplyFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedBy: z.string().min(1),
  arteries: z.record(
    z.string(),
    z.strictObject({
      name: z.string().min(1),
      /** Node ID without its side; missing when the model has no such artery. */
      node: z.string().min(1).optional(),
      /** What the blood comes through before it: node IDs without a side, the nearest first. */
      from: z.array(z.string().min(1)),
    }),
  ),
  /** The arteries of each muscle, in the order its Quick Facts name them. */
  muscles: z.record(z.string(), z.array(z.string()).min(1)),
});
export type SupplyFile = z.infer<typeof supplyFileSchema>;
