import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { table } from '@/features/anatomy/anatomy';
import { clickInQuiz, openQuestion } from '@/features/quiz/open';
import { useLibraryStore } from '@/stores/library';
import { useQuizStore } from '@/stores/quiz';
import { useQuizShelf } from '@/stores/quizShelf';
import { useSelectionStore } from '@/stores/selection';
import { renderApp, resetApp, selectFemur } from '@/test/renderApp';

/**
 * A quiz as a user meets it. What the 3D view makes of it is tested in
 * e2e/quiz.spec.ts, and what can be seen in its views in scripts/quizzes.test.ts.
 */
vi.mock('@/features/viewport/ModelViewport', () => ({
  default: () => (
    <div data-testid="viewport-stub" role="application" aria-label="3D view" tabIndex={-1} />
  ),
}));

type User = Awaited<ReturnType<typeof renderApp>>;

beforeEach(resetApp);
afterEach(resetApp);

const click = (user: User, name: string | RegExp) =>
  user.click(screen.getByRole('button', { name }));
/** Opens a quiz from the library, up to its start panel. */
async function openFromLibrary(user: User, title: string): Promise<void> {
  await user.click(screen.getByRole('link', { name: 'Library' }));
  await user.click(await screen.findByRole('tab', { name: 'Content' }));
  await click(user, title);
  await screen.findByRole('region', { name: 'Start Quiz' });
}
/** A click on a structure of the 3D view, which is not there. */
const clickOnModel = (nodeId: string): void => {
  act(() => {
    clickInQuiz(table.get(nodeId));
  });
};

describe('a quiz (F-40, DR-39)', () => {
  it('is found again on its shelf with Back in the browser', async () => {
    const user = await renderApp();
    await openFromLibrary(user, 'The Skull');
    act(() => {
      window.history.back();
    });
    // The library opens on the shelf the quiz was on, and not on its first one.
    expect(await screen.findByRole('tab', { name: 'Content', selected: true })).toBeVisible();
    expect(screen.getByRole('button', { name: 'The Skull' })).toBeInTheDocument();
    expect(useQuizStore.getState().run).toBeNull();
  });

  it('starts from the library as the reference does (INT-132, INT-133)', async () => {
    const user = await renderApp();
    await openFromLibrary(user, 'The Skull');
    const panel = screen.getByRole('region', { name: 'Start Quiz' });
    expect(panel).toHaveTextContent('0/8');
    expect(panel).toHaveTextContent('Beginner Quiz');
    for (const part of ['The Skull', 'Description', 'Objectives', 'Your best result', 'Author']) {
      expect(within(panel).getByRole('heading', { name: part })).toBeInTheDocument();
    }
    expect(panel).toHaveTextContent('No anatomist has checked them yet.');
    expect(screen.getByRole('button', { name: 'Start the quiz' })).toHaveFocus();
    // Nothing was answered, so nothing is asked, and it goes back to its shelf.
    await click(user, 'Leave the quiz');
    expect(await screen.findByRole('tab', { name: 'Content', selected: true })).toBeInTheDocument();
    expect(useLibraryStore.getState().recents[0]).toMatchObject({
      kind: 'quiz',
      id: 'quiz.the-skull',
    });
  });

  it('asks for a bone, lets the answer change until "Check", and explains', async () => {
    const user = await renderApp();
    await openFromLibrary(user, 'The Skull');
    await click(user, 'Start the quiz');
    const prompt = screen.getByRole('heading', { name: 'Find the lower jaw (mandible).' });
    expect(prompt).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    expect(screen.getByText('Nothing chosen yet.')).toBeInTheDocument();

    clickOnModel('bone.frontal-bone');
    const panel = screen.getByRole('region', { name: 'The Skull' });
    expect(panel).toHaveTextContent('A bone is chosen');
    // It does not say which one.
    expect(panel).not.toHaveTextContent('Frontal');
    clickOnModel('bone.maxilla.left');
    clickOnModel('bone.frontal-bone');
    await click(user, 'Check');
    expect(panel).toHaveTextContent('Not quite');
    expect(panel).toHaveTextContent('You chose: Frontal Bone');
    expect(panel).toHaveTextContent('This is it: Mandible');
    expect(panel).toHaveTextContent('It is the only large bone of the skull that moves.');
    // Now it stands.
    clickOnModel('bone.mandible');
    expect(panel).toHaveTextContent('Not quite');
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(
      screen.getByRole('heading', { name: 'Which bone of the skull is marked?' }),
    ).toHaveFocus();
    // A click on the model answers nothing here.
    clickOnModel('bone.frontal-bone');
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    const answers = screen.getByRole('radiogroup', { name: 'Which bone of the skull is marked?' });
    expect(within(answers).getAllByRole('radio')).toHaveLength(4);
    await user.click(within(answers).getByRole('radio', { name: 'Frontal Bone' }));
    await user.keyboard('{Enter}');
    expect(panel).toHaveTextContent('Right');
    expect(panel).not.toHaveTextContent('Not quite');
    expect(
      within(answers).getByRole('radio', { name: /^Frontal Bone ?\(the right answer\)/ }),
    ).toBeDisabled();
  });

  it('can be answered without a mouse: the bones one after another', async () => {
    const user = await renderApp();
    await openFromLibrary(user, 'The Skull');
    await click(user, 'Start the quiz');
    await click(user, 'Choose the next bone');
    const first = useQuizStore.getState().run?.choice;
    expect(first).toBeTruthy();
    await click(user, 'Choose the next bone');
    expect(useQuizStore.getState().run?.choice).not.toBe(first);
    await click(user, 'Choose the bone before');
    expect(useQuizStore.getState().run?.choice).toBe(first);
    expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
  });

  it('counts, shows every question again, asks the wrong ones and keeps the result', async () => {
    const user = await renderApp();
    await openFromLibrary(user, 'The Skull');
    await click(user, 'Start the quiz');
    clickOnModel('bone.mandible');
    await click(user, 'Check');
    await click(user, 'Next question');
    for (let at = 2; at <= 8; at += 1) {
      await click(user, 'Skip');
      expect(screen.getByRole('region', { name: 'The Skull' })).toHaveTextContent('Skipped');
      await click(user, at < 8 ? 'Next question' : 'See your result');
    }
    const result = screen.getByRole('region', { name: 'Your result' });
    expect(within(result).getByRole('heading', { name: '1 of 8 right' })).toHaveFocus();
    const rows = within(result).getAllByRole('listitem');
    expect(rows).toHaveLength(8);
    expect(rows[0]).toHaveTextContent('Right: Find the lower jaw (mandible). Mandible');
    expect(rows[1]).toHaveTextContent('Not right: Which bone of the skull is marked? Frontal Bone');
    expect(useQuizShelf.getState().results['quiz.the-skull']?.best).toMatchObject({
      right: 1,
      total: 8,
    });

    // One of them again, and back by the cross.
    await user.click(within(rows[4]!).getByRole('button'));
    expect(screen.getByRole('region', { name: 'The Skull' })).toHaveTextContent('sagittal suture');
    await click(user, 'Close this question');
    expect(screen.getByRole('region', { name: 'Your result' })).toBeInTheDocument();

    // A round of the wrong ones is shorter, and is no result of the quiz.
    await click(user, 'Only the wrong ones');
    expect(screen.getByRole('region', { name: 'The Skull' })).toHaveTextContent('1/7');
    expect(screen.getByRole('heading', { name: /Which bone/ })).toBeInTheDocument();
    await click(user, 'Leave the quiz');
    expect(await screen.findByText('Your best result:')).toHaveTextContent('Your best result:');
    expect(screen.getByText('1/8', { exact: false })).toBeInTheDocument();
  });

  it('asks before answers are lost, and Escape is the cross', async () => {
    const user = await renderApp();
    await openFromLibrary(user, 'The Hand');
    await click(user, 'Start the quiz');
    await click(user, 'Skip');
    await user.keyboard('{Escape}');
    const dialog = await screen.findByRole('dialog', { name: 'Leave the quiz?' });
    await user.click(within(dialog).getByRole('button', { name: 'Keep going' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByRole('region', { name: 'The Hand' })).toBeInTheDocument();
    await click(user, 'Leave the quiz');
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Leave' }),
    );
    expect(await screen.findByRole('tab', { name: 'Content', selected: true })).toBeInTheDocument();
    expect(useQuizStore.getState().run).toBeNull();
  });

  it('gives no name away and leaves the view behind it alone', async () => {
    const user = await renderApp();
    selectFemur();
    act(() => {
      openQuestion('quiz.the-carpal-bones', 'scaphoid', '/');
    });
    expect(screen.queryByRole('region', { name: 'Femur (Left)' })).toBeNull();
    for (const name of ['Search', 'Models', 'Tools', 'Undo', 'Anatomy Tree']) {
      expect(screen.queryByRole('button', { name }), name).toBeNull();
    }
    await user.keyboard('{Control>}z{/Control}');
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    await click(user, 'Leave the quiz');
    expect(screen.getByRole('region', { name: 'Femur (Left)' })).toBeInTheDocument();
  });

  it('names the places of a bone from its content', async () => {
    const user = await renderApp();
    act(() => {
      openQuestion('quiz.landmarks-of-the-long-bones', 'olecranon-fossa', '/');
    });
    await user.click(await screen.findByRole('radio', { name: 'Olecranon Fossa' }));
    await click(user, 'Check');
    expect(screen.getByRole('region', { name: 'Landmarks of the Long Bones' })).toHaveTextContent(
      'fits into this hollow',
    );
    // The one question that was asked is the end of it.
    await click(user, 'See your result');
    expect(screen.getByRole('heading', { name: '1 of 1 right' })).toBeInTheDocument();
    expect(useQuizShelf.getState().results).toEqual({});
  });
});

describe('quizzes in the search and New Quiz', () => {
  it('finds questions and quizzes beside the structures (INT-131)', async () => {
    const user = await renderApp();
    await click(user, 'Search');
    await user.keyboard('clavicle{Enter}');
    expect(await screen.findByRole('tab', { name: 'Questions' })).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs.slice(0, 3)).toEqual(['All', 'Structures', 'Questions']);
    await user.click(screen.getByRole('button', { name: 'Find the collarbone (clavicle).' }));
    const panel = await screen.findByRole('region', { name: 'The Shoulder and the Arm' });
    expect(panel).toHaveTextContent('1/1');
    await click(user, 'Leave the quiz');
    // Back beside the model, where the search still is.
    expect(screen.getByRole('region', { name: 'Search' })).toBeInTheDocument();
  });

  it('puts a quiz together, keeps it and deletes it again', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('link', { name: 'Library' }));
    await user.click(await screen.findByRole('tab', { name: 'Content' }));
    await click(user, 'New Quiz');
    const dialog = await screen.findByRole('dialog', { name: 'New Quiz' });
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: 'Create' })).toBeEnabled();
    });
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Part of the body' }),
      'The Foot',
    );
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('The Foot');
    await user.clear(within(dialog).getByRole('textbox', { name: 'Title' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'My foot');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Name the marked bone' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Written questions' }));
    await user.click(within(dialog).getByRole('radio', { name: '4' }));
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: 'Create' })).toBeEnabled();
    });
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    const panel = await screen.findByRole('region', { name: 'Start Quiz' });
    expect(panel).toHaveTextContent('0/4');
    expect(panel).toHaveTextContent('My Quiz');
    expect(useQuizShelf.getState().own[0]?.questions.map(({ type }) => type)).toEqual(
      Array.from({ length: 4 }, () => 'identify-structure'),
    );
    await click(user, 'Leave the quiz');
    const card = (await screen.findByRole('button', { name: 'My foot' })).closest('li')!;
    await user.click(within(card).getByRole('button', { name: 'Options for My foot' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete this quiz' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'My foot' })).toBeNull();
    });
    expect(useQuizShelf.getState().own).toEqual([]);
    expect(useLibraryStore.getState().recents).toEqual([]);
  });
});
