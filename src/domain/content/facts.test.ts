import { describe, expect, it } from 'vitest';
import { contentFromFacts, factsFileSchema } from './facts';
import { nodeContentSchema } from './schema';
import { tabsOfContent } from './tabs';

const file = factsFileSchema.parse({
  schemaVersion: 1,
  generatedBy: 'test',
  sample: true,
  licence: { name: 'Sample', holder: 'Us' },
  facts: { 'muscle.soleus': { origin: 'Fibula', insertion: 'Heel' } },
});

describe('the facts of a system in one file (D-94)', () => {
  it('gives a structure the content a file of its own would give', () => {
    const content = contentFromFacts(file, 'muscle.soleus');
    expect(nodeContentSchema.safeParse(content).success).toBe(true);
    expect(content?.description?.quickFacts).toEqual({ origin: 'Fibula', insertion: 'Heel' });
    expect(content?.sample).toBe(true);
    if (content) expect(tabsOfContent(content)).toEqual(['description']);
  });

  it('has nothing for a structure it does not name', () => {
    expect(contentFromFacts(file, 'muscle.plantaris')).toBeUndefined();
  });
});
