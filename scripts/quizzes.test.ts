import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readNodeContents } from '../content-src/files';
import { type NodeContent, QUIZ_LEVELS } from '../src/domain/content/schema';
import { loadAnatomy } from '../src/domain/hierarchy/load';
import type { AnatomyNode } from '../src/domain/hierarchy/schema';
import { contentKeyOf } from '../src/domain/ids';
import { quizzes } from '../src/features/quiz/catalogue';
import { sideOfPlace } from '../src/features/quiz/placeSides';
import { nodesNamed, standOfAnswer, standOfQuestion } from '../src/features/quiz/questions';
import { sceneOf, SEEN_TOO_LITTLE } from '../src/features/quiz/scenes';
import { meshesNamed, toPaintArea, toPaintPlace } from '../src/features/study/placeRules';
import { fieldOf, type PaintArea } from '../src/viewer/regions/areas';
import { placeOf } from '../src/viewer/regions/places';
import { MARKED, pixelsOf, readShapes, type Shapes, subjectOf } from './lib/visible';

/**
 * What a quiz marks must be there to be seen: this test draws each view with
 * the numbers of the app and counts the pixels of what is marked (see
 * lib/visible.ts). It reads the model file, so it lives here.
 */
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const { table } = loadAnatomy(readJson('content/hierarchy/systems.json'), [
  readJson('content/hierarchy/skeletal.json'),
]);
const meshIdsOf = (ids: readonly string[]): string[] => [
  ...new Set(ids.flatMap((id) => [...table.meshIds(id)])),
];

/** A mark of 15 by 15 pixels: small, but nobody has to look for it. */
const ENOUGH = 225;

let shapes: Shapes;
beforeAll(async () => {
  // The level most devices are shown first; small places have too few triangles in the lightest.
  shapes = await readShapes(1);
}, 60_000);

interface Place {
  readonly family: Parameters<typeof sideOfPlace>[1];
  readonly key: string;
  /** A mesh of its own, or how far inside of the place every point of the bone lies. */
  readonly what: string | Float32Array;
}

/** The places of a bone, worked out on its mesh as the app does it. */
function placesOf(content: NodeContent, owner: AnatomyNode): Place[] {
  const subject = subjectOf(shapes, owner);
  const places: Place[] = [];
  for (const family of ['parts', 'surfaces', 'landmarks'] as const) {
    const before: PaintArea[] = [];
    for (const { key, area: rule } of content[family]) {
      if (rule.type === 'joint-surface') {
        const [meshId = ''] = meshesNamed(table, [rule.structure], owner);
        places.push({ family, key, what: meshId });
        continue;
      }
      const area = toPaintArea(table, rule, owner);
      // Of two parts that overlap the first has the spot.
      const own: PaintArea =
        family === 'parts' && before.length > 0
          ? { type: 'all', of: [area, { type: 'not', of: { type: 'any', of: [...before] } }] }
          : area;
      places.push({ family, key, what: fieldOf(own, subject) });
      before.push(area);
    }
  }
  for (const { key, with: structures, withinMm } of content.sutures) {
    const area = toPaintArea(table, { type: 'near', structures, withinMm }, owner);
    places.push({ family: 'sutures', key, what: fieldOf(area, subject) });
  }
  for (const { key, place } of content.craniometricPoints) {
    const at = placeOf(toPaintPlace(table, place, owner), subject) ?? [0, 0, 0];
    const near = Float32Array.from(
      { length: subject.positions.length / 3 },
      (_, i) =>
        0.006 -
        Math.hypot(...[0, 1, 2].map((k) => (subject.positions[i * 3 + k] ?? 0) - (at[k] ?? 0))),
    );
    places.push({ family: 'craniometrics', key, what: near });
  }
  return places;
}

type View = Parameters<typeof pixelsOf>[1];

/** How many pixels of a place can be seen in a view. */
function pixelsOfPlace(owner: AnatomyNode, { what }: Place, view: View): number {
  if (typeof what === 'string') {
    return pixelsOf(shapes, { ...view, shown: [...view.shown, what] }).get(what) ?? 0;
  }
  const [own = ''] = owner.meshIds;
  const triangles = shapes.get(own)?.triangles ?? new Uint32Array();
  const marked = Uint8Array.from({ length: triangles.length / 3 }, (_, t) => {
    const sum = [0, 1, 2].reduce(
      (all, corner) => all + (what[triangles[t * 3 + corner] ?? 0] ?? 0),
      0,
    );
    return sum > 0 ? 1 : 0;
  });
  return pixelsOf(shapes, view, new Map([[own, marked]])).get(MARKED) ?? 0;
}

describe('the views of the quizzes, on the model that ships', () => {
  it('can see every bone in its scene, but for those that are said to be hidden', () => {
    const views = new Map<string, Map<string, number>>();
    const hidden: string[] = [];
    let seen = 0;
    for (const node of table.all()) {
      if (node.kind !== 'bone' || node.side === 'R') continue;
      const scene = sceneOf(table, node);
      expect(scene, `${node.id} has no scene`).not.toBeNull();
      if (!scene) continue;
      const key = JSON.stringify(scene);
      let pixels = views.get(key);
      if (!pixels) {
        const { turn, tilt } = scene;
        pixels = pixelsOf(shapes, {
          shown: meshIdsOf(scene.show),
          framed: meshIdsOf(scene.frame),
          turn,
          tilt,
        });
        views.set(key, pixels);
      }
      if ((pixels.get(node.id) ?? 0) < ENOUGH) hidden.push(node.id);
      else seen += 1;
    }
    expect(hidden.map((id) => id.replace('.left', '')).toSorted()).toEqual(
      [...SEEN_TOO_LITTLE].toSorted(),
    );
    expect(seen).toBeGreaterThan(90);
  }, 60_000);

  it('can see every place from its side of the bone', () => {
    const tooLittle: string[] = [];
    for (const content of readNodeContents()) {
      for (const id of [content.key, `${content.key}.left`, `${content.key}.right`]) {
        const owner = table.get(id);
        if (owner?.kind !== 'bone' || owner.meshIds.length === 0) continue;
        for (const place of placesOf(content, owner)) {
          const count = pixelsOfPlace(owner, place, {
            shown: owner.meshIds,
            framed: owner.meshIds,
            ...sideOfPlace(owner.id, place.family, place.key),
          });
          if (count < ENOUGH) tooLittle.push(`${owner.id} ${place.family} ${place.key}: ${count}`);
        }
      }
    }
    expect(tooLittle).toEqual([]);
  }, 60_000);
});

describe('the ten quizzes', () => {
  it('are ten, of eight questions each, in an order from the easy to the difficult', () => {
    expect(quizzes).toHaveLength(10);
    expect(quizzes.map((quiz) => quiz.questions.length)).toEqual(quizzes.map(() => 8));
    const levels = quizzes.map((quiz) => QUIZ_LEVELS.indexOf(quiz.level));
    expect(levels).toEqual(levels.toSorted((a, b) => a - b));
    for (const quiz of quizzes) {
      expect(quiz.sample, `${quiz.id} was not checked by an anatomist`).toBe(true);
      for (const { key, explanation } of quiz.questions) {
        expect(explanation, `${quiz.id} / ${key}`).toBeTruthy();
      }
    }
  });

  it('show what they mark, and what was to be found', () => {
    const contents = new Map(readNodeContents().map((content) => [content.key, content]));
    const tooLittle: string[] = [];
    for (const quiz of quizzes) {
      for (const question of quiz.questions) {
        const where = `${quiz.id} / ${question.key}`;
        const stand =
          question.type === 'identify-structure'
            ? (standOfAnswer(quiz, question, null) ?? standOfQuestion(quiz, question))
            : standOfQuestion(quiz, question);
        const view: View = {
          shown: meshIdsOf(stand.show),
          framed: meshIdsOf(stand.frame),
          turn: stand.turn,
          tilt: stand.tilt,
        };
        let count = ENOUGH;
        if (question.type === 'name-place') {
          const owner = table.get(question.subject);
          const content = owner && contents.get(contentKeyOf(owner));
          const place =
            content &&
            placesOf(content, owner).find(
              (one) => one.family === question.family && one.key === question.answer,
            );
          count = owner && place ? pixelsOfPlace(owner, place, view) : 0;
        } else if (question.type === 'name-structure') {
          count = pixelsOf(shapes, view).get(question.subject) ?? 0;
        } else if (question.type === 'identify-structure') {
          const pixels = pixelsOf(shapes, view);
          const right = nodesNamed(question.answer).flatMap((node) => meshIdsOf([node.id]));
          count = Math.max(...right.map((id) => pixels.get(id) ?? 0));
        }
        if (count < ENOUGH) tooLittle.push(`${where}: ${count}`);
      }
    }
    expect(tooLittle).toEqual([]);
  }, 60_000);
});
