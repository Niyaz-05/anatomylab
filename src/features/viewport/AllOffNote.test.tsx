import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { structureIdsOf } from '@/features/anatomy/visibility';
import { actions, resetModelState } from '@/stores/actions';
import { AllOffNote } from './AllOffNote';

beforeEach(resetModelState);
afterEach(resetModelState);

describe('the note of the empty 3D view (ADD-59)', () => {
  it('is said in a line that is there before it has anything to say', () => {
    // A screen reader announces what changes in a line it already knows, not a
    // line that appears together with its first text.
    render(<AllOffNote />);
    const line = screen.getByRole('status');
    expect(line).toBeEmptyDOMElement();

    act(() => {
      actions.setSystemStep(
        'system.skeletal',
        0,
        'Hide Skeletal',
        structureIdsOf('system.skeletal'),
      );
    });
    // The same line, now with its words.
    expect(screen.getByRole('status')).toBe(line);
    expect(line).toHaveTextContent('Nothing is switched on');
    expect(line).toHaveTextContent('Choose a body system in the bar below to show it.');

    act(() => {
      actions.undo();
    });
    expect(screen.getByRole('status')).toBe(line);
    expect(line).toBeEmptyDOMElement();
  });
});
