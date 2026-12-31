import {
  type AnyQuiz,
  type OwnQuiz,
  type ScreenPreset,
  screenPresetSchema,
} from '@/domain/content/schema';
import { videos } from '@/features/media/media';
import { titleOf } from '@/features/models/catalogue';
import { isOwnQuiz, kindLabelOf, quizPicture, quizzes } from '@/features/quiz/catalogue';
import type { SavedScreen } from '@/stores/library';
import { BODY } from '@/stores/scene';

/**
 * What the library and the search show as cards (F-41, ADD-105): the screens
 * that come with the app (the atlas), the screens the user has saved, the
 * videos and the quizzes. A single question of a quiz is a card in the search
 * only.
 */
export interface Card {
  readonly id: string;
  readonly kind: 'atlas' | 'screen' | 'video' | 'quiz' | 'question';
  readonly title: string;
  /** What stands at the foot of the card. */
  readonly kindLabel: string;
  readonly description: string | undefined;
  /** Address of the picture; none when there is no picture. */
  readonly picture: string | undefined;
  /** The model it belongs to: what the filter asks for. */
  readonly modelId: string;
  readonly groupId: string | null;
  /** When it was saved; ready-made ones have no date. */
  readonly savedAt: string | undefined;
  /** The user has made it and may delete it. */
  readonly own: boolean;
}

const files = import.meta.glob<unknown>('/content/screens/*.json', {
  eager: true,
  import: 'default',
});
export const atlasScreens: readonly ScreenPreset[] = Object.values(files)
  .map((raw) => screenPresetSchema.parse(raw))
  .sort((a, b) => a.order - b.order);

export const atlasScreen = (id: string): ScreenPreset | undefined =>
  atlasScreens.find((screen) => screen.id === id);

export const screenPicture = (id: string): string =>
  `${import.meta.env.BASE_URL}pictures/${id.replace('screen.', 'screen-')}.jpg`;

const atlasCards: readonly Card[] = atlasScreens.map((screen) => ({
  id: screen.id,
  kind: 'atlas',
  title: screen.title,
  kindLabel: 'Screen',
  description: screen.description,
  picture: screenPicture(screen.id),
  modelId: screen.regionId ?? BODY,
  groupId: null,
  savedAt: undefined,
  own: false,
}));

const videoCards: readonly Card[] = videos.map((video) => ({
  id: video.id,
  kind: 'video',
  title: video.title,
  kindLabel: 'Video',
  description: video.description,
  picture: video.poster,
  modelId: BODY,
  groupId: null,
  savedAt: undefined,
  own: false,
}));

const savedCard = (screen: SavedScreen): Card => ({
  id: screen.id,
  kind: 'screen',
  title: screen.title,
  kindLabel: 'My Screen',
  description: screen.description === '' ? undefined : screen.description,
  picture: screen.picture,
  modelId: screen.view.regionId ?? screen.view.modelId,
  groupId: screen.groupId,
  savedAt: screen.savedAt,
  own: true,
});

const quizCard = (quiz: AnyQuiz): Card => {
  const own = isOwnQuiz(quiz);
  return {
    id: quiz.id,
    kind: 'quiz',
    title: quiz.title,
    kindLabel: kindLabelOf(quiz),
    description: own ? undefined : quiz.description,
    picture: quizPicture(quiz),
    modelId: quiz.regionId ?? BODY,
    groupId: null,
    savedAt: own ? quiz.savedAt : undefined,
    own,
  };
};
const quizCards: readonly Card[] = quizzes.map(quizCard);

/**
 * The questions the search can find (INT-131): those whose words say what they
 * are about. "Which bone is marked?" says nothing without its picture.
 */
export const questionCards: readonly Card[] = quizzes.flatMap((quiz) =>
  quiz.questions
    .filter(({ type }) => type === 'identify-structure' || type === 'single-choice')
    .map((question) => ({
      ...quizCard(quiz),
      id: `${quiz.id}/${question.key}`,
      kind: 'question' as const,
      title: question.prompt,
      kindLabel: kindLabelOf(quiz).replace('Quiz', 'Question'),
      description: undefined,
    })),
);

export function cardsOf(
  saved: readonly SavedScreen[],
  ownQuizzes: readonly OwnQuiz[],
): readonly Card[] {
  return [
    ...atlasCards,
    ...ownQuizzes.map(quizCard),
    ...quizCards,
    ...saved.map(savedCard),
    ...videoCards,
  ];
}

export const SORTS = [
  { id: 'suggested', label: 'Suggested' },
  { id: 'a-z', label: 'Name A-Z' },
  { id: 'z-a', label: 'Name Z-A' },
  { id: 'recent', label: 'Most Recent' },
] as const;
export type SortId = (typeof SORTS)[number]['id'];

/** "Suggested" is the order the cards come in. The ones without a date come after those with one. */
export function sortCards(cards: readonly Card[], sort: SortId): readonly Card[] {
  if (sort === 'suggested') return cards;
  const byName = (a: Card, b: Card): number => a.title.localeCompare(b.title);
  if (sort === 'a-z') return [...cards].sort(byName);
  if (sort === 'z-a') return [...cards].sort((a, b) => byName(b, a));
  return [...cards].sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''));
}

/** The name of the model a card belongs to, for the filter. */
export const modelNameOf = (card: Card): string => titleOf(card.modelId);
