import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setViewerHandle, setViewerUnavailable } from '@/features/viewport/viewerAccess';
import { useSelectionStore } from '@/stores/selection';
import { useStudyStore } from '@/stores/study';
import { useUiStore } from '@/stores/ui';
import { renderApp, resetApp, select, selectFemur } from '@/test/renderApp';
import type { ViewerHandle } from '@/viewer';

/**
 * The study modes as a user meets them: Isolate, the lists of a bone with
 * their viewer, and Slices. What the 3D view draws for them is tested in
 * e2e/study.spec.ts.
 */
vi.mock('@/features/viewport/ModelViewport', () => ({
  default: () => (
    <div data-testid="viewport-stub" role="application" aria-label="3D view" tabIndex={-1} />
  ),
}));

beforeEach(resetApp);
afterEach(() => {
  resetApp();
  vi.restoreAllMocks();
});

describe('Isolate Mode', () => {
  it('opens Isolate Mode from its tab and gives the screen back as it was (INT-052, ADD-77)', async () => {
    const user = await renderApp();
    selectFemur();
    await user.click(screen.getByRole('tab', { name: 'Isolate' }));

    // The mode takes the whole window: the bars and the sheet of the main screen are away.
    const mode = screen.getByRole('region', { name: 'Isolate Mode: Femur (Left)' });
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Body systems' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Isolate' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    // The keyboard starts at the title of the new screen.
    expect(screen.getByRole('heading', { name: 'Isolate Mode: Femur (Left)' })).toHaveFocus();
    // What is written about the bone stands beside it, and can be scrolled from the keyboard.
    expect(await within(mode).findByText(/longest and strongest bone/)).toBeInTheDocument();
    expect(within(mode).getByRole('region', { name: 'About Femur (Left)' })).toHaveAttribute(
      'tabindex',
      '0',
    );

    // A bone of one side has six views (ADD-109); none is marked until one is chosen (ADD-75).
    const views = within(mode).getByRole('group', { name: 'Views' });
    const presets = within(views).getAllByRole('button');
    expect(presets.map((preset) => preset.textContent)).toEqual([
      'Anterior',
      'Lateral',
      'Posterior',
      'Medial',
      'Inferior',
      'Superior',
    ]);
    for (const preset of presets) expect(preset).toHaveAttribute('aria-pressed', 'false');
    await user.click(within(views).getByRole('button', { name: 'Lateral' }));
    expect(within(views).getByRole('button', { name: 'Lateral' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(useStudyStore.getState().turn).toEqual({
      theta: Math.PI / 2,
      phi: Math.PI / 2,
      request: 1,
    });

    // The cross: the main screen again, the bone still selected, the sheet small,
    // and the keyboard back on the tab the mode was opened from.
    await user.click(within(mode).getByRole('button', { name: 'Close Isolate Mode' }));
    expect(screen.queryByRole('region', { name: /^Isolate Mode/ })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    expect(useUiStore.getState().sheetSize).toBe('compact');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Isolate' })).toHaveFocus();
    });
    // Nothing of it is a step for Undo: the selection is the only one.
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
  });

  it('gives the keyboard back to the side bar when a panel closes after a mode', async () => {
    const user = await renderApp();
    selectFemur();
    await user.click(screen.getByRole('button', { name: 'Anatomy Tree' }));
    expect(screen.getByRole('region', { name: 'Anatomy Tree' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Isolate' }));
    expect(screen.queryByRole('region', { name: 'Anatomy Tree' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close Isolate Mode' }));
    // The tree is there again, but no button has opened it this time.
    const tree = screen.getByRole('region', { name: 'Anatomy Tree' });
    await user.click(within(tree).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Anatomy Tree' })).toHaveFocus();
  });

  it('enlarges the picture of a mode, and steps back out of it with Escape', async () => {
    const user = await renderApp();
    selectFemur();
    await user.click(screen.getByRole('tab', { name: 'Isolate' }));
    const mode = screen.getByRole('region', { name: 'Isolate Mode: Femur (Left)' });

    // Enlarged, only the picture and the control that shrinks it are left (`08_07`).
    await user.click(within(mode).getByRole('button', { name: 'Enlarge the picture' }));
    expect(within(mode).queryByRole('group', { name: 'Views' })).toBeNull();
    expect(within(mode).queryByRole('button', { name: 'Close Isolate Mode' })).toBeNull();
    expect(within(mode).getByRole('button', { name: 'Show the text again' })).toHaveFocus();

    // Undo and Redo rest while a mode is open: the main view behind it does not change.
    await user.keyboard('{Control>}z{/Control}');
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);

    // Escape is one step back each time: the column first, then the mode (our design).
    await user.keyboard('{Escape}');
    expect(within(mode).getByRole('group', { name: 'Views' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: /^Isolate Mode/ })).toBeNull();
    // The selection behind the mode is not closed by that key.
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    expect(screen.getByRole('tab', { name: 'Isolate' })).toBeInTheDocument();
  });

  it('offers a group the views of its side, and a bone of the midline six', async () => {
    const user = await renderApp();
    select('group.carpal-bones.left', 'Carpal Bones (Left)');
    await user.click(screen.getByRole('tab', { name: 'Isolate' }));
    const names = (): (string | null)[] =>
      within(screen.getByRole('group', { name: 'Views' }))
        .getAllByRole('button')
        .map((preset) => preset.textContent);
    expect(names()).toEqual(['Anterior', 'Lateral', 'Posterior']);
    await user.keyboard('{Escape}');

    select('bone.frontal-bone', 'Frontal Bone');
    await user.click(screen.getByRole('tab', { name: 'Isolate' }));
    expect(screen.getByRole('region', { name: 'Isolate Mode: Frontal Bone' })).toBeInTheDocument();
    expect(names()).toEqual([
      'Anterior',
      'L.Lateral',
      'Posterior',
      'R.Lateral',
      'Inferior',
      'Superior',
    ]);
  });
});

describe('the lists of a bone and their viewer', () => {
  it('lists the parts of a bone and shows the one that is clicked (INT-048, INT-049, INT-075)', async () => {
    const user = await renderApp();
    select('bone.sternum', 'Sternum');
    await user.click(screen.getByRole('tab', { name: 'Parts' }));
    const list = await screen.findByRole('list', { name: 'Parts of Sternum' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((row) => row.textContent),
    ).toEqual(['Body of Sternum', 'Manubrium of Sternum', 'Xiphoid Process']);
    await user.click(within(list).getByRole('button', { name: 'Manubrium of Sternum' }));

    // The viewer takes the whole window; the chosen part has a frame in its list.
    const viewer = screen.getByRole('region', { name: 'Parts: Sternum' });
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Parts: Sternum' })).toHaveFocus();
    expect(within(viewer).getByText('(Manubrium sterni)')).toBeInTheDocument();
    const cards = within(viewer).getByRole('list', { name: 'Parts of Sternum' });
    const card = (name: string): HTMLElement => within(cards).getByRole('button', { name });
    expect(card('Manubrium of Sternum')).toHaveAttribute('aria-current', 'true');
    expect(card('Body of Sternum')).not.toHaveAttribute('aria-current');
    // It says that the places are worked out.
    expect(within(viewer).getByText(/It is approximate/)).toBeInTheDocument();

    // Another part, and what is written about it behind the second tab.
    await user.click(card('Body of Sternum'));
    expect(card('Body of Sternum')).toHaveAttribute('aria-current', 'true');
    expect(within(viewer).getByText('(Corpus sterni)')).toBeInTheDocument();
    await user.click(within(viewer).getByRole('tab', { name: 'Description' }));
    expect(within(viewer).getByText(/Long middle piece/)).toBeInTheDocument();
    expect(within(viewer).getByText(/Sample text written for development/)).toBeInTheDocument();

    // The cross: the list again, with a frame round the part that was shown last (ADD-81).
    await user.click(within(viewer).getByRole('button', { name: 'Close Parts' }));
    const again = await screen.findByRole('list', { name: 'Parts of Sternum' });
    const row = within(again).getByRole('button', { name: 'Body of Sternum' });
    expect(row).toHaveAttribute('data-recent', 'true');
    await waitFor(() => {
      expect(row).toHaveFocus();
    });
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.sternum']);
    expect(useUiStore.getState().sheetSize).toBe('expanded');
  });

  it('lists the joint surfaces of a bone nothing is written about (D-70)', async () => {
    const user = await renderApp();
    select('bone.tibia.left', 'Tibia (Left)');
    await user.click(screen.getByRole('tab', { name: 'Surfaces' }));
    const list = await screen.findByRole('list', { name: 'Surfaces of Tibia (Left)' });
    // Sorted by name, and without the side: the title of the sheet names it.
    expect(
      within(list)
        .getAllByRole('button')
        .map((row) => row.textContent),
    ).toEqual([
      'Articular Facet of Medial Malleolus',
      'Fibular Articular Facet',
      'Inferior Articular Surface of Tibia',
      'Superior Articular Surface of Tibia',
    ]);
    await user.click(within(list).getByRole('button', { name: 'Fibular Articular Facet' }));
    const viewer = screen.getByRole('region', { name: 'Surfaces: Tibia (Left)' });
    await user.click(within(viewer).getByRole('tab', { name: 'Description' }));
    expect(within(viewer).getByText(/It meets: Fibula/)).toBeInTheDocument();
    // Nothing here is sample text: it follows from the model.
    expect(within(viewer).queryByText(/Sample text/)).toBeNull();
  });

  it('opens the sutures and the measuring points of the skull in the same viewer', async () => {
    const user = await renderApp();
    select('bone.parietal-bone.left', 'Parietal Bone (Left)');
    await user.click(screen.getByRole('tab', { name: 'Sutures' }));
    const sutures = await screen.findByRole('list', { name: 'Sutures of Parietal Bone (Left)' });
    expect(within(sutures).getAllByRole('button')).toHaveLength(4);

    await user.click(screen.getByRole('tab', { name: 'Craniometrics' }));
    const points = await screen.findByRole('list', {
      name: 'Craniometrics of Parietal Bone (Left)',
    });
    await user.click(within(points).getByRole('button', { name: 'Bregma (Parietal Part)' }));
    const viewer = screen.getByRole('region', { name: 'Craniometrics: Parietal Bone (Left)' });
    await user.click(within(viewer).getByRole('tab', { name: 'Description' }));
    expect(
      within(viewer).getByText('Meeting point of the coronal and sagittal sutures.'),
    ).toBeInTheDocument();
    // Escape leaves the viewer and nothing else.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: /^Craniometrics:/ })).toBeNull();
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.parietal-bone.left']);
  });
});

describe('Slices', () => {
  /** A 3D view that knows how tall the tibia is and has nothing to cut. */
  const handle: ViewerHandle = {
    flushGesture: () => undefined,
    frame: () => null,
    snapshot: () => false,
    bounds: () => ({ min: [0, 0.05, 0], max: [0.05, 0.4, 0.05] }),
    section: () => [],
  };

  it('lists the slices of a bone, shows one, and gives the list back (INT-051, INT-152)', async () => {
    // jsdom draws no pictures; the app carries on without them.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const user = await renderApp();
    select('bone.tibia.left', 'Tibia (Left)');
    await user.click(screen.getByRole('tab', { name: 'Slices' }));
    // Until the model is there, the list says so; also when none will come.
    expect(screen.getByText('The slices are being prepared…')).toBeInTheDocument();
    act(() => {
      setViewerUnavailable(true);
    });
    expect(screen.getByText(/the model is not loaded/)).toBeInTheDocument();
    act(() => {
      setViewerUnavailable(false);
      setViewerHandle(handle);
    });
    const list = screen.getByRole('list', { name: 'Slices of Tibia (Left)' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((row) => row.textContent),
    ).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => `Slice ${n}`));
    await user.click(within(list).getByRole('button', { name: 'Slice 2' }));

    const mode = screen.getByRole('region', { name: 'Slices Mode: Tibia (Left)' });
    expect(screen.getByRole('heading', { name: 'Slices Mode: Tibia (Left)' })).toHaveFocus();
    const slices = within(mode).getByRole('list', { name: 'Slices of Tibia (Left)' });
    const slice = (n: number): HTMLElement =>
      within(slices).getByRole('button', { name: `Slice ${n}` });
    expect(slice(2)).toHaveAttribute('aria-current', 'true');
    expect(within(slices).getByText('Selected structure').parentElement).toHaveTextContent(
      'Tibia (Left)',
    );
    expect(within(mode).getByRole('img', { name: /slice 2 of 7/ })).toBeInTheDocument();
    // The bars of the main screen stay in sight, but at rest (`14_34`).
    for (const bar of [
      screen.getByRole('navigation', { name: 'Main', hidden: true }),
      within(mode).getByRole('group', { name: 'Body systems', hidden: true }),
    ]) {
      expect(bar.closest('[inert]')).not.toBeNull();
    }
    // The 3D view lies behind the cut: nothing of it can be reached or turned.
    expect(screen.getByTestId('viewport-stub').closest('[inert]')).not.toBeNull();

    await user.click(slice(5));
    expect(slice(5)).toHaveAttribute('aria-current', 'true');
    expect(slice(2)).not.toHaveAttribute('aria-current');

    await user.click(within(mode).getByRole('button', { name: 'Back' }));
    const again = screen.getByRole('list', { name: 'Slices of Tibia (Left)' });
    const row = within(again).getByRole('button', { name: 'Slice 5' });
    expect(row).toHaveAttribute('data-recent', 'true');
    await waitFor(() => {
      expect(row).toHaveFocus();
    });
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.tibia.left']);

    // The frame belongs to this bone: the list of another one has none.
    select('bone.fibula.left', 'Fibula (Left)');
    const other = screen.getByRole('list', { name: 'Slices of Fibula (Left)' });
    for (const item of within(other).getAllByRole('button')) {
      expect(item).not.toHaveAttribute('data-recent');
    }
  });
});
