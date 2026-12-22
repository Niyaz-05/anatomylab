import { describe, expect, it } from 'vitest';
import { mediaItemSchema, type NodeContent, nodeContentSchema, quizSchema } from './schema';
import { getAvailableTabs, TAB_IDS, TAB_LABELS, tabsOfContent } from './tabs';

const licence = { name: 'Test licence', holder: 'Tester' };

function content(partial: Partial<NodeContent> = {}): NodeContent {
  return {
    key: 'bone.test',
    licence,
    alternativeNames: [],
    parts: [],
    surfaces: [],
    landmarks: [],
    sutures: [],
    craniometricPoints: [],
    slices: [],
    relatedModels: [],
    media: [],
    quizzes: [],
    treatments: [],
    conditions: [],
    exercises: [],
    stretches: [],
    ...partial,
  };
}

describe('content schema', () => {
  it('accepts minimal content and requires a licence (DR-44)', () => {
    expect(nodeContentSchema.safeParse(content()).success).toBe(true);
    const { licence: _licence, ...withoutLicence } = content();
    expect(nodeContentSchema.safeParse(withoutLicence).success).toBe(false);
  });

  it('rejects unknown fields so that typos are caught', () => {
    expect(nodeContentSchema.safeParse({ ...content(), landmark: [] }).success).toBe(false);
  });

  it('checks the Quick Facts fields and region keys', () => {
    const description = {
      summary: 'A test bone.',
      quickFacts: { location: 'Somewhere', boneType: 'Long bone' },
      sections: [],
      references: [],
    };
    expect(nodeContentSchema.safeParse(content({ description })).success).toBe(true);
    expect(
      nodeContentSchema.safeParse({ ...content(), parts: [{ key: 'Not Kebab', name: 'Head' }] })
        .success,
    ).toBe(false);
  });

  it('validates media and quiz files', () => {
    const video = {
      id: 'media.clip',
      licence,
      kind: 'video',
      title: 'Clip',
      src: '/sample-media/clip.mp4',
      mimeType: 'video/mp4',
      captions: [{ src: '/sample-media/clip.en.vtt', language: 'en', label: 'English' }],
    };
    expect(mediaItemSchema.safeParse(video).success).toBe(true);
    expect(
      mediaItemSchema.safeParse({ ...video, src: 'http://insecure.example/clip.mp4' }).success,
    ).toBe(false);

    const quiz = {
      id: 'quiz.test',
      licence,
      title: 'Quiz',
      questions: [
        { type: 'identify-structure', key: 'q1', prompt: 'Select it.', answer: 'bone.test' },
      ],
    };
    expect(quizSchema.safeParse(quiz).success).toBe(true);
    expect(quizSchema.safeParse({ ...quiz, questions: [] }).success).toBe(false);
  });
});

describe('tab rules', () => {
  it('lists the tabs in the on-screen order with a label for each', () => {
    expect(TAB_IDS.slice(0, 7)).toEqual([
      'description',
      'isolate',
      'parts',
      'surfaces',
      'landmarks',
      'slices',
      'models',
    ]);
    for (const tab of TAB_IDS) expect(TAB_LABELS[tab]).toBeTruthy();
  });

  it('derives tabs from what the content actually contains', () => {
    expect(tabsOfContent(content())).toEqual([]);
    const region = { key: 'head', name: 'Head' };
    expect(
      tabsOfContent(
        content({
          description: { summary: 'x', sections: [], references: [] },
          surfaces: [region],
          landmarks: [region],
          stretches: [{ key: 's', title: 'Stretch', summary: 'x' }],
        }),
      ),
    ).toEqual(['description', 'surfaces', 'landmarks', 'stretches']);
  });

  it('always offers Description, and Isolate only for something that can be shown', () => {
    expect(getAvailableTabs({ hasMeshes: true })).toEqual(['description', 'isolate']);
    expect(getAvailableTabs({ hasMeshes: false })).toEqual(['description']);
    expect(
      getAvailableTabs({ hasMeshes: true, contentTabs: ['sutures', 'parts', 'description'] }),
    ).toEqual(['description', 'isolate', 'parts', 'sutures']);
  });
});
