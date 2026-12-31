import type { Locator, Page } from '@playwright/test';
import {
  displayCounts,
  displayOf,
  expect,
  expectPoseClose,
  MESH_COUNT,
  openModel,
  picture,
  settledPose,
  test,
} from './support.ts';

const NAME = 'Short Head of Biceps Brachii (Left)';
const SHORT = 'muscle.short-head-of-biceps-brachii.left';
const LONG = 'muscle.long-head-of-biceps-brachii.left';

/** Chooses a muscle through the search, which switches the muscles on for it. */
async function choose(page: Page, words: string, name: string): Promise<Locator> {
  await openModel(page);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.keyboard.type(words);
  await page.keyboard.press('Enter');
  await page
    .getByRole('region', { name: 'Search', exact: true })
    .getByRole('button', { name })
    .first()
    .click();
  await expect(page.getByTestId('viewport')).not.toHaveAttribute('data-mesh-count', MESH_COUNT, {
    timeout: 60_000,
  });
  await settledPose(page);
  return page.getByRole('region', { name, exact: true });
}

test.describe('origin and insertion (F-52, DR-50, INT-164)', () => {
  test('are listed for a muscle with all its heads, and open the viewer', async ({ page }) => {
    const sheet = await choose(page, 'short head of biceps brachii', NAME);
    const before = await settledPose(page);
    const shown = await displayCounts(page);
    await sheet.getByRole('tab', { name: 'O/I', exact: true }).click();
    const list = sheet.getByRole('list', { name: `Origin and insertion of ${NAME}` });
    await expect(list.getByRole('button')).toHaveText([
      'Insertion of Biceps Brachii Muscle',
      'Origin of Long Head of Biceps Brachii',
      'Origin of Short Head of Biceps Brachii',
    ]);
    await expect(list.locator('canvas[data-drawn="true"]')).toHaveCount(3);

    await list.getByRole('button', { name: 'Origin of Short Head' }).click();
    const viewer = page.getByRole('region', { name: `O/I: ${NAME}` });
    await expect(viewer).toBeVisible();
    await settledPose(page);
    // Both heads on the whole skeleton (`15_21`).
    expect((await displayCounts(page)).visible).toBe(Number(MESH_COUNT) + 2);
    expect(await displayOf(page, LONG)).toBe('visible');
    await expect(viewer.getByRole('button', { name: 'Origin of Short Head' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // The second tab has one sentence about the place.
    await viewer.getByRole('tab', { name: 'Description' }).click();
    await expect(viewer).toContainText('coracoid process');
    await viewer.getByRole('tab', { name: 'O/I' }).click();
    await viewer.getByRole('button', { name: 'Insertion of Biceps' }).click();
    await viewer.getByRole('tab', { name: 'Description' }).click();
    await expect(viewer).toContainText('radius');

    // Closed, the main view is as it was, and the row last shown keeps its frame.
    await page.getByRole('button', { name: 'Close O/I' }).click();
    expectPoseClose(await settledPose(page), before);
    expect(await displayCounts(page)).toEqual(shown);
    await expect(list.getByRole('button', { name: 'Insertion of Biceps' })).toHaveAttribute(
      'data-recent',
      'true',
    );
  });

  test('can be seen on the bones alone (our design)', async ({ page }) => {
    const sheet = await choose(page, 'brachialis', 'Brachialis Muscle (Left)');
    await sheet.getByRole('tab', { name: 'O/I', exact: true }).click();
    await sheet.getByRole('button', { name: 'Origin of Brachialis' }).click();
    const toggle = page.getByRole('button', { name: 'Bones only' });
    const before = await settledPose(page);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expectPoseClose(await settledPose(page), before);
    expect(await displayOf(page, 'muscle.brachialis.left')).toBe('hidden');
    expect(await displayOf(page, 'bone.humerus.left')).toBe('visible');
    expect(await displayOf(page, 'bone.femur.left')).toBe('hidden');
    // The place is painted on the bone in its yellow.
    expect((await picture(page)).attachment).toBeGreaterThan(0.002);
    await toggle.click();
    await settledPose(page);
    expect(await displayOf(page, 'muscle.brachialis.left')).toBe('visible');
  });

  test('are not offered for a bone', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.keyboard.type('femur');
    await page.keyboard.press('Enter');
    await page
      .getByRole('region', { name: 'Search', exact: true })
      .getByRole('button', { name: /^Femur \(Left\)/ })
      .first()
      .click();
    const sheet = page.getByRole('region', { name: 'Femur (Left)', exact: true });
    await expect(sheet.getByRole('tab', { name: 'Isolate' })).toBeVisible();
    await expect(sheet.getByRole('tab', { name: 'O/I' })).toHaveCount(0);
  });
});

test('the viewer goes on with the head it was opened for', async ({ page }) => {
  const sheet = await choose(page, 'short head of biceps brachii', NAME);
  await sheet.getByRole('tab', { name: 'O/I', exact: true }).click();
  await sheet.getByRole('button', { name: 'Origin of Long Head' }).click();
  await settledPose(page);
  expect(await displayOf(page, SHORT)).toBe('visible');
  // Escape is one step back, as in every study mode.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: `O/I: ${NAME}` })).toHaveCount(0);
  await expect(sheet).toBeVisible();
});
