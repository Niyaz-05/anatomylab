import { z } from 'zod';

/**
 * Where the muscles lie on the bones (F-52, DR-50): measured on the model by
 * `pnpm models:attachments`, not written by hand. Each place is a number of
 * dabs, points on the surface of one bone that all reach equally far.
 */
export const attachmentPlaceSchema = z.strictObject({
  meshId: z.string().min(1),
  /** How far every dab reaches, in tenths of a millimetre. */
  radius: z.number().int().positive(),
  /** x, y, z of one dab after the other, in tenths of a millimetre. */
  points: z.array(z.number().int()).min(3),
  /** The side most of the place is seen from, as long as the share that is seen, in hundredths. */
  outward: z.tuple([z.number().int(), z.number().int(), z.number().int()]),
});
export type AttachmentPlace = z.infer<typeof attachmentPlaceSchema>;

export const attachmentsFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedBy: z.string().min(1),
  /** By node ID of the muscle, with its side: the two sides of the body are not mirror images. */
  muscles: z.record(
    z.string(),
    z.strictObject({
      /**
       * The side of its bones a muscle lies on, as the direction it is best seen
       * from: 0 is the front, 90 the left of the body, 180 behind (degrees).
       */
      facing: z.number().int().min(-180).max(180),
      origin: z.array(attachmentPlaceSchema),
      insertion: z.array(attachmentPlaceSchema),
    }),
  ),
});
export type AttachmentsFile = z.infer<typeof attachmentsFileSchema>;

/** Metres in one step of the numbers above. */
export const ATTACHMENT_STEP = 0.0001;
