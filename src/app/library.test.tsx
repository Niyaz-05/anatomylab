import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlayerStore } from '@/features/media/playerStore';
import { detailedModelArrived } from '@/features/models/open';
import { setViewerHandle } from '@/features/viewport/viewerAccess';
import { useLibraryStore } from '@/stores/library';
import { BODY, useSceneStore } from '@/stores/scene';
import { useSelectionStore } from '@/stores/selection';
import { useStudyStore } from '@/stores/study';
import { useVisibilityStore } from '@/stores/visibility';
import { renderApp, resetApp, select, selectFemur } from '@/test/renderApp';
import { fakeViewerHandle } from '@/test/viewerHandle';

/**
 * Models, search, library, Save Screen and Hub as a user meets them. What the
 * 3D view makes of them is tested in e2e/models.spec.ts and e2e/library.spec.ts.
 */
vi.mock('@/features/viewport/ModelViewport', () => ({
  default: () => (
    <div data-testid="viewport-stub" role="application" aria-label="3D view" tabIndex={-1} />
  ),
}));

const PICTURE = 'data:image/jpeg;base64,AAAA';
const region = () => useVisibilityStore.getState().region?.id;

beforeEach(() => {
  resetApp();
  // jsdom has no player.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined);
});
afterEach(() => {
  resetApp();
  vi.restoreAllMocks();
});

describe('Models (F-22 to F-24, ADD-99 to ADD-102)', () => {
  it('opens the picker, shows a region and names it over the bar', async () => {
    const user = await renderApp();
    const button = screen.getByRole('button', { name: 'Models' });
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const picker = screen.getByRole('region', { name: 'Models' });
    expect(
      within(picker)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Female', 'Male', 'Detailed']);
    expect(within(picker).getByRole('tab', { name: 'Male' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(within(picker).getByRole('button', { name: 'Full Body' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await user.click(within(picker).getByRole('button', { name: 'Thorax' }));
    expect(screen.queryByRole('region', { name: 'Models' })).toBeNull();
    expect(region()).toBe('model.thorax');
    expect(screen.getByText('Region', { exact: false, selector: 'p' })).toHaveTextContent(
      'Region: Thorax',
    );
    // Undo leads back.
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(region()).toBeUndefined();
  });

  it('is closed by Escape and gives the keyboard back to its button', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Tools' }));
    await user.click(screen.getByRole('button', { name: 'Models' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Models' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Models' })).toHaveFocus();
    // Only the picker went: what lay under it stays.
    expect(screen.getByRole('region', { name: 'Tools' })).toBeInTheDocument();
  });

  it('gives a detailed model the screen to itself (ADD-101)', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Models' }));
    await user.click(screen.getByRole('tab', { name: 'Detailed' }));
    await user.click(screen.getByRole('button', { name: 'Bone Tissue' }));
    expect(useSceneStore.getState().wanted?.name).toBe('Bone Tissue');
    act(() => {
      detailedModelArrived('model.bone-tissue');
    });
    expect(screen.getByText('Detailed Model', { exact: false })).toHaveTextContent(
      'Detailed Model: Bone Tissue',
    );
    // No body systems, and nothing to cut.
    expect(screen.queryByRole('button', { name: /Skeletal/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tools' }));
    const tools = screen.getByRole('region', { name: 'Tools' });
    expect(within(tools).getByRole('group', { name: 'Annotate' })).toBeInTheDocument();
    expect(within(tools).queryByRole('group', { name: 'Cutting' })).toBeNull();
    // Of the tabs of the sheet only the description is there.
    select('tissue.trabeculae', 'Trabeculae');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Description']);
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Models' }));
    await user.click(screen.getByRole('tab', { name: 'Male' }));
    await user.click(screen.getByRole('button', { name: 'Full Body' }));
    expect(useSceneStore.getState().modelId).toBe(BODY);
    expect(screen.queryByText('Detailed Model', { exact: false })).toBeNull();
  });

  it('lists the models a bone is part of in its Models tab (ADD-102)', async () => {
    const user = await renderApp();
    selectFemur();
    await user.click(screen.getByRole('tab', { name: 'Models' }));
    const panel = screen.getByRole('tabpanel', { name: 'Models' });
    const names = within(panel)
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(names).toContain('Bone Tissue');
    expect(names).toContain('Full Body');
    expect(names).toContain('Lower Limb (Left)');
    expect(names).not.toContain('Thorax');
  });
});

describe('Search (F-39, ADD-103, ADD-104)', () => {
  it('searches on Enter, chooses from the list and keeps it open', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Search' }));
    const field = screen.getByRole('searchbox', { name: 'Search everything' });
    expect(field).toHaveFocus();
    await user.keyboard('femur');
    expect(screen.queryByRole('tab', { name: 'Structures' })).toBeNull();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('tab', { name: 'Structures' })).toBeInTheDocument();
    const group = screen.getByRole('region', { name: 'Skeletal System' });
    await user.click(within(group).getByRole('button', { name: /^Femur \(Left\)/ }));
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    expect(screen.getByRole('region', { name: 'Search' })).toBeInTheDocument();

    // Closed and opened again, the word and its results are there.
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByRole('searchbox', { name: 'Search everything' })).toHaveValue('femur');
    expect(await screen.findByRole('tab', { name: 'Structures' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search everything' })).not.toHaveFocus();
  });

  it('opens a place of a bone in the viewer of its list', async () => {
    const user = await renderApp();
    setViewerHandle(fakeViewerHandle());
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.keyboard('greater trochanter{Enter}');
    const group = await screen.findByRole('region', { name: 'Bone Landmarks' });
    const [first] = within(group).getAllByRole('button');
    if (!first) throw new Error('no landmark was found');
    await user.click(first);
    expect(useStudyStore.getState().mode).toMatchObject({ kind: 'regions', family: 'landmarks' });
  });

  it('says when nothing was found', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.keyboard('zzzzqqq{Enter}');
    expect(await screen.findByText('No results for “zzzzqqq”')).toBeInTheDocument();
  });
});

describe('Library (F-41, ADD-105)', () => {
  it('sorts, filters and marks the cards, and opens one on the model', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('link', { name: 'Library' }));
    expect(await screen.findByRole('heading', { name: 'Library' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Atlas' })).toHaveAttribute('aria-selected', 'true');
    const cards = (): (string | null)[] =>
      screen
        .getAllByRole('button', { name: /^Mark |off the favourites$/ })
        .map((heart) => heart.getAttribute('aria-label'));
    const count = cards().length;
    expect(screen.getByText(`${count} results`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Sort:/ }));
    await user.click(screen.getByRole('radio', { name: 'Name Z-A' }));
    expect(cards()[0]).toBe('Mark Vertebral Column from the Side');

    await user.click(screen.getByRole('button', { name: 'Mark Knee from the Front' }));
    await user.click(screen.getByRole('button', { name: 'Filter' }));
    await user.click(screen.getByRole('checkbox', { name: 'Marked with a heart only' }));
    await user.click(screen.getByRole('button', { name: 'View Content' }));
    expect(cards()).toEqual(['Take Knee from the Front off the favourites']);

    await user.click(screen.getByRole('button', { name: 'Knee from the Front' }));
    expect(window.location.pathname).toBe('/');
    expect(useLibraryStore.getState().recents[0]?.id).toBe('screen.knee-from-the-front');
  });

  it('finds a card by its title', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('link', { name: 'Library' }));
    await user.click(await screen.findByRole('button', { name: 'Search the library' }));
    await user.keyboard('skull front');
    expect(screen.getByText('1 result')).toBeInTheDocument();
  });
});

describe('Save Screen (F-43, DR-38, ADD-108)', () => {
  it('keeps the view with its picture in a new group, and opens it again', async () => {
    const user = await renderApp();
    setViewerHandle(fakeViewerHandle({ picture: () => PICTURE }));
    selectFemur();
    act(() => {
      useVisibilityStore.getState().replace({
        ...useVisibilityStore.getState(),
        overrides: { 'bone.sternum': 'hidden' },
      });
    });
    await user.click(screen.getByRole('button', { name: 'Save Screen' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save New Screen' });
    // The dialog ends the selection.
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    expect(await within(dialog).findByRole('img', { name: /as it will be saved/ })).toHaveAttribute(
      'src',
      PICTURE,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('needs a title');
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'No sternum');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Save to' }), 'new');
    await user.type(within(dialog).getByRole('textbox', { name: 'Name of the group' }), 'Chest');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const [saved] = useLibraryStore.getState().screens;
    expect(saved).toMatchObject({ title: 'No sternum', picture: PICTURE });
    expect(useLibraryStore.getState().groups[0]).toMatchObject({
      id: saved?.groupId,
      name: 'Chest',
    });

    act(() => {
      useVisibilityStore.getState().replace({ ...useVisibilityStore.getState(), overrides: {} });
    });
    await user.click(screen.getByRole('link', { name: 'Library' }));
    await user.click(await screen.findByRole('tab', { name: 'Content' }));
    await user.click(screen.getByRole('button', { name: 'No sternum' }));
    expect(window.location.pathname).toBe('/');
    expect(useVisibilityStore.getState().overrides).toEqual({ 'bone.sternum': 'hidden' });
  });

  it('deletes a screen from its menu', async () => {
    const user = await renderApp();
    setViewerHandle(fakeViewerHandle({ picture: () => PICTURE }));
    await user.click(screen.getByRole('button', { name: 'Save Screen' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save New Screen' });
    await within(dialog).findByRole('img', { name: /as it will be saved/ });
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Mine{Enter}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await user.click(screen.getByRole('link', { name: 'Library' }));
    await user.click(await screen.findByRole('tab', { name: 'Content' }));
    await user.click(screen.getByRole('button', { name: 'Options for Mine' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete this screen' }));
    expect(screen.queryByRole('button', { name: 'Mine' })).toBeNull();
    // What stays are the quizzes, and the card that makes another (INT-133).
    expect(screen.getByRole('button', { name: 'New Quiz' })).toBeInTheDocument();
  });
});

describe('Hub and the player (F-44, F-25, ADD-106, ADD-107)', () => {
  it('leads to the shelves and lists what was opened last', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Models' }));
    await user.click(screen.getByRole('button', { name: 'Abdomen' }));
    await user.click(screen.getByRole('link', { name: 'Hub' }));
    expect(await screen.findByRole('heading', { name: 'Hub' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Recents' }));
    const recents = screen.getByRole('complementary', { name: 'Recents' });
    await user.click(within(recents).getByRole('button', { name: /Abdomen/ }));
    expect(window.location.pathname).toBe('/');
    expect(region()).toBe('model.abdomen');

    await user.click(screen.getByRole('link', { name: 'Hub' }));
    await user.click(await screen.findByRole('link', { name: /^Videos/ }));
    expect(await screen.findByRole('tab', { name: 'Videos' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('plays a video over the page, with speed and captions', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('link', { name: 'Library' }));
    await user.click(await screen.findByRole('tab', { name: 'Videos' }));
    await user.click(screen.getByRole('button', { name: 'Sample clip (test pattern)' }));
    const player = await screen.findByRole('dialog', { name: /^Video: Sample clip/ });
    expect(usePlayerStore.getState().mediaId).toBe('media.sample-clip');
    const video = player.querySelector('video');
    await user.click(within(player).getByRole('button', { name: 'Speed' }));
    await user.click(within(player).getByRole('button', { name: '1.5' }));
    expect(video?.playbackRate).toBe(1.5);
    const captions = within(player).getByRole('button', { name: 'Captions' });
    await user.click(captions);
    expect(captions).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(window.location.pathname).toBe('/library');
  });
});
