import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import {
  clickStructure,
  displayOf,
  expect,
  expectPoseClose,
  openModel,
  settledPose,
  test,
  turnBetween,
  directionOf,
} from './support.ts';

/**
 * Quizzes in the browser (F-40, DR-39): answering on the model, what the view
 * does, and what is kept. The rules and the words of the panel are tested in
 * src/app/quiz.test.tsx, what can be seen in every question in
 * scripts/quizzes.test.ts.
 */
const stageKey = (page: Page): Promise<string | null> =>
  page.evaluate(() => window.__ANATOMY_TEST__?.stage() ?? null);
const verdictOf = (page: Page, meshId: string): Promise<string | null> =>
  page.evaluate((id) => window.__ANATOMY_TEST__?.verdictOf(id) ?? null, meshId);
const marked = (page: Page, meshId: string): Promise<boolean> =>
  page.evaluate((id) => window.__ANATOMY_TEST__?.marked(id) ?? false, meshId);
const button = (page: Page, name: string): Locator =>
  page.getByRole('button', { name, exact: true });

async function openShelf(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByRole('tab', { name: 'Content' }).click();
}
async function openQuiz(page: Page, title: string): Promise<void> {
  await openShelf(page);
  await button(page, title).click();
  await expect(page.getByRole('region', { name: 'Start Quiz' })).toBeVisible();
  await settledPose(page);
}
async function expectNoViolations(page: Page, what: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations.map(({ id, nodes }) => ({
      id,
      where: nodes.map((node) => node.target.join(' ')),
    })),
    `accessibility problems: ${what}`,
  ).toEqual([]);
}

test('a bone is found by clicking it; the right one is green, a wrong one red', async ({
  page,
}) => {
  await openModel(page);
  await openQuiz(page, 'The Skull');
  // Only what the quiz is about, and the keyboard on the button that starts it.
  expect(await displayOf(page, 'bone.femur.left')).toBe('hidden');
  expect(await displayOf(page, 'bone.mandible')).toBe('visible');
  await expect(button(page, 'Start the quiz')).toBeFocused();
  await page.keyboard.press('Enter');
  const begun = await settledPose(page);

  await clickStructure(page, 'bone.frontal-bone');
  await expect.poll(() => marked(page, 'bone.frontal-bone')).toBe(true);
  await expect(page.getByText(/^A bone is chosen/)).toBeVisible();
  await button(page, 'Check').click();
  await expect(page.getByRole('heading', { name: 'Not quite' })).toBeVisible();
  const answer = await settledPose(page);
  expect(await verdictOf(page, 'bone.frontal-bone')).toBe('wrong');
  expect(await verdictOf(page, 'bone.mandible')).toBe('right');
  expect(await verdictOf(page, 'bone.occipital-bone')).toBeNull();
  // The view turned to what was not found; Home brings back how it began.
  expect(Math.abs(turnBetween(directionOf(begun).turn, directionOf(answer).turn))).toBeGreaterThan(
    10,
  );
  await button(page, 'Home').click();
  expectPoseClose(await settledPose(page), begun);
});

test('the marked bone is seen, and nothing in the page says its name', async ({ page }) => {
  await openModel(page);
  await openQuiz(page, 'The Carpal Bones');
  await button(page, 'Start the quiz').click();
  await settledPose(page);
  expect(await marked(page, 'bone.scaphoid-bone.right')).toBe(true);
  // The name stands among the answers and nowhere else, also not in a title or a label.
  const told = await page.evaluate(
    () =>
      [...document.querySelectorAll('*')].filter(
        (one) =>
          !one.closest('[role="radiogroup"]') &&
          !one.contains(document.querySelector('[role="radiogroup"]')) &&
          /scaphoid/i.test(
            `${one.textContent} ${one.getAttribute('aria-label') ?? ''} ${one.getAttribute('title') ?? ''}`,
          ),
      ).length,
  );
  expect(told).toBe(0);
  // Turning the model is not an answer.
  await page.getByRole('application').focus();
  await page.keyboard.press('ArrowLeft');
  await settledPose(page);
  await expect(button(page, 'Check')).toBeDisabled();
  await page.getByRole('radio', { name: 'Scaphoid Bone' }).check({ force: true });
  await button(page, 'Check').click();
  await expect(page.getByRole('heading', { name: 'Right', exact: true })).toBeVisible();
  await expect.poll(() => verdictOf(page, 'bone.scaphoid-bone.right')).toBe('right');
});

test('a quiz leaves the model as it was (D-87)', async ({ page }) => {
  await openModel(page);
  await clickStructure(page, 'bone.sternum');
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('application', { name: /^3D model/ }).focus();
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowLeft');
  const before = await settledPose(page);

  await openQuiz(page, 'Landmarks of the Long Bones');
  await button(page, 'Start the quiz').click();
  await settledPose(page);
  expect(await stageKey(page)).toContain('quiz');
  // A place is painted on its bone, which is there alone.
  expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
  expect(await displayOf(page, 'bone.humerus.left')).toBe('hidden');
  expect(await page.evaluate(() => window.__ANATOMY_TEST__?.paint() ?? null)).not.toBeNull();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Back to the model' }).click();

  expectPoseClose(await settledPose(page), before);
  expect(await stageKey(page)).toBeNull();
  expect(await displayOf(page, 'bone.sternum')).toBe('hidden');
  expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
  // The last step is still the turn, and then the hidden bone.
  for (let i = 0; i < 8; i += 1) {
    if ((await displayOf(page, 'bone.sternum')) === 'visible') break;
    await button(page, 'Undo').click();
    await settledPose(page);
  }
  expect(await displayOf(page, 'bone.sternum')).toBe('visible');
});

test('a result and a quiz of one’s own are there after a reload', async ({ page }) => {
  await openModel(page);
  await openShelf(page);
  await button(page, 'New Quiz').click();
  const dialog = page.getByRole('dialog', { name: 'New Quiz' });
  await dialog.getByRole('combobox', { name: 'Part of the body' }).selectOption('The Rib Cage');
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Ribs for Monday');
  await dialog.getByRole('radio', { name: '4' }).check({ force: true });
  await expect(button(page, 'Create')).toBeEnabled();
  await expectNoViolations(page, 'New Quiz');
  await button(page, 'Create').click();
  await expect(page.getByRole('region', { name: 'Start Quiz' })).toContainText('Ribs for Monday');
  await expect(button(page, 'Start the quiz')).toBeFocused();
  await button(page, 'Start the quiz').click();
  for (let at = 1; at <= 4; at += 1) {
    await button(page, 'Skip').click();
    await button(page, at < 4 ? 'Next question' : 'See your result').click();
  }
  await expect(page.getByRole('heading', { name: /^0 of 4/ })).toBeVisible();
  await button(page, 'Back to the library').click();

  await page.reload();
  const card = page.locator('[data-card^="quiz.own-"]');
  await expect(card).toContainText('Ribs for Monday');
  await expect(card).toContainText('0/4');
  await card.getByRole('button', { name: 'Options for Ribs for Monday' }).click();
  await page.getByRole('menuitem', { name: 'Delete this quiz' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(button(page, 'The Skull')).toBeVisible();
  await expect(card).toHaveCount(0);
});

test('Back in the browser leaves a quiz', async ({ page }) => {
  await openModel(page);
  await openQuiz(page, 'The Hand');
  await page.goBack();
  await expect(button(page, 'The Hand')).toBeVisible();
  await page.getByRole('link', { name: 'Back to the model' }).click();
  await settledPose(page);
  expect(await stageKey(page)).toBeNull();
  await expect(page.getByRole('region', { name: 'Start Quiz' })).toHaveCount(0);
});

test('the screens of a quiz pass the accessibility checks', async ({ page }) => {
  await openModel(page);
  await openShelf(page);
  await expectNoViolations(page, 'the shelf of the quizzes');
  await button(page, 'The Rib Cage').click();
  await settledPose(page);
  await expectNoViolations(page, 'start panel');
  await button(page, 'Start the quiz').click();
  await expectNoViolations(page, 'a question that is answered on the model');
  await button(page, 'Skip').click();
  await expectNoViolations(page, 'its answer');
  await button(page, 'Next question').click();
  await page.getByRole('radio').first().check({ force: true });
  await expectNoViolations(page, 'a question with a list');
  await button(page, 'Check').click();
  await expectNoViolations(page, 'its answer');
  for (let at = 2; at < 8; at += 1) {
    await button(page, 'Next question').click();
    await button(page, 'Skip').click();
  }
  await button(page, 'See your result').click();
  await expectNoViolations(page, 'result');
});

test.describe('in a narrow window', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('the panel lies under the model and nothing is cut off', async ({ page }) => {
    await openModel(page);
    await openQuiz(page, 'The Skull');
    await button(page, 'Start the quiz').click();
    await settledPose(page);
    const view = (await page.locator('canvas').first().boundingBox())!;
    const panel = (await page.getByRole('region', { name: 'The Skull' }).boundingBox())!;
    expect(view.y + view.height).toBeLessThanOrEqual(panel.y + 1);
    expect(panel.y + panel.height).toBeLessThanOrEqual(812);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await clickStructure(page, 'bone.mandible');
    await button(page, 'Check').click();
    await expect(page.getByRole('heading', { name: 'Right', exact: true })).toBeVisible();
    // Four answers do not fit under the question: the one the keyboard is on scrolls into view.
    await button(page, 'Next question').click();
    const answers = page.getByRole('radio');
    await answers.first().focus();
    for (let at = 1; at < (await answers.count()); at += 1) {
      await page.keyboard.press('ArrowDown');
      await expect(answers.nth(at)).toBeChecked();
      const row = (await page.locator('label').nth(at).boundingBox())!;
      const foot = (await button(page, 'Check').boundingBox())!;
      expect(row.y + row.height, `answer ${at + 1} lies under the button`).toBeLessThan(foot.y);
    }
    // The explanation is there to be read without looking for it.
    await button(page, 'Check').click();
    const verdict = page.getByRole('heading', { name: /^(Right|Not quite)$/ }).locator('..');
    const said = (await verdict.boundingBox())!;
    const next = (await button(page, 'Next question').boundingBox())!;
    expect(said.y + said.height).toBeLessThanOrEqual(next.y);
  });
});
