import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { table } from '@/features/anatomy/anatomy';
import { resetModelState } from '@/stores/actions';
import { DEFAULT_TAB, useUiStore } from '@/stores/ui';
import { SelectionSheet } from './SelectionSheet';

function reset(): void {
  resetModelState();
  useUiStore.setState({ sheetSize: 'compact', activeTab: DEFAULT_TAB });
}

function femur(): AnatomyNode {
  const node = table.get('bone.femur.left');
  if (!node) throw new Error('The left femur is missing from the hierarchy.');
  return node;
}

beforeEach(reset);
afterEach(reset);

describe('selection panel of a wide window', () => {
  it('keeps the list of sections and opens the chosen one beside it', async () => {
    const user = userEvent.setup();
    render(<SelectionSheet node={femur()} placement="side" />);
    const panel = screen.getByRole('region', { name: 'Femur (Left)' });
    const list = within(panel).getByRole('tablist', { name: 'Sections of Femur (Left)' });
    expect(list).toHaveAttribute('aria-orientation', 'vertical');
    expect(within(panel).getByRole('button', { name: 'Hide' })).toBeInTheDocument();
    expect(within(panel).queryByRole('tabpanel')).toBeNull();
    // No size button: the column of the section has its own way back.
    expect(within(panel).queryByRole('button', { name: /Make panel/ })).toBeNull();

    await user.click(within(list).getByRole('tab', { name: 'Description' }));
    const section = await within(panel).findByRole('tabpanel');
    expect(section).toHaveAccessibleName('Description');
    expect(await within(section).findByText('Quick facts')).toBeInTheDocument();
    // The list is still there, still a column, and marks the open section.
    expect(list).toBeInTheDocument();
    expect(list).toHaveAttribute('aria-orientation', 'vertical');
    expect(within(list).getByRole('tab', { name: 'Description' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Another section takes the place of the first.
    await user.click(within(list).getByRole('tab', { name: 'Parts' }));
    expect(
      await within(within(panel).getByRole('tabpanel')).findByRole('list', {
        name: 'Parts of Femur (Left)',
      }),
    ).toBeInTheDocument();

    // The arrow closes the column and hands the keyboard focus back to the tab.
    await user.click(within(panel).getByRole('button', { name: 'Back to the list of sections' }));
    expect(within(panel).queryByRole('tabpanel')).toBeNull();
    expect(useUiStore.getState().sheetSize).toBe('compact');
    const parts = within(list).getByRole('tab', { name: 'Parts' });
    expect(parts).toHaveFocus();
    expect(parts).toHaveAttribute('aria-selected', 'false');
  });

  it('shows the same sections as a row of tabs in a bottom sheet', async () => {
    const user = userEvent.setup();
    render(<SelectionSheet node={femur()} placement="bottom" />);
    const sheet = screen.getByRole('region', { name: 'Femur (Left)' });
    expect(within(sheet).getByRole('tablist')).toHaveAttribute('aria-orientation', 'horizontal');
    // HIDE and FADE float above a bottom sheet; they are not part of it.
    expect(within(sheet).queryByRole('button', { name: 'Hide' })).toBeNull();
    await user.click(within(sheet).getByRole('tab', { name: 'Description' }));
    expect(await within(sheet).findByRole('tabpanel')).toHaveAccessibleName('Description');
    expect(
      within(sheet).queryByRole('button', { name: 'Back to the list of sections' }),
    ).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Make panel smaller' }));
    expect(within(sheet).queryByRole('tabpanel')).toBeNull();
  });
});
