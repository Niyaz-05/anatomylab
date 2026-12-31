import { showModel } from '@/features/models/open';
import { keepIdsOf, modelById } from '@/features/models/catalogue';
import { playVideo } from '@/features/media/playerStore';
import { openQuestion, openQuiz } from '@/features/quiz/open';
import { visibilityIdsOf } from '@/features/anatomy/visibility';
import { actions } from '@/stores/actions';
import { NO_ANNOTATIONS, useAnnotationsStore } from '@/stores/annotations';
import { useCameraStore } from '@/stores/camera';
import { type SavedScreen, type ScreenView, useLibraryStore } from '@/stores/library';
import { BODY, useSceneStore } from '@/stores/scene';
import {
  DEFAULT_SYSTEMS,
  NO_CUTS,
  type OverrideMap,
  type Region,
  useVisibilityStore,
} from '@/stores/visibility';
import { atlasScreen, type Card } from './cards';

/** Everything the view consists of now, ready to be written down (DR-38). */
export function viewNow(): ScreenView {
  const { overrides, systems, cuts, region } = useVisibilityStore.getState();
  const { labels, screenStrokes, modelStrokes, textBoxes, sketches } =
    useAnnotationsStore.getState();
  return {
    modelId: useSceneStore.getState().modelId,
    regionId: region?.id ?? null,
    pose: useCameraStore.getState().pose,
    overrides,
    systems,
    cuts,
    labels,
    screenStrokes,
    modelStrokes,
    textBoxes,
    sketches,
  };
}

/** What Home shows in it is worked out as it is opened, from `regionNodesOf`. */
function regionOf(regionId: string | null | undefined): Region | null {
  const model = regionId ? modelById(regionId) : undefined;
  return model?.kind === 'region' ? { id: model.id, keepIds: keepIdsOf(model), home: null } : null;
}

const regionNodesOf = (regionId: string | null | undefined): readonly string[] =>
  (regionId ? modelById(regionId)?.visibleNodeIds : undefined) ?? [];

const noteOpened = (id: string): void => {
  useLibraryStore.getState().opened({ kind: 'screen', id, openedAt: new Date().toISOString() });
};

/** Puts a saved screen in view; on the model it belongs to it is one step for Undo. */
export function openSavedScreen(screen: SavedScreen): void {
  const { view } = screen;
  const open = (): void => {
    actions.openView(screen.title, {
      visibility: {
        overrides: view.overrides,
        systems: view.systems,
        others: null,
        cuts: view.cuts,
        region: regionOf(view.regionId),
      },
      regionNodeIds: regionNodesOf(view.regionId),
      annotations: {
        labels: view.labels,
        screenStrokes: view.screenStrokes,
        modelStrokes: view.modelStrokes,
        textBoxes: view.textBoxes,
        sketches: view.sketches,
      },
      pose: view.pose,
    });
    noteOpened(screen.id);
  };
  if (view.modelId === useSceneStore.getState().modelId) open();
  else if (view.modelId === BODY) {
    // The body comes back first, as it was left; the screen goes on top of it.
    showModel(BODY, open);
  } else showModel(view.modelId, open);
}

/** Puts a screen of the atlas in view: a region, from a side, with some things left out. */
export function openAtlasScreen(id: string): void {
  const screen = atlasScreen(id);
  if (!screen) return;
  const open = (): void => {
    const overrides: OverrideMap = Object.fromEntries(
      screen.hiddenNodeIds.flatMap((nodeId) =>
        visibilityIdsOf(nodeId).map((structure) => [structure, 'hidden'] as const),
      ),
    );
    const radians = (degrees: number): number => (degrees * Math.PI) / 180;
    actions.openView(screen.title, {
      visibility: {
        overrides,
        systems: DEFAULT_SYSTEMS,
        others: null,
        cuts: NO_CUTS,
        region: regionOf(screen.regionId),
      },
      regionNodeIds: regionNodesOf(screen.regionId),
      annotations: NO_ANNOTATIONS,
      frame: {
        nodeIds: screen.nodeIds,
        from: { theta: radians(screen.direction.turn), phi: radians(screen.direction.tilt) },
      },
    });
    noteOpened(screen.id);
  };
  if (useSceneStore.getState().modelId === BODY) open();
  else showModel(BODY, open);
}

/**
 * Opens a card, of whatever kind, from the page `origin`, to which a quiz goes
 * back. True when it shows something in the 3D view.
 */
export function openCard(card: Pick<Card, 'id' | 'kind'>, origin: string): boolean {
  if (card.kind === 'quiz') return openQuiz(card.id, origin);
  if (card.kind === 'question') {
    const [quizId = '', key = ''] = card.id.split('/');
    return openQuestion(quizId, key, origin);
  }
  if (card.kind === 'video') {
    playVideo(card.id);
    return false;
  }
  if (card.kind === 'atlas') {
    openAtlasScreen(card.id);
    return true;
  }
  const saved = useLibraryStore.getState().screens.find((screen) => screen.id === card.id);
  if (!saved) return false;
  openSavedScreen(saved);
  return true;
}
