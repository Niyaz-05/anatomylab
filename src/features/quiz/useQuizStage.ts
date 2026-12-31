import { useMemo } from 'react';
import { viewportTokens } from '@/design-system';
import type { NodeContent, QuizQuestion } from '@/domain/content/schema';
import { type Given, givenOf, questionOf, type QuizRun } from '@/domain/quiz/run';
import { table } from '@/features/anatomy/anatomy';
import { useNodeContent } from '@/features/anatomy/content';
import { paintRegions, type Region, regionsOf } from '@/features/study/regions';
import { useQuizStore } from '@/stores/quiz';
import type { PaintArea, StagePaint, StageTurn, Verdict } from '@/viewer';
import {
  besides,
  framedMeshes,
  markedMeshes,
  nodesNamed,
  placeOf,
  shownMeshes,
  type Stand,
  standOfAnswer,
  standOfQuestion,
  standOfQuiz,
} from './questions';

/** What the 3D view shows for the quiz that is open. */
export interface QuizStage {
  readonly key: string;
  readonly meshIds: readonly string[];
  readonly markedMeshIds: readonly string[];
  readonly verdicts: ReadonlyMap<string, Verdict>;
  readonly paint: StagePaint | undefined;
  readonly turn: StageTurn;
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const NONE: readonly string[] = [];

/** The same things in view are the same list: a new list would be faded in anew. */
const lists = new Map<string, readonly string[]>();
function listOf(key: string, make: () => readonly string[]): readonly string[] {
  let list = lists.get(key);
  if (!list) {
    list = make();
    lists.set(key, list);
  }
  return list;
}

function standNow(run: QuizRun, pointing: 'question' | 'answer'): Stand {
  const question = run.phase === 'question' ? questionOf(run) : undefined;
  if (!question) return standOfQuiz(run.quiz);
  const answer =
    pointing === 'answer'
      ? standOfAnswer(run.quiz, question, givenOf(run)?.choice ?? null)
      : undefined;
  return answer ?? standOfQuestion(run.quiz, question);
}

/** Of two parts of a bone that overlap the first has the spot, as in the viewer of the parts. */
function alone(region: Region, all: readonly Region[]): Region {
  if (region.family !== 'parts' || region.shape.kind !== 'area') return region;
  const before = all.flatMap((other): PaintArea[] =>
    other.rank < region.rank && other.shape.kind === 'area' ? [other.shape.area] : [],
  );
  if (before.length === 0) return region;
  const area: PaintArea = {
    type: 'all',
    of: [region.shape.area, { type: 'not', of: { type: 'any', of: before } }],
  };
  return { ...region, shape: { kind: 'area', area } };
}

/** The place a question asks about, painted: blue, then green, with a wrong answer in red beside it. */
function paintFor(
  question: Extract<QuizQuestion, { type: 'name-place' }>,
  given: Given | undefined,
  content: NodeContent | undefined,
): StagePaint | undefined {
  const owner = table.get(question.subject);
  const asked = placeOf(question, question.answer, content);
  if (!owner || !asked) return undefined;
  const all = regionsOf(owner, content, question.family);
  const { selection, verdict } = viewportTokens;
  const wrong =
    given && !given.right && given.choice !== null
      ? placeOf(question, given.choice, content)
      : undefined;
  return paintRegions(owner, `quiz:${asked.id}:${given ? (wrong?.id ?? 'known') : 'asked'}`, [
    { region: alone(asked, all), colour: given ? verdict.right : selection, chosen: true },
    ...(wrong ? [{ region: alone(wrong, all), colour: verdict.wrong, chosen: false }] : []),
  ]);
}

/** The bones that are marked, and with what. */
function marksOf(run: QuizRun): Pick<QuizStage, 'markedMeshIds' | 'verdicts'> {
  const verdicts = new Map<string, Verdict>();
  const mark = (nodeIds: readonly string[], verdict: Verdict): void => {
    for (const meshId of markedMeshes(nodeIds)) verdicts.set(meshId, verdict);
  };
  const named = (name: string): string[] => nodesNamed(name).map((node) => node.id);
  if (run.phase === 'result') {
    // The bones that were asked for, as they were answered; a bone that was missed once is red.
    for (const right of [true, false]) {
      for (const index of run.asked) {
        const question = run.quiz.questions[index];
        if ((run.given[index]?.right ?? false) !== right) continue;
        if (question?.type === 'identify-structure') {
          mark(named(question.answer), right ? 'right' : 'wrong');
        } else if (question?.type === 'name-structure') {
          mark([question.subject], right ? 'right' : 'wrong');
        }
      }
    }
    return { markedMeshIds: NONE, verdicts };
  }
  const question = run.phase === 'question' ? questionOf(run) : undefined;
  const given = givenOf(run);
  let marked: readonly string[] = NONE;
  if (question?.type === 'identify-structure') {
    if (!given) marked = run.choice === null ? NONE : markedMeshes([run.choice]);
    else if (given.right && given.choice !== null) mark([given.choice], 'right');
    else {
      if (given.choice !== null) mark([given.choice], 'wrong');
      mark(named(question.answer), 'right');
    }
  } else if (question?.type === 'name-structure') {
    if (!given) marked = markedMeshes([question.subject]);
    else {
      if (!given.right && given.choice !== null) {
        mark([besides(question.subject, given.choice)], 'wrong');
      }
      mark([question.subject], 'right');
    }
  } else if (question?.type === 'single-choice' && question.marked) {
    marked = markedMeshes(question.marked.flatMap(named));
  }
  return { markedMeshIds: marked, verdicts };
}

/** The stage of the open quiz; null while none is open. */
export function useQuizStage(): QuizStage | null {
  const run = useQuizStore((state) => state.run);
  const pointing = useQuizStore((state) => state.pointing);
  const request = useQuizStore((state) => state.request);
  const asked = run?.phase === 'question' ? questionOf(run) : undefined;
  const owner = asked?.type === 'name-place' ? table.get(asked.subject) : undefined;
  // The names and places of a bone stand in its content, which is loaded when it is first needed.
  const state = useNodeContent(owner);
  const content = state.status === 'ready' ? state.content : undefined;
  return useMemo(() => {
    if (!run) return null;
    const question = run.phase === 'question' ? questionOf(run) : undefined;
    const stand = standNow(run, pointing);
    const family = question?.type === 'name-place' ? `:${question.family}` : '';
    const shown = `${stand.show.join('+')}${family}${content ? ':places' : ''}`;
    return {
      // While the same things are in view, the view glides from one question to the next.
      key: `quiz:${stand.show.join('+')}${family}`,
      meshIds: listOf(shown, () => shownMeshes(stand, question, content)),
      ...marksOf(run),
      paint:
        question?.type === 'name-place' ? paintFor(question, givenOf(run), content) : undefined,
      turn: {
        direction: { theta: radians(stand.turn), phi: radians(stand.tilt) },
        meshIds: listOf(`frame:${stand.frame.join('+')}`, () => framedMeshes(stand)),
        request,
      },
    };
  }, [run, pointing, request, content]);
}
