import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { structuresOf } from '@/features/anatomy/anatomy';
import { othersPlanOf, structureIdsOf, visibilityIdsOf } from '@/features/anatomy/visibility';
import { actions, type FrameStyle, setCameraFramer } from '@/stores/actions';
import { DEFAULT_CAMERA_POSE, posesEqual, useCameraStore } from '@/stores/camera';
import { usePreferencesStore } from '@/stores/preferences';
import { useSelectionStore } from '@/stores/selection';
import { useUiStore } from '@/stores/ui';
import { useVisibilityStore } from '@/stores/visibility';
import { renderApp, resetApp, selectFemur } from '@/test/renderApp';
import { App } from './App';

// The 3D view needs WebGL, which jsdom does not have. The shell is tested
// around a stand-in that can be given the keyboard focus, as the view can.
vi.mock('@/features/viewport/ModelViewport', () => ({
  default: () => (
    <div data-testid="viewport-stub" role="application" aria-label="3D view" tabIndex={-1} />
  ),
}));

/** A device with a voice of its own; jsdom has none. Returns what the voice was asked to say. */
function giveVoice(): string[] {
  const said: string[] = [];
  const voice = { name: 'Near', lang: 'en-GB', localService: true, default: true };
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [voice],
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    cancel: () => undefined,
    speak: (utterance: { text: string }) => {
      said.push(utterance.text);
    },
  });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      readonly text: string;
      constructor(text: string) {
        this.text = text;
      }
      addEventListener(): void {
        // Nothing is heard here, so nothing ends either.
      }
    },
  );
  return said;
}

const atDefault = (): boolean => posesEqual(useCameraStore.getState().pose, DEFAULT_CAMERA_POSE);

const FEMUR_PATH = [
  'system.skeletal',
  'group.appendicular-skeleton',
  'group.bones-of-lower-limb.left',
  'group.bones-of-free-part-of-lower-limb.left',
  'group.bones-of-thigh-and-leg.left',
  'group.femur.left',
];

beforeEach(resetApp);
afterEach(resetApp);
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('app shell', () => {
  it('lays out the navigation, the system bar and an empty top bar', async () => {
    await renderApp();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual(['Hub', 'Library', 'Help & About']);
    expect(
      within(nav)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Search', 'Anatomy Tree', 'Tools', 'Settings', 'Save Screen']);

    const systems = screen.getByRole('group', { name: 'Body systems' });
    const names = within(systems)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'));
    expect(names).toEqual([
      'Models',
      'Skeletal, Bone',
      'Connective T., Off',
      'Muscular, Off',
      'Arterial, Off',
      'Venous, Off',
      'Lymphatic, Off',
      'Nervous, Off',
      'Respiratory, Off',
      'Digestive, Off',
      'Endocrine, Off',
      'Urogenital, Off',
      'Integumentary, Off',
    ]);

    // Nothing has happened yet: no Home, no Undo, no Redo, no path, no sheet.
    for (const name of ['Home', 'Undo', 'Redo'])
      expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Location of the selection' })).toBeNull();
    // The only region on screen is the (empty) notification area.
    expect(
      screen.queryAllByRole('region').filter((region) => region.tagName === 'SECTION'),
    ).toEqual([]);
  });

  it('says so when something that is not built yet is pressed', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Respiratory, Off' }));
    expect(await screen.findByText('Respiratory: not available yet')).toBeInTheDocument();
  });

  it('selects a structure from the tree and shows its path and its sheet', async () => {
    const user = await renderApp();
    // In place of the 3D view: notes what it is asked to go to.
    const shown: [nodeIds: readonly string[], style: FrameStyle][] = [];
    setCameraFramer((nodeIds, style) => {
      shown.push([nodeIds, style]);
      return null;
    });
    act(() => {
      useUiStore.getState().expandTreeRows(FEMUR_PATH);
    });
    const treeButton = screen.getByRole('button', { name: 'Anatomy Tree' });
    expect(treeButton).toHaveAttribute('aria-expanded', 'false');
    await user.click(treeButton);
    expect(treeButton).toHaveAttribute('aria-expanded', 'true');

    const tree = screen.getByRole('tree', { name: 'Structures' });
    // The reference structure: a group row, then the bone itself and its articular surfaces.
    const rows = within(tree).getAllByRole('treeitem', { name: 'Femur (Left)' });
    expect(rows).toHaveLength(2);
    await user.click(rows[1]!);
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    // A row of the tree also takes the view to its structure (ADD-34).
    expect(shown).toEqual([[['bone.femur.left'], 'structure']]);

    const path = screen.getByRole('navigation', { name: 'Location of the selection' });
    expect(
      within(path)
        .getAllByRole('button')
        .map((crumb) => crumb.textContent),
    ).toEqual([
      'Skeletal System',
      'Appendicular',
      'Lower Limb',
      'Free Part of Lower Limb',
      'Thigh & Leg',
      // The group of the bone and the bone itself, both by their full name
      // (research screenshot 12_02).
      'Femur (Left)',
      'Femur (Left)',
    ]);
    expect(within(path).getAllByRole('button').at(-1)).toHaveAttribute('aria-current', 'location');

    const sheet = screen.getByRole('region', { name: 'Femur (Left)' });
    // The Latin name stands in brackets under the name.
    expect(within(sheet).getByText('(Femur)', { selector: '[lang="la"]' })).toBeInTheDocument();
    // Every tab carries a picture, which is not part of its name.
    expect(
      within(sheet)
        .getAllByRole('tab')
        .every((tab) => tab.querySelector('[aria-hidden="true"] svg') !== null),
    ).toBe(true);
    // The tabs come from the content of the structure (DR-05), in a fixed order.
    expect(
      within(sheet)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual([
      'Description',
      'Isolate',
      'Parts',
      'Surfaces',
      'Landmarks',
      'Slices',
      'Models',
      'Conditions',
      'Exercises',
      'Stretches',
    ]);
    // While the sheet is small no section is open.
    expect(within(sheet).queryByRole('tabpanel')).toBeNull();

    // A level of the path selects that group.
    await user.click(within(path).getByRole('button', { name: 'Thigh & Leg' }));
    expect(useSelectionStore.getState().selectedIds).toEqual(['group.bones-of-thigh-and-leg.left']);
    expect(screen.getByRole('region', { name: 'Bones of Thigh & Leg (Left)' })).toBeInTheDocument();
    // ...and takes the view to it (INT-020).
    expect(shown.at(-1)).toEqual([['group.bones-of-thigh-and-leg.left'], 'structure']);
    // The path still runs down to the femur; the selected level is the marked
    // one (research screenshot 12_35).
    const crumbs = within(path).getAllByRole('button');
    expect(crumbs).toHaveLength(7);
    expect(crumbs.map((crumb) => crumb.getAttribute('aria-current'))).toEqual([
      null,
      null,
      null,
      null,
      'location',
      null,
      null,
    ]);
    // A structure that is not on the path starts a new one.
    act(() => {
      actions.select('bone.sternum', 'Sternum');
    });
    expect(
      within(screen.getByRole('navigation', { name: 'Location of the selection' }))
        .getAllByRole('button')
        .map((crumb) => crumb.textContent),
    ).toEqual(['Skeletal System', 'Axial', 'Thorax', 'Sternum']);
  });

  it('shows the other names of a structure from the button beside its name', async () => {
    const said = giveVoice();
    const user = await renderApp();
    selectFemur();
    const sheet = screen.getByRole('region', { name: 'Femur (Left)' });
    await user.click(within(sheet).getByRole('button', { name: 'Alternative names' }));
    // As in the reference: the name, a speaker, a heading and the list (INT-120).
    const names = await screen.findByRole('dialog', { name: 'Names of Femur (Left)' });
    expect(within(names).getByRole('heading', { name: 'Alternative names' })).toBeInTheDocument();
    expect(
      within(names)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Thigh Bone']);
    await user.click(within(names).getByRole('button', { name: 'Hear the name Femur (Left)' }));
    // The side is no part of the word.
    expect(said).toEqual(['Femur']);

    // A structure with one name only has the speaker in that place (INT-053).
    act(() => {
      actions.select('bone.frontal-bone', 'Frontal Bone');
    });
    const frontal = screen.getByRole('region', { name: 'Frontal Bone' });
    expect(within(frontal).queryByRole('button', { name: 'Alternative names' })).toBeNull();
    expect(
      within(frontal).getByRole('button', { name: 'Hear the name Frontal Bone' }),
    ).toBeInTheDocument();
  });

  it('has no speaker where the device has no voice of its own', async () => {
    await renderApp();
    act(() => {
      actions.select('bone.frontal-bone', 'Frontal Bone');
    });
    const frontal = screen.getByRole('region', { name: 'Frontal Bone' });
    expect(within(frontal).queryByRole('button', { name: /^Hear the name/ })).toBeNull();
  });

  it('lets a whole system be faded but not hidden', async () => {
    const user = await renderApp();
    act(() => {
      actions.select('system.skeletal', 'Skeletal System');
    });
    const group = screen.getByRole('group', { name: 'Visibility of the selection' });
    // INT-123: HIDE is not available for the Skeletal System.
    expect(within(group).getByRole('button', { name: 'Hide' })).toBeDisabled();
    await user.click(within(group).getByRole('button', { name: 'Fade' }));
    expect(useVisibilityStore.getState().overrides['bone.sternum']).toBe('faded');
  });

  it('closes the menu, the tree and the selection with one Escape', async () => {
    const user = await renderApp();
    act(() => {
      useUiStore.getState().expandTreeRows(FEMUR_PATH);
    });
    const treeButton = screen.getByRole('button', { name: 'Anatomy Tree' });
    await user.click(treeButton);
    const tree = screen.getByRole('tree', { name: 'Structures' });
    const row = within(tree).getAllByRole('treeitem', { name: 'Femur (Left)' })[1]!;
    await user.click(row);
    await user.click(within(row).getByRole('button', { name: 'More options for Femur (Left)' }));
    expect(
      await screen.findByRole('menu', { name: 'Options for Femur (Left)' }),
    ).toBeInTheDocument();

    // INT-124: one press closes all three. The view is not asked to move.
    const pose = useCameraStore.getState().pose;
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    expect(screen.queryByRole('region', { name: 'Anatomy Tree' })).toBeNull();
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Femur (Left)' })).toBeNull();
    expect(useCameraStore.getState().pose).toBe(pose);
    await waitFor(() => {
      expect(treeButton).toHaveFocus();
    });
    // Clearing the selection is a step that can be undone; closing the panel is not one.
    await user.keyboard('{Control>}z{/Control}');
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    expect(screen.queryByRole('region', { name: 'Anatomy Tree' })).toBeNull();
  });

  it('clears the search text with the first Escape and closes with the second', async () => {
    const user = await renderApp();
    selectFemur();
    await user.click(screen.getByRole('button', { name: 'Anatomy Tree' }));
    const field = screen.getByRole('searchbox', { name: 'Search this model' });
    expect(field).toHaveFocus();
    await user.keyboard('hyoid');
    expect(await screen.findByRole('treeitem', { name: 'Hyoid Bone' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(field).toHaveValue('');
    expect(screen.getByRole('region', { name: 'Anatomy Tree' })).toBeInTheDocument();
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Anatomy Tree' })).toBeNull();
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
  });

  it('opens a section, which makes the sheet larger, and reads the description', async () => {
    const user = await renderApp();
    selectFemur();
    const sheet = screen.getByRole('region', { name: 'Femur (Left)' });
    await user.click(within(sheet).getByRole('tab', { name: 'Description' }));
    expect(useUiStore.getState().sheetSize).toBe('expanded');
    const panel = await within(sheet).findByRole('tabpanel');
    expect(await within(panel).findByText(/longest and strongest bone/)).toBeInTheDocument();
    expect(within(panel).getByText('Quick facts')).toBeInTheDocument();
    expect(within(panel).getByText('Long bone')).toBeInTheDocument();
    expect(within(panel).getByText(/Sample text written for development/)).toBeInTheDocument();

    // Another section takes its place.
    await user.click(within(sheet).getByRole('tab', { name: 'Models' }));
    expect(
      within(sheet).getByRole('button', { name: 'Full Body', current: true }),
    ).toBeInTheDocument();

    await user.click(within(sheet).getByRole('button', { name: 'Make panel smaller' }));
    expect(within(sheet).queryByRole('tabpanel')).toBeNull();
  });

  it('describes a structure that has no content yet without failing', async () => {
    const user = await renderApp();
    act(() => {
      actions.select('bone.tibia.left', 'Tibia (Left)');
    });
    const sheet = screen.getByRole('region', { name: 'Tibia (Left)' });
    expect(
      within(sheet)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
      // Nothing is written about the tibia, but the model has its joint
      // surfaces and can be cut for its slices (D-70, D-71).
    ).toEqual(['Description', 'Isolate', 'Surfaces', 'Slices', 'Models']);
    await user.click(within(sheet).getByRole('tab', { name: 'Description' }));
    expect(await within(sheet).findByText(/No description has been written/)).toBeInTheDocument();
  });

  it('hides and fades the selection, marks the system and brings everything back', async () => {
    const user = await renderApp();
    selectFemur();
    const toolbar = screen.getByRole('group', { name: 'Visibility of the selection' });
    const hide = within(toolbar).getByRole('button', { name: 'Hide' });
    const fade = within(toolbar).getByRole('button', { name: 'Fade' });
    const overrides = () => useVisibilityStore.getState().overrides;
    // The joint surfaces of the bone go with it (ADD-64).
    const all = (state: 'faded' | 'hidden') =>
      Object.fromEntries(visibilityIdsOf('bone.femur.left').map((id) => [id, state]));

    await user.click(fade);
    expect(fade).toHaveAttribute('aria-pressed', 'true');
    expect(overrides()).toEqual(all('faded'));
    await user.click(fade);
    expect(overrides()).toEqual({});

    // Shown, faded or hidden, one of the three: HIDE on a faded bone hides
    // it, and HIDE once more shows it plain (ADD-63).
    await user.click(fade);
    await user.click(hide);
    expect(hide).toHaveAttribute('aria-pressed', 'true');
    expect(fade).toHaveAttribute('aria-pressed', 'false');
    expect(overrides()).toEqual(all('hidden'));
    await user.click(hide);
    expect(overrides()).toEqual({});

    await user.click(hide);
    expect(hide).toHaveAttribute('aria-pressed', 'true');
    // The sheet stays open on a hidden structure, as in the reference.
    expect(screen.getByRole('region', { name: 'Femur (Left)' })).toBeInTheDocument();

    await user.click(
      within(screen.getByRole('region', { name: 'Femur (Left)' })).getByRole('button', {
        name: 'Close',
      }),
    );
    expect(screen.queryByRole('region', { name: 'Femur (Left)' })).toBeNull();
    // Closing the sheet leaves the structure hidden; the system button says so.
    const skeletal = screen.getByRole('button', {
      name: 'Skeletal, Bone, some structures are hidden or faded',
    });
    await user.click(skeletal);
    await user.click(await screen.findByRole('button', { name: 'Show hidden' }));
    expect(overrides()).toEqual({});
    expect(screen.getByRole('button', { name: 'Skeletal, Bone' })).toBeInTheDocument();
    // The layer control stays open, now with plus and minus only (ADD-61),
    // and the keyboard goes on from there.
    expect(screen.queryByRole('button', { name: 'Show hidden' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Show fewer layers' })).toHaveFocus();
  });

  it('switches the skeletal system off and on from its layer control', async () => {
    const user = await renderApp();
    const enabled = () => useVisibilityStore.getState().systems['system.skeletal']?.enabled;
    await user.click(screen.getByRole('button', { name: 'Skeletal, Bone' }));
    const fewer = await screen.findByRole('button', { name: 'Show fewer layers' });
    const more = screen.getByRole('button', { name: 'Show more layers' });
    // At its top step the system cannot show more: the button is dimmed (ADD-58).
    expect(more).toHaveAttribute('aria-disabled', 'true');
    expect(fewer).not.toHaveAttribute('aria-disabled');
    await user.click(more);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();

    await user.click(fewer);
    expect(enabled()).toBe(false);
    expect(screen.getByRole('button', { name: 'Skeletal, Off' })).toBeInTheDocument();
    // The control stays open while its buttons are pressed (ADD-57), and the
    // button that was pressed keeps the keyboard focus although it is dimmed now.
    expect(fewer).toHaveAttribute('aria-disabled', 'true');
    expect(fewer).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Hide Skeletal (Ctrl+Z)',
    );
    await user.click(more);
    expect(enabled()).toBe(true);
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Show Skeletal (Ctrl+Z)',
    );
    // A second click on the system button closes the control.
    await user.click(screen.getByRole('button', { name: 'Skeletal, Bone' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Show fewer layers' })).toBeNull();
    });
  });

  it('shows a system whole after it was off, and no badge (ADD-60)', async () => {
    const user = await renderApp();
    act(() => {
      actions.setVisibility(['bone.tibia.left'], 'hidden', 'Tibia (Left)');
    });
    await user.click(
      screen.getByRole('button', { name: 'Skeletal, Bone, some structures are hidden or faded' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Show fewer layers' }));
    // At "Off" the badge and Show hidden are gone (INT-108).
    expect(screen.getByRole('button', { name: 'Skeletal, Off' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show hidden' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show more layers' }));
    expect(screen.getByRole('button', { name: 'Skeletal, Bone' })).toBeInTheDocument();
    expect(useVisibilityStore.getState().overrides).toEqual({});
    // Undo goes back one step at a time: to "Off", then to the bone hidden as before.
    await user.keyboard('{Control>}z{/Control}');
    expect(screen.getByRole('button', { name: 'Skeletal, Off' })).toBeInTheDocument();
    await user.keyboard('{Control>}z{/Control}');
    expect(useVisibilityStore.getState().overrides).toEqual({ 'bone.tibia.left': 'hidden' });
  });

  it('offers Hide others and Fade others beside HIDE and FADE (ADD-68)', async () => {
    const user = await renderApp();
    selectFemur();
    const toolbar = screen.getByRole('group', { name: 'Visibility of the selection' });
    const visibility = () => useVisibilityStore.getState();
    const more = within(toolbar).getByRole('button', { name: 'More visibility options' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    const menu = await screen.findByRole('menu', { name: 'The other structures' });
    expect(
      [...menu.querySelectorAll('[role^="menuitem"]')].map((entry) => entry.textContent),
    ).toEqual(['Hide others', 'Fade others']);
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Fade others' }));
    expect(visibility().others?.kind).toBe('fade');
    expect(visibility().overrides).toEqual({});
    // The button says that one of the two is in force.
    const lit = within(toolbar).getByRole('button', {
      name: 'More visibility options, the others are faded',
    });

    // The one in force is marked; choosing the other one replaces it.
    await user.click(lit);
    const again = await screen.findByRole('menu', { name: 'The other structures' });
    expect(within(again).getByRole('menuitemcheckbox', { name: 'Fade others' })).toBeChecked();
    expect(within(again).getByRole('menuitemcheckbox', { name: 'Hide others' })).not.toBeChecked();
    await user.click(within(again).getByRole('menuitemcheckbox', { name: 'Hide others' }));
    expect(visibility().others?.kind).toBe('hide');
    const kept = visibilityIdsOf('bone.femur.left').length;
    expect(Object.keys(visibility().overrides)).toHaveLength(
      structuresOf('system.skeletal').length - kept,
    );
    expect(
      within(toolbar).getByRole('button', {
        name: 'More visibility options, the others are hidden',
      }),
    ).toBeInTheDocument();

    // Hide others stays when the selection is closed (ADD-70); the badge says so.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Femur (Left)' })).toBeNull();
    expect(visibility().others).toBeNull();
    expect(Object.keys(visibility().overrides)).toHaveLength(
      structuresOf('system.skeletal').length - kept,
    );
    expect(
      screen.getByRole('button', { name: 'Skeletal, Bone, some structures are hidden or faded' }),
    ).toBeInTheDocument();
    // Undo brings the selection back, with Hide others in force again (ADD-73).
    await user.keyboard('{Control>}z{/Control}');
    expect(visibility().others?.kind).toBe('hide');
    expect(screen.getByRole('region', { name: 'Femur (Left)' })).toBeInTheDocument();
  });

  it('brings a hidden selection into view for "Hide others"', async () => {
    // Our design (not observed): as a hidden row does for the same entry of its menu.
    const user = await renderApp();
    selectFemur();
    const toolbar = screen.getByRole('group', { name: 'Visibility of the selection' });
    await user.click(within(toolbar).getByRole('button', { name: 'Hide' }));
    await user.click(within(toolbar).getByRole('button', { name: 'More visibility options' }));
    const menu = await screen.findByRole('menu', { name: 'The other structures' });
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Hide others' }));
    const { overrides } = useVisibilityStore.getState();
    const kept = visibilityIdsOf('bone.femur.left');
    for (const id of kept) expect(overrides[id]).toBeUndefined();
    expect(Object.keys(overrides)).toHaveLength(
      structuresOf('system.skeletal').length - kept.length,
    );
    expect(within(toolbar).getByRole('button', { name: 'Hide' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('ends Fade others when the selection is closed, and leaves no badge (ADD-69)', async () => {
    const user = await renderApp();
    selectFemur();
    const toolbar = screen.getByRole('group', { name: 'Visibility of the selection' });
    await user.click(within(toolbar).getByRole('button', { name: 'More visibility options' }));
    const menu = await screen.findByRole('menu', { name: 'The other structures' });
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Fade others' }));
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    await user.click(
      within(screen.getByRole('region', { name: 'Femur (Left)' })).getByRole('button', {
        name: 'Close',
      }),
    );
    expect(useVisibilityStore.getState().others).toBeNull();
    expect(screen.getByRole('button', { name: 'Skeletal, Bone' })).toBeInTheDocument();
  });

  it('offers no hiding or fading while the system of the selection is switched off', async () => {
    // Our design (not observed): nothing of the selection is in view then, and
    // a system that is off keeps no hidden or faded structures (ADD-60).
    const user = await renderApp();
    selectFemur();
    act(() => {
      actions.setSystemStep(
        'system.skeletal',
        0,
        'Hide Skeletal',
        structureIdsOf('system.skeletal'),
      );
    });
    const toolbar = screen.getByRole('group', { name: 'Visibility of the selection' });
    expect(within(toolbar).getByRole('button', { name: 'Hide' })).toBeDisabled();
    expect(within(toolbar).getByRole('button', { name: 'Fade' })).toBeDisabled();
    await user.click(within(toolbar).getByRole('button', { name: 'More visibility options' }));
    const menu = await screen.findByRole('menu', { name: 'The other structures' });
    for (const name of ['Hide others', 'Fade others']) {
      expect(within(menu).getByRole('menuitemcheckbox', { name })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
    // Nothing was written down: the system will come back whole, without a badge.
    expect(useVisibilityStore.getState().overrides).toEqual({});
    expect(useVisibilityStore.getState().others).toBeNull();
  });

  it('lets "Fade others" be ended while the system of the selection is off', async () => {
    const user = await renderApp();
    selectFemur();
    act(() => {
      actions.others(
        'fade',
        'bone.femur.left',
        'Femur (Left)',
        othersPlanOf('bone.femur.left', useVisibilityStore.getState().systems),
      );
      actions.setSystemStep(
        'system.skeletal',
        0,
        'Hide Skeletal',
        structureIdsOf('system.skeletal'),
      );
    });
    const toolbar = screen.getByRole('group', { name: 'Visibility of the selection' });
    await user.click(
      within(toolbar).getByRole('button', {
        name: 'More visibility options, the others are faded',
      }),
    );
    const menu = await screen.findByRole('menu', { name: 'The other structures' });
    const fade = within(menu).getByRole('menuitemcheckbox', { name: 'Fade others' });
    expect(fade).toBeChecked();
    expect(fade).not.toHaveAttribute('aria-disabled');
    await user.click(fade);
    expect(useVisibilityStore.getState().others).toBeNull();
  });

  it('hands the keyboard to the 3D view when Escape closes what it was in', async () => {
    // Our design: the focus is not left on nothing.
    const user = await renderApp();
    const view = screen.getByRole('application');
    selectFemur();
    const toolbar = screen.getByRole('group', { name: 'Visibility of the selection' });
    within(toolbar).getByRole('button', { name: 'Hide' }).focus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Femur (Left)' })).toBeNull();
    await waitFor(() => {
      expect(view).toHaveFocus();
    });

    // The same from the menu beside HIDE and FADE: Escape closes the menu and
    // the selection (INT-124), and the button the menu hung from is gone.
    selectFemur();
    await user.click(
      within(screen.getByRole('group', { name: 'Visibility of the selection' })).getByRole(
        'button',
        { name: 'More visibility options' },
      ),
    );
    const menu = await screen.findByRole('menu', { name: 'The other structures' });
    await waitFor(() => {
      expect(menu.contains(document.activeElement)).toBe(true);
    });
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    expect(screen.queryByRole('region', { name: 'Femur (Left)' })).toBeNull();
    await waitFor(() => {
      expect(view).toHaveFocus();
    });
  });

  it('hands the keyboard to the 3D view also when what had it is gone before the key arrives', async () => {
    // A menu closes itself on Escape before the rule of the model hears of
    // the key, and its entries may be gone by then. A stand-in for that.
    const user = await renderApp();
    const view = screen.getByRole('application');
    const entry = document.createElement('button');
    document.body.append(entry);
    const closeFirst = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') entry.remove();
    };
    document.addEventListener('keydown', closeFirst, true);
    try {
      entry.focus();
      await user.keyboard('{Escape}');
      expect(entry.isConnected).toBe(false);
      await waitFor(() => {
        expect(view).toHaveFocus();
      });
    } finally {
      document.removeEventListener('keydown', closeFirst, true);
      entry.remove();
    }
  });

  it('keeps the keyboard in the layer control when Undo takes "Show hidden" away', async () => {
    const user = await renderApp();
    act(() => {
      actions.setVisibility(['bone.tibia.left'], 'hidden', 'Tibia (Left)');
    });
    await user.click(
      screen.getByRole('button', { name: 'Skeletal, Bone, some structures are hidden or faded' }),
    );
    const showHidden = await screen.findByRole('button', { name: 'Show hidden' });
    showHidden.focus();
    await user.keyboard('{Control>}z{/Control}');
    expect(screen.queryByRole('button', { name: 'Show hidden' })).toBeNull();
    // On the button under it, as after a press on "Show hidden" itself.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Show fewer layers' })).toHaveFocus();
    });
  });

  it('shows Home, Undo and Redo only while they can act, and undoes from the keyboard', async () => {
    const user = await renderApp();
    selectFemur();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Select Femur (Left) (Ctrl+Z)',
    );
    expect(screen.queryByRole('button', { name: 'Redo' })).toBeNull();
    // The view has not moved, so there is nothing for Home to do.
    expect(screen.queryByRole('button', { name: 'Home' })).toBeNull();

    act(() => {
      actions.commitCameraGesture({ position: [1, 1, 3], target: [0, 1, 0] });
    });
    await user.click(screen.getByRole('button', { name: 'Home' }));
    // Home returns the view and clears the selection in one step.
    expect(atDefault()).toBe(true);
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Home' })).toBeNull();

    await user.keyboard('{Control>}z{/Control}');
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    expect(atDefault()).toBe(false);
    expect(screen.getByRole('button', { name: 'Redo' })).toHaveAttribute(
      'title',
      'Redo: Home (Ctrl+Y)',
    );
    await user.keyboard('{Control>}y{/Control}');
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    await user.keyboard('{Control>}z{/Control}');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
  });

  it('moves the focus into a side panel and back to its button', async () => {
    const user = await renderApp();
    const button = screen.getByRole('button', { name: 'Settings' });
    await user.click(button);
    const panel = screen.getByRole('region', { name: 'Settings' });
    expect(panel).toHaveFocus();
    await user.tab();
    expect(within(panel).getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('region', { name: 'Settings' })).toBeNull();
    expect(button).toHaveFocus();

    // Closing with the button itself leaves the focus on the button.
    await user.click(button);
    await user.click(button);
    expect(screen.queryByRole('region', { name: 'Settings' })).toBeNull();
    expect(button).toHaveFocus();
  });

  it('opens one side panel at a time and closes it with Escape', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Tools' }));
    const tools = screen.getByRole('region', { name: 'Tools' });
    expect(within(tools).getByRole('button', { name: 'Labels' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.queryByRole('region', { name: 'Tools' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Search' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Anatomy Tree' }));
    const tree = screen.getByRole('region', { name: 'Anatomy Tree' });
    within(tree).getAllByRole('treeitem')[0]!.focus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Anatomy Tree' })).toBeNull();
  });

  it('keeps the model state while another page is open', async () => {
    const user = await renderApp();
    selectFemur();
    const hub = screen.getByRole('link', { name: 'Hub' });
    await user.click(hub);
    expect(await screen.findByRole('heading', { level: 1, name: 'Hub' })).toHaveFocus();
    expect(document.title).toBe('Hub · AnatomyLab');
    // The model view is still there, but out of reach while the page covers it.
    expect(screen.getByTestId('viewport-stub').closest('[inert]')).not.toBeNull();

    await user.click(screen.getByRole('link', { name: 'Back to the model' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 1, name: 'Hub' })).toBeNull();
    });
    expect(screen.getByTestId('viewport-stub').closest('[inert]')).toBeNull();
    expect(screen.getByRole('region', { name: 'Femur (Left)' })).toBeInTheDocument();
    expect(document.title).toBe('AnatomyLab');
    expect(hub).toHaveFocus();
  });

  it('leaves the model alone when Escape is pressed on another page', async () => {
    const user = await renderApp();
    selectFemur();
    await user.click(screen.getByRole('button', { name: 'Anatomy Tree' }));
    await user.click(screen.getByRole('link', { name: 'Hub' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Hub' })).toHaveFocus();
    // The model view lies under the page: its rule for Escape must not act from there.
    await user.keyboard('{Escape}');
    expect(useUiStore.getState().openPanel).toBe('tree');
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
  });

  it('leaves Escape to the input method while a text is being composed', async () => {
    await renderApp();
    selectFemur();
    fireEvent.keyDown(document.body, { key: 'Escape', isComposing: true });
    // Some browsers end the composition before they report the key; it then has the code 229.
    fireEvent.keyDown(document.body, { key: 'Escape', keyCode: 229 });
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    fireEvent.keyDown(document.body, { key: 'Escape', keyCode: 27 });
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
  });

  it('leaves Escape to a list of choices that is open', async () => {
    await renderApp();
    await userEvent.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
        name: 'Settings',
      }),
    );
    const motion = screen.getByRole('combobox', { name: 'Motion' });
    // jsdom has no lists that open; the field is made to say that its list is open.
    const matches = vi.spyOn(motion, 'matches').mockImplementation((query) => query === ':open');
    fireEvent.keyDown(motion, { key: 'Escape' });
    expect(useUiStore.getState().openPanel).toBe('settings');
    // With the list closed, the key closes the panel as anywhere else.
    matches.mockImplementation(() => false);
    fireEvent.keyDown(motion, { key: 'Escape' });
    expect(useUiStore.getState().openPanel).toBeNull();
  });

  it('has an About page with the attribution list, and a page for unknown addresses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              schemaVersion: 1,
              units: 'metres',
              upAxis: 'Y',
              forwardAxis: '+Z',
              files: [],
            }),
          ),
        ),
      ),
    );
    window.history.pushState({}, '', '/about');
    render(<App />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Help & About' }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/No model files are installed yet/)).toBeInTheDocument();
    expect(screen.getAllByText(/Sample content - replace before release/).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByRole('link', { name: 'Open-source licences and notices' })).toHaveAttribute(
      'href',
      '/third-party-notices.txt',
    );
    vi.unstubAllGlobals();
  });

  it('shows a not-found page for an unknown address', async () => {
    window.history.pushState({}, '', '/nowhere');
    render(<App />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the model' })).toHaveAttribute('href', '/');
  });

  it('applies and remembers the motion setting', async () => {
    const user = await renderApp();
    await waitFor(() => {
      expect(usePreferencesStore.getState().loaded).toBe(true);
    });
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Motion' }), 'Reduce motion');
    expect(document.documentElement.dataset.reducedMotion).toBe('on');
    await waitFor(() => {
      expect(window.localStorage.getItem('alab:preferences:ui')).toContain('"reducedMotion":"on"');
    });
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Motion' }),
      'Follow the system setting',
    );
    expect(document.documentElement.dataset.reducedMotion).toBeUndefined();
  });
});
