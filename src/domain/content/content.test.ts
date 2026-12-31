import { describe, expect, it } from 'vitest';
import { regionAreaSchema, regionPlaceSchema, structuresNamedIn } from './areas';
import { mediaItemSchema, type NodeContent, nodeContentSchema, quizSchema } from './schema';
import { sectionRulesSchema } from './sections';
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
    const area = { type: 'rest' };
    expect(
      nodeContentSchema.safeParse({ ...content(), parts: [{ key: 'head', name: 'Head', area }] })
        .success,
    ).toBe(true);
    expect(
      nodeContentSchema.safeParse({
        ...content(),
        parts: [{ key: 'Not Kebab', name: 'Head', area }],
      }).success,
    ).toBe(false);
    // A place must say where it lies (D-69).
    expect(
      nodeContentSchema.safeParse({ ...content(), parts: [{ key: 'head', name: 'Head' }] }).success,
    ).toBe(false);
  });

  it('reads the rules that say where a place lies, also inside one another', () => {
    const head = {
      type: 'all',
      of: [
        { type: 'side', point: [0.5, 0.9, 0.7], toward: [-1, 1, 0] },
        { type: 'ball', centre: [0.4, 0.95, 0.7], radiusMm: 25 },
      ],
    };
    expect(regionAreaSchema.safeParse(head).success).toBe(true);
    for (const area of [
      { type: 'box', min: [0, 0, 0], max: [1, 0.2, 1] },
      { type: 'tube', from: [0, 0, 0], to: [1, 1, 1], radiusMm: 6 },
      { type: 'facing', toward: [0, 0, -1], least: 0.5 },
      { type: 'facing-out', from: 'group.bones-of-neurocranium', inward: true },
      { type: 'near', structures: ['bone.frontal-bone'], withinMm: 2.5 },
      { type: 'joint-surface', structure: 'feature.patella.articular-surface' },
      { type: 'not', of: head },
      { type: 'any', of: [head, { type: 'rest' }] },
    ]) {
      expect(regionAreaSchema.safeParse(area).success, area.type).toBe(true);
    }
    for (const wrong of [
      { type: 'ball', centre: [0, 0, 0], radiusMm: 0 },
      { type: 'ball', centre: [0, 0], radiusMm: 5 },
      { type: 'side', point: [0, 0, 0], toward: [0, 0, 0] },
      { type: 'near', structures: [], withinMm: 2 },
      { type: 'all', of: [{ type: 'rest' }] },
      { type: 'sphere', centre: [0, 0, 0], radiusMm: 5 },
      { type: 'rest', extra: true },
    ]) {
      expect(regionAreaSchema.safeParse(wrong).success, JSON.stringify(wrong)).toBe(false);
    }
  });

  it('reads the rules for a single point, and lists the structures a rule names', () => {
    const bregma = { type: 'meeting', structures: ['bone.frontal-bone', 'bone.parietal-bone'] };
    expect(regionPlaceSchema.safeParse(bregma).success).toBe(true);
    expect(regionPlaceSchema.safeParse({ type: 'at', point: [0.5, 1, 0.2] }).success).toBe(true);
    const lowest = {
      type: 'extreme',
      toward: [0, -1, 0],
      within: { type: 'near', structures: ['bone.tibia'], withinMm: 3 },
    };
    expect(regionPlaceSchema.safeParse(lowest).success).toBe(true);
    expect(regionPlaceSchema.safeParse({ type: 'meeting', structures: [] }).success).toBe(false);

    expect(structuresNamedIn(regionPlaceSchema.parse(bregma))).toEqual([
      'bone.frontal-bone',
      'bone.parietal-bone',
    ]);
    expect(structuresNamedIn(regionPlaceSchema.parse(lowest))).toEqual(['bone.tibia']);
    expect(
      structuresNamedIn(
        regionAreaSchema.parse({
          type: 'all',
          of: [
            { type: 'facing-out', from: 'group.bones-of-neurocranium' },
            { type: 'not', of: { type: 'near', structures: ['bone.tibia'], withinMm: 3 } },
          ],
        }),
      ),
    ).toEqual(['group.bones-of-neurocranium', 'bone.tibia']);
    const joint = { type: 'joint-surface', structure: 'feature.femur.head' };
    expect(structuresNamedIn(regionAreaSchema.parse(joint))).toEqual(['feature.femur.head']);
    // A joint surface is a mesh of its own: it cannot be part of a combination.
    expect(regionAreaSchema.safeParse({ type: 'not', of: joint }).success).toBe(false);
  });

  it('needs to know what a suture is with, and where a measuring point lies', () => {
    const suture = {
      key: 'coronal-suture',
      name: 'Coronal Suture',
      between: ['Frontal Bone', 'Parietal Bones'],
    };
    expect(nodeContentSchema.safeParse({ ...content(), sutures: [suture] }).success).toBe(false);
    expect(
      nodeContentSchema.safeParse({
        ...content(),
        sutures: [{ ...suture, with: ['bone.frontal-bone'], withinMm: 2.5 }],
      }).success,
    ).toBe(true);
    const point = { key: 'bregma', name: 'Bregma', definition: 'Where two sutures meet.' };
    expect(nodeContentSchema.safeParse({ ...content(), craniometricPoints: [point] }).success).toBe(
      false,
    );
    expect(
      nodeContentSchema.safeParse({
        ...content(),
        craniometricPoints: [
          { ...point, place: { type: 'meeting', structures: ['bone.frontal-bone'] } },
        ],
      }).success,
    ).toBe(true);
  });

  it('reads the rules for Slices (D-71)', () => {
    const rules = {
      schemaVersion: 1,
      plane: 'axial',
      slices: { short: 5, long: 7, longFromMetres: 0.2 },
      without: ['bone.coccyx'],
    };
    expect(sectionRulesSchema.safeParse(rules).success).toBe(true);
    expect(sectionRulesSchema.safeParse({ ...rules, without: ['group.x'] }).success).toBe(false);
    expect(
      sectionRulesSchema.safeParse({ ...rules, slices: { ...rules.slices, short: 0 } }).success,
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
      order: 1,
      level: 'beginner',
      description: 'A quiz.',
      objectives: ['Find a bone'],
      cover: 'bone.test',
      parts: ['skull'],
      view: { show: ['bone.test'] },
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
    expect(TAB_IDS.slice(0, 9)).toEqual([
      'description',
      'isolate',
      'motion',
      'parts',
      'surfaces',
      'landmarks',
      'slices',
      'attachments',
      'models',
    ]);
    for (const tab of TAB_IDS) expect(TAB_LABELS[tab]).toBeTruthy();
  });

  it('derives tabs from what the content actually contains', () => {
    expect(tabsOfContent(content())).toEqual([]);
    const region = { key: 'head', name: 'Head', area: { type: 'rest' as const } };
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

  it('adds the tabs that need no content file: joint surfaces, slices', () => {
    expect(getAvailableTabs({ hasMeshes: true, derivedTabs: ['slices', 'surfaces'] })).toEqual([
      'description',
      'isolate',
      'surfaces',
      'slices',
    ]);
    // A tab that both the content and the model give is listed once.
    expect(
      getAvailableTabs({
        hasMeshes: true,
        contentTabs: ['surfaces', 'landmarks'],
        derivedTabs: ['surfaces'],
      }),
    ).toEqual(['description', 'isolate', 'surfaces', 'landmarks']);
  });

  it('leaves the Slices tab to the rules for slices, whatever a content file holds', () => {
    expect(tabsOfContent(content())).not.toContain('slices');
  });
});
