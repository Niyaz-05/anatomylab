import type { AnyQuiz, NodeContent, QuizQuestion, QuizViewRule } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { contentKeyOf, SIDE_SUFFIX, sideOfId, stripSideLabel } from '@/domain/ids';
import { hostOf, structureNodes, table } from '@/features/anatomy/anatomy';
import { structureIdsOf, visibilityIdsOf } from '@/features/anatomy/visibility';
import { type Region, regionMeshIds, regionsOf } from '@/features/study/regions';
import type { Vec3Tuple } from '@/viewer';
import { sideOfPlace } from './placeSides';
import { sceneOf } from './scenes';

/**
 * What the questions of a quiz mean on the model: which structures are right,
 * what the answers are called, what is in view and from which side.
 */

/** The nodes a name of a content file means: written without its side, the left and the right one. */
export function nodesNamed(name: string): readonly AnatomyNode[] {
  return [name, `${name}.left`, `${name}.right`].flatMap((id) => table.get(id) ?? []);
}

/** A wrong name, on the side of the structure that is asked about. */
export function besides(subjectId: string, name: string): string {
  const sided = `${name}${SIDE_SUFFIX[sideOfId(subjectId)]}`;
  return !table.has(name) && table.has(sided) ? sided : name;
}

/** What a click on the model chooses: a bone, also where one of its joint surfaces was hit. */
export function chosenNode(node: AnatomyNode): AnatomyNode {
  return hostOf(node) ?? node;
}

/** The structures that are right for "Find it". */
export const rightIdsOf = (answer: string): ReadonlySet<string> =>
  new Set(nodesNamed(answer).flatMap((node) => [...structureIdsOf(node.id)]));

export function isRight(question: QuizQuestion, choice: string): boolean {
  switch (question.type) {
    case 'identify-structure':
      return rightIdsOf(question.answer).has(choice);
    case 'name-structure':
      return choice === question.subject;
    default:
      return choice === question.answer;
  }
}

/** A name without its side: the other side has the same bone. */
export const plainName = (nodeId: string): string => {
  const [node] = nodesNamed(nodeId);
  return node ? stripSideLabel(node.name) : nodeId;
};

/** The place of a bone a question names by its key in the content file. */
export function placeOf(
  question: Extract<QuizQuestion, { type: 'name-place' }>,
  key: string,
  content: NodeContent | undefined,
): Region | undefined {
  const owner = table.get(question.subject);
  if (!owner) return undefined;
  const regions = regionsOf(owner, content, question.family);
  const slug = contentKeyOf(owner).split('.').slice(1).join('.');
  const end = `.${slug}.${key}${SIDE_SUFFIX[owner.side]}`;
  const named = regions.find((region) => region.id.endsWith(end));
  if (named) return named;
  // A joint surface goes by the name of its mesh; the file says which entry it is.
  const list = question.family === 'craniometrics' ? undefined : content?.[question.family];
  const entry = list?.find((one) => one.key === key);
  return regions.find((region) => region.name === entry?.name);
}

/** "Coronal Suture (Frontal Part)" and "Dacryon (Frontal Part; Left)" lose what stands in brackets. */
export const plainPlace = (name: string): string => name.replace(/ \([^)]*\)$/, '');

/** The words of an answer. Places need the content of their bone. */
export function answerText(
  question: QuizQuestion,
  key: string,
  content: NodeContent | undefined,
): string {
  switch (question.type) {
    case 'identify-structure':
      return table.get(key)?.name ?? key;
    case 'name-structure':
      return plainName(besides(question.subject, key));
    case 'name-place':
      return plainPlace(placeOf(question, key, content)?.name ?? '…');
    case 'single-choice':
      return question.options.find((option) => option.key === key)?.text ?? key;
  }
}

/** The key of the right answer. */
export const rightKeyOf = (question: QuizQuestion): string =>
  question.type === 'name-structure' ? question.subject : question.answer;

/** What the right answer is called. */
export const rightText = (question: QuizQuestion, content: NodeContent | undefined): string =>
  question.type === 'identify-structure'
    ? plainName(question.answer)
    : answerText(question, rightKeyOf(question), content);

const meshIdsOf = (nodeIds: readonly string[]): string[] => [
  ...new Set(
    nodeIds.flatMap((id) => visibilityIdsOf(id)).flatMap((id) => table.get(id)?.meshIds ?? []),
  ),
];

/** How the model stands: node IDs in place of meshes, degrees in place of radians. */
export interface Stand {
  readonly show: readonly string[];
  readonly frame: readonly string[];
  readonly turn: number;
  readonly tilt: number;
}

function standOf({ view }: AnyQuiz, own?: QuizViewRule): Stand {
  return {
    show: own?.show ?? view.show,
    // What the quiz is fitted to counts only while the same things are in view.
    frame: own?.frame ?? own?.show ?? view.frame ?? view.show,
    turn: own?.turn ?? view.turn ?? 0,
    tilt: own?.tilt ?? view.tilt ?? 90,
  };
}

/** How the model stands on the start panel and at the end. */
export const standOfQuiz = (quiz: AnyQuiz): Stand => standOf(quiz);

/**
 * How the model stands when a question begins. What a question marks can be
 * seen at once: a bone in its scene, and a place on its bone, which is shown
 * alone and from the side of the place. The other two begin as the quiz does,
 * so that the view does not tell where to look. A question may say otherwise.
 */
export function standOfQuestion(quiz: AnyQuiz, question: QuizQuestion): Stand {
  if (question.view === undefined && question.type === 'name-structure') {
    const subject = table.get(question.subject);
    const scene = subject && sceneOf(table, subject);
    if (scene) return scene;
  }
  if (question.type === 'name-place') {
    const show = [question.subject];
    const side = sideOfPlace(question.subject, question.family, question.answer);
    return { show, frame: show, ...side, ...question.view };
  }
  return standOf(quiz, question.view);
}

/**
 * The view that shows the answer to "Find it" when it was not found: the scene
 * of that bone, as far as the question has it in view. Of a left and a right
 * one, the one that is in view, and of two in view the one on the side that was
 * clicked.
 */
export function standOfAnswer(
  quiz: AnyQuiz,
  question: QuizQuestion,
  choice: string | null,
): Stand | null {
  if (question.type !== 'identify-structure') return null;
  const begun = standOfQuestion(quiz, question);
  const inView = new Set(meshIdsOf(begun.show));
  const nodes = nodesNamed(question.answer).filter((one) =>
    meshIdsOf([one.id]).some((id) => inView.has(id)),
  );
  const node = nodes.find((one) => one.side === sideOfId(choice ?? '')) ?? nodes[0];
  const scene = node ? sceneOf(table, node) : null;
  if (!scene) return null;
  const fits = meshIdsOf(scene.frame).every((id) => inView.has(id));
  return {
    show: begun.show,
    frame: fits ? scene.frame : begun.frame,
    turn: scene.turn,
    tilt: scene.tilt,
  };
}

/** The meshes in view for a stand, those of a bone's places included. */
export function shownMeshes(
  stand: Stand,
  question: QuizQuestion | undefined,
  content: NodeContent | undefined,
): string[] {
  const ids = meshIdsOf(stand.show);
  if (question?.type !== 'name-place') return ids;
  const owner = table.get(question.subject);
  if (!owner || stand.show.length > 1 || stand.show[0] !== owner.id) return ids;
  // As in the viewer of the list: the bone, and the joint surfaces only where they are listed.
  return regionMeshIds(owner, regionsOf(owner, content, question.family));
}

export const framedMeshes = (stand: Stand): string[] => meshIdsOf(stand.frame);

/** The meshes of structures, with the joint surfaces that lie on them. */
export const markedMeshes = (nodeIds: readonly string[]): string[] => meshIdsOf(nodeIds);

/**
 * The bones and teeth that can be chosen in a view, from the top down: the way
 * to answer "Find it" without a mouse. Our design (not observed).
 */
export function choosable(
  stand: Stand,
  middleOf: (nodeId: string) => Vec3Tuple | null,
): readonly string[] {
  const shown = new Set(stand.show.flatMap((id) => [...structureIdsOf(id)]));
  return structureNodes
    .filter((node) => shown.has(node.id) && node.kind !== 'feature')
    .map((node) => ({ id: node.id, middle: middleOf(node.id) ?? [0, 0, 0] }))
    .sort((a, b) => b.middle[1] - a.middle[1] || a.middle[0] - b.middle[0])
    .map(({ id }) => id);
}
