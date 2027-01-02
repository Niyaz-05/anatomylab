import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearToasts, ToastProvider } from '@/design-system';
import { structuresOf } from '@/features/anatomy/anatomy';
import { systemStructureIds } from '@/features/anatomy/visibility';
import { actions, resetModelState } from '@/stores/actions';
import { useSelectionStore } from '@/stores/selection';
import { DEFAULT_TAB, useUiStore } from '@/stores/ui';
import { useVisibilityStore } from '@/stores/visibility';
import { TreePanel } from './TreePanel';

const VOMER_PATH = [
  'system.skeletal',
  'group.axial-skeleton',
  'group.bones-of-head',
  'group.bones-of-cranium',
  'group.bones-of-viscerocranium',
];

function reset(): void {
  resetModelState();
  useUiStore.setState({
    openPanel: 'tree',
    sheetSize: 'compact',
    activeTab: DEFAULT_TAB,
    expandedTreeIds: {},
    treeQuery: '',
  });
  clearToasts();
}

function renderPanel(): ReturnType<typeof userEvent.setup> {
  const user = userEvent.setup();
  render(
    <ToastProvider>
      <TreePanel />
    </ToastProvider>,
  );
  return user;
}

const open = (ids: readonly string[]): void => {
  act(() => {
    useUiStore.getState().expandTreeRows(ids);
  });
};
const labels = (): (string | null)[] =>
  screen.getAllByRole('treeitem').map((row) => row.querySelector('[id*="label"]')!.textContent);
const item = (name: string): HTMLElement => screen.getByRole('treeitem', { name });
const overrides = () => useVisibilityStore.getState().overrides;
const systems = () => useVisibilityStore.getState().systems;
const FEMUR_PATH = [
  'system.skeletal',
  'group.appendicular-skeleton',
  'group.bones-of-lower-limb.left',
  'group.bones-of-free-part-of-lower-limb.left',
  'group.bones-of-thigh-and-leg.left',
];

beforeEach(reset);
afterEach(reset);

describe('anatomy tree panel', () => {
  it('opens with the cursor in the search field, behind the text typed earlier', async () => {
    useUiStore.setState({ treeQuery: 'femur' });
    const user = renderPanel();
    const field = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search this model' });
    expect(field).toHaveFocus();
    expect(field).toHaveValue('femur');
    expect(field.selectionStart).toBe(5);
    expect(screen.getAllByRole('treeitem').length).toBeGreaterThan(12);
    // As in the reference, typing adds to the old text (INT-122).
    await user.keyboard('femur');
    expect(field).toHaveValue('femurfemur');
    expect(await screen.findByText('No results')).toBeInTheDocument();
    expect(screen.queryAllByRole('treeitem')).toHaveLength(0);
    expect(useUiStore.getState().treeQuery).toBe('femurfemur');
  });

  it('reduces the tree to the matches and brings the earlier tree back', async () => {
    open(['system.skeletal']);
    const user = renderPanel();
    expect(screen.getAllByRole('treeitem')).toHaveLength(13);
    // The line that reports the results is there before there is anything to
    // report: a screen reader announces changes in a line it already knows.
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    await user.keyboard('hyoid bone');
    await waitFor(() => {
      expect(labels()).toEqual(['Skeletal System', 'Axial Skeleton', 'Hyoid Bone']);
    });
    // The found piece is printed in bold.
    expect(item('Hyoid Bone').querySelector('b')).toHaveTextContent('Hyoid');
    expect(status).toHaveTextContent('1 result');
    // What the tree remembers as open is not touched by a search (ADD-12).
    expect(useUiStore.getState().expandedTreeIds).toEqual({ 'system.skeletal': true });
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => {
      expect(screen.getAllByRole('treeitem')).toHaveLength(13);
    });
    expect(status).toBeEmptyDOMElement();
  });

  it('finds a structure by another name and shows that name', async () => {
    const user = renderPanel();
    await user.keyboard('kneecap');
    // Two rows carry the name: the group, and in it the bone, which has the
    // other name. That name is seen in the row, so it is part of how the row
    // is called.
    const rows = await screen.findAllByRole('treeitem', { name: /^Patella \(Left\)/ });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAccessibleName('Patella (Left)');
    expect(rows[1]).toHaveAccessibleName('Patella (Left) Kneecap');
    expect(screen.getByRole('status')).toHaveTextContent('2 results');
  });

  it('says so when only names that come close are shown', async () => {
    const user = renderPanel();
    await user.keyboard('humerous');
    expect(
      await screen.findByText('Nothing matches as typed. Showing the closest names.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('treeitem', { name: 'Humerus (Left)' })).toHaveLength(2);
  });

  it('closes a row during a search without changing what the tree remembers', async () => {
    const user = renderPanel();
    await user.keyboard('femur');
    const limb = await screen.findByRole('treeitem', { name: 'Bones of Lower Limb (Left)' });
    const before = screen.getAllByRole('treeitem').length;
    await user.click(limb.querySelector('[data-tree-toggle]')!);
    expect(limb).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('treeitem').length).toBeLessThan(before);
    expect(useUiStore.getState().expandedTreeIds).toEqual({});
    // A new text starts with every row above a match open again.
    await user.click(screen.getByRole('searchbox'));
    await user.keyboard('{Backspace}');
    expect(screen.getByRole('searchbox')).toHaveValue('femu');
    await waitFor(() => {
      expect(item('Bones of Lower Limb (Left)')).toHaveAttribute('aria-expanded', 'true');
    });
  });

  it('selects a result and keeps the search as it is', async () => {
    const user = renderPanel();
    await user.keyboard('hyoid bone');
    await user.click(await screen.findByRole('treeitem', { name: 'Hyoid Bone' }));
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.hyoid-bone']);
    expect(item('Hyoid Bone')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('searchbox')).toHaveValue('hyoid bone');
    expect(labels()).toEqual(['Skeletal System', 'Axial Skeleton', 'Hyoid Bone']);
  });

  it('hides and shows a structure with the eye of its row', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    const vomer = item('Vomer');
    const eye = within(vomer).getByRole('button', { name: 'Hide Vomer' });
    expect(eye).toHaveAttribute('title', 'Hide');
    // The controls of a row that is shown wait for the pointer.
    expect(eye).not.toHaveAttribute('data-pinned');
    await user.click(eye);
    expect(overrides()).toEqual({ 'bone.vomer': 'hidden' });
    // The eye is not the row: nothing is selected by it (ADD-67).
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    // The tooltip now says "Show" (INT-056); the row is greyed and keeps its
    // crossed eye and its menu button in sight (F-29, ADD-65).
    const shown = within(vomer).getByRole('button', { name: 'Show Vomer' });
    expect(shown).toHaveAttribute('title', 'Show');
    expect(shown).toHaveAttribute('data-eye', 'hidden');
    expect(shown).toHaveAttribute('data-pinned');
    expect(within(vomer).getByRole('button', { name: 'More options for Vomer' })).toHaveAttribute(
      'data-pinned',
    );
    expect(vomer).toHaveClass('muted');
    // The rows above it carry the sign for "shown in part" (INT-105), and only that.
    const group = item('Bones of Viscerocranium');
    const sign = within(group).getByRole('button', { name: 'Show Bones of Viscerocranium' });
    expect(sign).toHaveAttribute('data-eye', 'partly');
    expect(sign).toHaveAttribute('data-pinned');
    expect(
      within(group).getByRole('button', { name: 'More options for Bones of Viscerocranium' }),
    ).not.toHaveAttribute('data-pinned');
    expect(group).not.toHaveClass('muted');
    expect(
      within(item('Skeletal System')).getByRole('button', { name: 'Show Skeletal System' }),
    ).toHaveAttribute('data-eye', 'partly');

    await user.click(shown);
    expect(overrides()).toEqual({});
    expect(vomer).not.toHaveClass('muted');
  });

  it('shows everything under a row from the sign of a group that is shown in part', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    await user.click(within(item('Vomer')).getByRole('button', { name: 'Hide Vomer' }));
    await user.click(within(item('Mandible')).getByRole('button', { name: 'Hide Mandible' }));
    await user.click(
      within(item('Bones of Viscerocranium')).getByRole('button', {
        name: 'Show Bones of Viscerocranium',
      }),
    );
    expect(overrides()).toEqual({});
  });

  it('hides the joint surfaces of a bone with it (ADD-64)', async () => {
    open([...FEMUR_PATH, 'group.femur.left']);
    const user = renderPanel();
    const [group, bone] = screen.getAllByRole('treeitem', { name: 'Femur (Left)' });
    await user.click(within(bone!).getByRole('button', { name: 'Hide Femur (Left)' }));
    // The rows of its surfaces carry the crossed eye as well ...
    expect(
      within(item('Head of Femur (Left)')).getByRole('button', {
        name: 'Show Head of Femur (Left)',
      }),
    ).toHaveAttribute('data-eye', 'hidden');
    // ... and the group above the bone and its surfaces counts as hidden altogether.
    expect(within(group!).getByRole('button', { name: 'Show Femur (Left)' })).toHaveAttribute(
      'data-eye',
      'hidden',
    );
    // Showing the bone brings the surfaces back.
    await user.click(within(bone!).getByRole('button', { name: 'Show Femur (Left)' }));
    expect(overrides()).toEqual({});
  });

  it('shows a hidden row that is chosen, and selects it (ADD-66)', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    await user.click(within(item('Vomer')).getByRole('button', { name: 'Hide Vomer' }));
    await user.click(within(item('Mandible')).getByRole('button', { name: 'Hide Mandible' }));
    await user.click(item('Vomer'));
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.vomer']);
    // Whatever else was hidden stays hidden.
    expect(overrides()['bone.vomer']).toBeUndefined();
    expect(overrides()['bone.mandible']).toBe('hidden');
  });

  it('switches a whole system off and on with the eye of its row (ADD-67)', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    await user.click(within(item('Vomer')).getByRole('button', { name: 'Hide Vomer' }));
    const system = item('Skeletal System');
    // Shown in part: the sign shows everything under the row.
    await user.click(within(system).getByRole('button', { name: 'Show Skeletal System' }));
    expect(overrides()).toEqual({});
    await user.click(within(system).getByRole('button', { name: 'Hide Skeletal System' }));
    expect(systems()['system.skeletal']?.enabled).toBe(false);
    expect(system).toHaveClass('muted');
    const eye = within(system).getByRole('button', { name: 'Show Skeletal System' });
    expect(eye).toHaveAttribute('data-eye', 'off');
    await user.click(eye);
    expect(systems()['system.skeletal']?.enabled).toBe(true);
    expect(overrides()).toEqual({});
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    // A system that is still planned has no controls at all.
    expect(within(item('Respiratory System Planned')).queryByRole('button')).toBeNull();
  });

  it('brings a row out of a system that is switched off (ADD-66)', async () => {
    open(['system.skeletal']);
    act(() => {
      actions.setSystemStep(
        'system.skeletal',
        0,
        'Hide Skeletal',
        systemStructureIds('system.skeletal'),
      );
    });
    const user = renderPanel();
    const axial = item('Axial Skeleton');
    expect(axial).toHaveClass('muted');
    const eye = within(axial).getByRole('button', { name: 'Show Axial Skeleton' });
    expect(eye).toHaveAttribute('title', 'Show');
    await user.click(eye);
    // The system is on again, with everything else of it hidden.
    expect(systems()['system.skeletal']?.enabled).toBe(true);
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    expect(axial).not.toHaveClass('muted');
    expect(
      within(item('Appendicular Skeleton')).getByRole('button', {
        name: 'Show Appendicular Skeleton',
      }),
    ).toHaveAttribute('data-eye', 'hidden');
    expect(
      within(item('Skeletal System')).getByRole('button', { name: 'Show Skeletal System' }),
    ).toHaveAttribute('data-eye', 'partly');
  });

  it('opens the menu of a row, which fades it, and returns to the row', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    const vomer = item('Vomer');
    const more = within(vomer).getByRole('button', { name: 'More options for Vomer' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    const menu = await screen.findByRole('menu', { name: 'Options for Vomer' });
    expect(more).toHaveAttribute('aria-expanded', 'true');
    // The four entries of the reference (INT-123); all of them can be chosen.
    const entries = [...menu.querySelectorAll('[role^="menuitem"]')];
    expect(entries.map((entry) => entry.textContent)).toEqual([
      'Hide',
      'Hide others',
      'Fade',
      'Fade others',
    ]);
    expect(entries.filter((entry) => entry.getAttribute('aria-disabled') === 'true')).toEqual([]);
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Fade' }));
    expect(overrides()).toEqual({ 'bone.vomer': 'faded' });
    // Neither the menu button nor Fade selects the row (ADD-71).
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    await waitFor(() => {
      expect(vomer).toHaveFocus();
    });

    // The entry is in force now; choosing it again ends the fading.
    await user.click(more);
    const again = await screen.findByRole('menu', { name: 'Options for Vomer' });
    const fade = within(again).getByRole('menuitemcheckbox', { name: 'Fade' });
    expect(fade).toBeChecked();
    await user.click(fade);
    expect(overrides()).toEqual({});
  });

  it('hides the others from the menu of a row, which becomes the selection (ADD-72)', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    const more = within(item('Vomer')).getByRole('button', { name: 'More options for Vomer' });
    await user.click(more);
    const menu = await screen.findByRole('menu', { name: 'Options for Vomer' });
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Hide others' }));
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.vomer']);
    expect(overrides()['bone.vomer']).toBeUndefined();
    expect(overrides()['bone.mandible']).toBe('hidden');
    expect(Object.keys(overrides())).toHaveLength(structuresOf('system.skeletal').length - 1);
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });

    // In force for the selection: marked in its menu, and taken back when chosen again.
    await user.click(more);
    const again = await screen.findByRole('menu', { name: 'Options for Vomer' });
    const others = within(again).getByRole('menuitemcheckbox', { name: 'Hide others' });
    expect(others).toBeChecked();
    await user.click(others);
    expect(overrides()).toEqual({});
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.vomer']);
  });

  it('fades the others from the menu of a row until the selection changes (ADD-69)', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    await user.click(within(item('Vomer')).getByRole('button', { name: 'More options for Vomer' }));
    const menu = await screen.findByRole('menu', { name: 'Options for Vomer' });
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Fade others' }));
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.vomer']);
    expect(useVisibilityStore.getState().others?.kind).toBe('fade');
    // Nothing is written down for the others, so no row carries a sign.
    expect(overrides()).toEqual({});
    await user.click(item('Mandible'));
    expect(useVisibilityStore.getState().others).toBeNull();
  });

  it('offers only Fade for a whole system', async () => {
    const user = renderPanel();
    await user.click(
      within(item('Skeletal System')).getByRole('button', {
        name: 'More options for Skeletal System',
      }),
    );
    const menu = await screen.findByRole('menu', { name: 'Options for Skeletal System' });
    const usable = [...menu.querySelectorAll('[role^="menuitem"]')].filter(
      (entry) => entry.getAttribute('aria-disabled') !== 'true',
    );
    expect(usable.map((entry) => entry.textContent)).toEqual(['Fade']);
  });

  it('opens the menu of the focused row from the keyboard', async () => {
    open(VOMER_PATH);
    const user = renderPanel();
    const vomer = item('Vomer');
    vomer.focus();
    await user.keyboard('{ContextMenu}');
    const menu = await screen.findByRole('menu', { name: 'Options for Vomer' });
    await waitFor(() => {
      expect(within(menu).getByRole('menuitemcheckbox', { name: 'Hide' })).toHaveFocus();
    });
    await user.keyboard('{Enter}');
    expect(overrides()).toEqual({ 'bone.vomer': 'hidden' });
    await waitFor(() => {
      expect(vomer).toHaveFocus();
    });
    // A planned system has no menu to open.
    item('Respiratory System Planned').focus();
    await user.keyboard('{ContextMenu}');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('moves from one row menu to another with one click', async () => {
    open(['system.skeletal']);
    const user = renderPanel();
    await user.click(
      within(item('Axial Skeleton')).getByRole('button', {
        name: 'More options for Axial Skeleton',
      }),
    );
    expect(
      await screen.findByRole('menu', { name: 'Options for Axial Skeleton' }),
    ).toBeInTheDocument();
    await user.click(
      within(item('Appendicular Skeleton')).getByRole('button', {
        name: 'More options for Appendicular Skeleton',
      }),
    );
    expect(
      await screen.findByRole('menu', { name: 'Options for Appendicular Skeleton' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('menu')).toHaveLength(1);
  });

  it('has a Mapped tab whose content is not decided yet', async () => {
    const user = renderPanel();
    expect(screen.getByRole('tab', { name: 'Structures' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('tab', { name: 'Mapped' }));
    expect(screen.queryByRole('tree')).toBeNull();
    expect(screen.getByRole('tabpanel', { name: 'Mapped' })).toHaveTextContent('Not decided yet');
    await user.click(screen.getByRole('tab', { name: 'Structures' }));
    expect(screen.getByRole('tree', { name: 'Structures' })).toBeInTheDocument();
  });
});
