import type { NodeContent, OwnQuiz } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { contentKeyOf, stripSide } from '@/domain/ids';
import {
  type Candidate,
  countIn,
  pickQuestions,
  type Pool,
  type QuestionKind,
} from '@/domain/quiz/make';
import { shuffled } from '@/domain/quiz/run';
import { contentIndex, table } from '@/features/anatomy/anatomy';
import { loadNodeContent } from '@/features/anatomy/content';
import { quizzes } from './catalogue';
import { nodesNamed, plainName, plainPlace, rightIdsOf } from './questions';
import { SEEN_TOO_LITTLE } from './scenes';

/** What "New Quiz" can ask about. Our design (not observed), D-89. */
export interface QuizPart {
  readonly id: string;
  readonly name: string;
  /** The bones of these groups are asked for. */
  readonly of: readonly string[];
  readonly view: OwnQuiz['view'];
  readonly regionId?: string;
}

export const QUIZ_PARTS: readonly QuizPart[] = [
  {
    id: 'skull',
    name: 'The Skull',
    of: ['group.bones-of-cranium'],
    view: { show: ['group.bones-of-head'], turn: 35 },
    regionId: 'model.head-and-neck',
  },
  {
    id: 'spine',
    name: 'The Vertebral Column',
    of: ['group.vertebral-column'],
    view: { show: ['group.vertebral-column'], turn: 110 },
    regionId: 'model.back',
  },
  {
    id: 'chest',
    name: 'The Rib Cage',
    of: ['group.bones-of-thorax'],
    view: { show: ['group.bones-of-thorax', 'group.thoracic-vertebrae'] },
    regionId: 'model.thorax',
  },
  {
    id: 'arm',
    name: 'The Shoulder and the Arm',
    of: ['group.bones-of-pectoral-girdle', 'group.bones-of-arm-and-forearm'],
    view: { show: ['group.bones-of-upper-limb.right'] },
    regionId: 'model.upper-limb-right',
  },
  {
    id: 'hand',
    name: 'The Hand',
    of: ['group.bones-of-hand'],
    view: { show: ['group.bones-of-hand.right'] },
    regionId: 'model.upper-limb-right',
  },
  {
    id: 'pelvis',
    name: 'The Pelvis and the Leg',
    of: ['group.hip-bone', 'bone.sacrum', 'bone.coccyx', 'group.bones-of-thigh-and-leg'],
    view: {
      show: [
        'group.bones-of-lower-limb.left',
        'group.bones-of-lower-limb.right',
        'bone.sacrum',
        'bone.coccyx',
      ],
    },
  },
  {
    id: 'foot',
    name: 'The Foot',
    of: ['group.bones-of-foot'],
    view: { show: ['group.bones-of-foot.right'], turn: -30, tilt: 45 },
    regionId: 'model.lower-limb-right',
  },
];

const FAMILIES = ['parts', 'surfaces', 'landmarks', 'sutures'] as const;
const ONE_OF: Readonly<Record<(typeof FAMILIES)[number], string>> = {
  parts: 'part',
  surfaces: 'surface',
  landmarks: 'landmark',
  sutures: 'suture',
};

/** The bones of a part, one for each pair, without those nobody can see. */
function bonesOf(part: QuizPart): AnatomyNode[] {
  const bones = new Map<string, AnatomyNode>();
  for (const root of part.of.flatMap(nodesNamed)) {
    for (const node of [root, ...table.descendants(root.id)]) {
      const plain = stripSide(node.id);
      if (node.kind === 'bone' && !SEEN_TOO_LITTLE.has(plain)) bones.set(plain, node);
    }
  }
  return [...bones.values()];
}

/** Where a bone stands in the tree, below the two halves of the skeleton. */
function whereIs(node: AnatomyNode): string {
  const groups = table
    .path(node.id)
    .slice(2, -1)
    .map((step) => plainName(step.id))
    .filter((name) => name !== plainName(node.id));
  return groups.length > 0 ? `In the Anatomy Tree it stands under ${groups.join(' › ')}.` : '';
}

/** Three wrong names: bones of the same group first, then others of the part. */
function othersFor(
  bone: AnatomyNode,
  bones: readonly AnatomyNode[],
  random: () => number,
): string[] {
  const near = (other: AnatomyNode): number => {
    const own = new Set(table.path(bone.id).map((step) => stripSide(step.id)));
    return table.path(other.id).filter((step) => own.has(stripSide(step.id))).length;
  };
  return shuffled(
    bones.filter((other) => other !== bone),
    random,
  )
    .sort((a, b) => near(b) - near(a))
    .slice(0, 3)
    .map((other) => stripSide(other.id));
}

/** Everything that can be asked about a part of the body. The places need the content of the bones. */
export async function poolOf(part: QuizPart, random: () => number): Promise<Pool> {
  const bones = bonesOf(part);
  // The side that is in view when the quiz begins; of two sides one is taken by chance.
  const shown = new Set(part.view.show.flatMap((id) => [...rightIdsOf(id)]));
  const sideFor = (bone: AnatomyNode): string => {
    const [only, ...more] = nodesNamed(stripSide(bone.id)).filter((node) => shown.has(node.id));
    const pick = random() < 0.5 ? only : (more[0] ?? only);
    return pick?.id ?? bone.id;
  };

  const find: Candidate[] = bones.map((bone) => ({
    about: stripSide(bone.id),
    question: {
      type: 'identify-structure',
      key: 'find',
      prompt: `Find the ${plainName(bone.id).toLowerCase()}.`,
      explanation: whereIs(bone) || undefined,
      answer: stripSide(bone.id),
    },
  }));
  const name: Candidate[] = bones.map((bone) => ({
    about: stripSide(bone.id),
    question: {
      type: 'name-structure',
      key: 'name',
      prompt: 'Which bone is marked?',
      explanation: whereIs(bone) || undefined,
      subject: sideFor(bone),
      others: othersFor(bone, bones, random),
    },
  }));

  const described = bones.filter((bone) => contentIndex.entries[contentKeyOf(bone)] !== undefined);
  const contents = await Promise.all(
    described.map(async (bone) => [bone, await loadNodeContent(contentKeyOf(bone))] as const),
  );
  const place = contents.flatMap(([bone, content]) => placesOf(sideFor(bone), content, random));

  const choose: Candidate[] = quizzes.flatMap((quiz) =>
    quiz.questions.flatMap((question) =>
      question.type === 'single-choice' && quiz.parts.includes(part.id)
        ? [
            {
              about: `${quiz.id}/${question.key}`,
              // Taken out of its quiz it keeps the view it had there.
              question: { ...question, view: question.view ?? quiz.view },
            },
          ]
        : [],
    ),
  );
  return { find, name, place, choose };
}

function placesOf(boneId: string, content: NodeContent, random: () => number): Candidate[] {
  return FAMILIES.flatMap((family) => {
    // The left and the right one of a pair on a bone of the midline have one name.
    const byName = new Map(content[family].map((entry) => [plainPlace(entry.name), entry.key]));
    const keys = [...byName.values()];
    if (keys.length < 3) return [];
    return keys.map((key): Candidate => ({
      about: `${stripSide(boneId)}/${key}`,
      question: {
        type: 'name-place',
        key: 'place',
        prompt: `Which ${ONE_OF[family]} of the ${plainName(boneId).toLowerCase()} is marked?`,
        explanation: content[family].find((entry) => entry.key === key)?.summary,
        subject: boneId,
        family,
        answer: key,
        others: shuffled(
          keys.filter((other) => other !== key),
          random,
        ).slice(0, 3),
      },
    }));
  });
}

let made = 0;

/** The quiz for the choices of the dialog; it has fewer questions when there are not so many. */
export function makeQuiz(
  part: QuizPart,
  pool: Pool,
  kinds: readonly QuestionKind[],
  count: number,
  title: string,
): OwnQuiz {
  made += 1;
  return {
    id: `quiz.own-${Date.now().toString(36)}-${made}`,
    title,
    ...(part.regionId === undefined ? {} : { regionId: part.regionId }),
    view: part.view,
    questions: pickQuestions(pool, kinds, Math.min(count, countIn(pool, kinds)), Math.random),
    savedAt: new Date().toISOString(),
  };
}
