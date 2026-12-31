import { mediaItem } from '@/features/media/media';
import { playVideo } from '@/features/media/playerStore';
import { modelById, modelPicture, titleOf } from '@/features/models/catalogue';
import { showModel } from '@/features/models/open';
import { atlasScreen, screenPicture } from '@/features/library/cards';
import { openCard } from '@/features/library/screens';
import type { OwnQuiz } from '@/domain/content/schema';
import { kindLabelOf, quizPicture, quizzes } from '@/features/quiz/catalogue';
import type { Recent, SavedScreen } from '@/stores/library';
import { BODY } from '@/stores/scene';

/** One line of the list "Recents" (F-44, ADD-107): a picture, the kind and the name. */
export interface RecentEntry {
  readonly key: string;
  readonly kindLabel: string;
  readonly title: string;
  readonly picture: string | undefined;
  /** Opens it. True when it shows something in the 3D view. */
  readonly open: () => boolean;
}

const HUB = '/hub';

function entryOf(
  recent: Recent,
  saved: readonly SavedScreen[],
  ownQuizzes: readonly OwnQuiz[],
): RecentEntry | null {
  const { kind, id } = recent;
  const key = `${kind}:${id}`;
  if (kind === 'model') {
    const model = modelById(id);
    if (!model && id !== BODY) return null;
    return {
      key,
      kindLabel: model?.kind === 'detailed' ? 'Detailed Model' : 'Male Model',
      title: titleOf(id),
      picture: modelPicture(id),
      open: () => {
        showModel(id);
        return true;
      },
    };
  }
  if (kind === 'video') {
    const video = mediaItem(id);
    if (!video) return null;
    return {
      key,
      kindLabel: 'Video',
      title: video.title,
      picture: video.poster,
      open: () => {
        playVideo(id);
        return false;
      },
    };
  }
  if (kind === 'quiz') {
    const quiz = quizzes.find((one) => one.id === id) ?? ownQuizzes.find((one) => one.id === id);
    if (!quiz) return null;
    return {
      key,
      kindLabel: kindLabelOf(quiz),
      title: quiz.title,
      picture: quizPicture(quiz),
      open: () => openCard({ id, kind }, HUB),
    };
  }
  const atlas = atlasScreen(id);
  if (atlas) {
    return {
      key,
      kindLabel: 'Screen',
      title: atlas.title,
      picture: screenPicture(id),
      open: () => openCard({ id, kind: 'atlas' }, HUB),
    };
  }
  const own = saved.find((screen) => screen.id === id);
  if (!own) return null;
  return {
    key,
    kindLabel: 'My Screen',
    title: own.title,
    picture: own.picture,
    open: () => openCard({ id, kind: 'screen' }, HUB),
  };
}

/** What was opened, the last one first; what has been deleted since is left out. */
export const recentEntries = (
  recents: readonly Recent[],
  saved: readonly SavedScreen[],
  ownQuizzes: readonly OwnQuiz[],
): readonly RecentEntry[] =>
  recents.flatMap((recent) => {
    const entry = entryOf(recent, saved, ownQuizzes);
    return entry ? [entry] : [];
  });
