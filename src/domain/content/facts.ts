import { z } from 'zod';
import { licenceSchema, type NodeContent, quickFactsSchema } from './schema';

/**
 * Quick Facts of a whole system in one file: a muscle has five short facts and
 * no more yet, and two hundred files of a few lines each would be two hundred
 * downloads (D-94). A structure that gets a text of its own has a file under
 * content/nodes, which goes before what is written here.
 */
export const factsFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedBy: z.string().min(1),
  /** True while nobody with training has checked the facts. */
  sample: z.boolean(),
  licence: licenceSchema,
  /** By content key: the node ID without its side. */
  facts: z.record(z.string(), quickFactsSchema),
});
export type FactsFile = z.infer<typeof factsFileSchema>;

/** The facts of one structure in the form of a content file, or nothing when it has none here. */
export function contentFromFacts(file: FactsFile, key: string): NodeContent | undefined {
  const quickFacts = file.facts[key];
  if (!quickFacts) return undefined;
  return {
    key,
    sample: file.sample,
    licence: file.licence,
    alternativeNames: [],
    description: { quickFacts, sections: [], references: [] },
    parts: [],
    surfaces: [],
    landmarks: [],
    sutures: [],
    craniometricPoints: [],
    relatedModels: [],
    media: [],
    quizzes: [],
    treatments: [],
    conditions: [],
    exercises: [],
    stretches: [],
  };
}
