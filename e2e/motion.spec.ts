import type { Locator, Page } from '@playwright/test';
import { expect, expectPoseClose, MESH_COUNT, openModel, settledPose, test } from './support.ts';

const NAME = 'Short Head of Biceps Brachii (Left)';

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

const jointOf = (page: Page) => page.evaluate(() => window.__ANATOMY_TEST__?.joint() ?? null);

test.describe('the movements of a muscle (F-51, DR-51, INT-162)', () => {
  test('run by themselves, stop, and follow the slider', async ({ page }) => {
    const sheet = await choose(page, 'short head of biceps brachii', NAME);
    const before = await settledPose(page);
    await sheet.getByRole('tab', { name: 'Motion', exact: true }).click();
    const list = sheet.getByRole('list', { name: `Movements of ${NAME}` });
    await expect(list.getByRole('button')).toHaveText([
      'Biceps Brachii – Shoulder Flexion',
      'Biceps Brachii – Forearm Supination',
      'Biceps Brachii – Elbow Flexion',
    ]);
    await expect(list.locator('canvas[data-drawn="true"]')).toHaveCount(3);
    // The small pictures leave the model as it was.
    expect(await jointOf(page)).toBeNull();

    await list.getByRole('button', { name: 'Elbow Flexion' }).click();
    const viewer = page.getByRole('region', { name: `Motion: ${NAME}` });
    await expect(viewer).toContainText('Range of Motion: Flexion 0°–150°');
    // It moves by itself.
    const first = await jointOf(page);
    expect(first?.key).toContain('elbow-flexion');
    await expect.poll(async () => (await jointOf(page))?.angle).not.toBe(first?.angle);

    await viewer.getByRole('button', { name: 'Stop the movement' }).click();
    const slider = viewer.getByRole('slider', { name: 'Flexion' });
    await slider.focus();
    await page.keyboard.press('End');
    await expect(slider).toHaveAttribute('aria-valuetext', '150°');
    // The model stands with the arm a little bent, so it turns by less than 150 degrees.
    await expect.poll(async () => (await jointOf(page))?.angle).toBeGreaterThan(2.2);
    await page.keyboard.press('Home');
    await expect.poll(async () => (await jointOf(page))?.angle).toBeLessThan(0);

    // Another movement of the list.
    await viewer.getByRole('button', { name: 'Forearm Supination' }).click();
    await expect(viewer).toContainText('Range of Motion: Supination 0°–85°');
    await expect.poll(async () => (await jointOf(page))?.key).toContain('forearm-supination');

    // Closed, the bones stand as they stood, and the view as well (DR-46).
    await page.getByRole('button', { name: 'Close Motion' }).click();
    expect(await jointOf(page)).toBeNull();
    expectPoseClose(await settledPose(page), before);
    await expect(list.getByRole('button', { name: 'Forearm Supination' })).toHaveAttribute(
      'data-recent',
      'true',
    );
  });

  test('wait for the user where less motion is wanted', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const sheet = await choose(page, 'brachialis', 'Brachialis Muscle (Left)');
    await sheet.getByRole('tab', { name: 'Motion', exact: true }).click();
    await sheet.getByRole('button', { name: 'Elbow Flexion' }).click();
    await expect(page.getByRole('button', { name: 'Play the movement' })).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Flexion' })).toHaveAttribute(
      'aria-valuetext',
      '0°',
    );
  });
});
