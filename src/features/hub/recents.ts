import { mediaItem } from '@/features/media/media';
import { playVideo } from '@/features/media/playerStore';
import { modelById, modelPicture, titleOf } from '@/features/models/catalogue';
import { showModel } from '@/features/models/open';
import { atlasScreen, screenPicture } from '@/features/library/cards';
import { openCard } from '@/features/library/screens';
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

function entryOf(recent: Recent, saved: readonly SavedScreen[]): RecentEntry | null {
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
  const atlas = atlasScreen(id);
  if (atlas) {
    return {
      key,
      kindLabel: 'Screen',
      title: atlas.title,
      picture: screenPicture(id),
      open: () => openCard({ id, kind: 'atlas' }),
    };
  }
  const own = saved.find((screen) => screen.id === id);
  if (!own) return null;
  return {
    key,
    kindLabel: 'My Screen',
    title: own.title,
    picture: own.picture,
    open: () => openCard({ id, kind: 'screen' }),
  };
}

/** What was opened, the last one first; what has been deleted since is left out. */
export const recentEntries = (
  recents: readonly Recent[],
  saved: readonly SavedScreen[],
): readonly RecentEntry[] =>
  recents.flatMap((recent) => {
    const entry = entryOf(recent, saved);
    return entry ? [entry] : [];
  });
