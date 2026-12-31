import type { Page } from '@playwright/test';
import {
  clickStructure,
  displayOf,
  expect,
  expectPoseClose,
  openModel,
  settledPose,
  test,
} from './support.ts';

/** Search, library, Save Screen, the player and the Hub in the browser. */

const pictureOfPage = (page: Page, selector: string): Promise<boolean> =>
  page
    .locator(selector)
    .evaluateAll((all) =>
      all.every((one) => one instanceof HTMLImageElement && one.naturalWidth > 100),
    );

test('finds, chooses and frames a structure; the results stay (ADD-103, ADD-104)', async ({
  page,
}) => {
  await openModel(page);
  const before = await settledPose(page);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Search', exact: true });
  await expect(panel.getByRole('searchbox')).toBeFocused();
  // Before the first search there is the field alone.
  expect((await panel.boundingBox())!.height).toBeLessThan(160);
  await page.keyboard.type('patella');
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('tab', { name: 'Structures' })).toBeVisible();
  await panel
    .getByRole('region', { name: 'Skeletal System' })
    .getByRole('button', { name: /^Patella \(Left\)/ })
    .click();
  const after = await settledPose(page);
  expect(after.position[2]).toBeLessThan(before.position[2]);
  await expect(page.getByRole('region', { name: 'Patella (Left)' })).toBeVisible();
  await expect(panel).toBeVisible();
});

test('opens a ready-made screen from the library (F-41, ADD-105)', async ({ page }) => {
  await openModel(page);
  await page.getByRole('link', { name: 'Library' }).click();
  await expect(page.getByText('14 results')).toBeVisible();
  await page.locator('[data-card] img').last().scrollIntoViewIfNeeded();
  await expect.poll(() => pictureOfPage(page, '[data-card] img')).toBe(true);
  await page.getByRole('button', { name: 'Skull from the Side', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await settledPose(page);
  expect(await displayOf(page, 'bone.femur.left')).toBe('hidden');
  await expect(page.getByText('Region: Head & Neck')).toBeVisible();
  // One step for Undo brings the body back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await settledPose(page);
  expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
});

test('saves a view with its picture; after a reload it opens as it was (DR-38, ADD-108)', async ({
  page,
}) => {
  await openModel(page);
  await clickStructure(page, 'bone.sternum');
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('application', { name: /^3D model/ }).focus();
  for (let i = 0; i < 8; i += 1) await page.keyboard.press('ArrowLeft');
  const saved = await settledPose(page);

  await page.getByRole('button', { name: 'Save Screen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save New Screen' });
  await expect(dialog.getByRole('img', { name: /as it will be saved/ })).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Without a sternum');
  await dialog.getByRole('button', { name: 'Add description' }).click();
  await dialog.getByRole('textbox', { name: 'Description' }).fill('For the first lesson.');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await openModel(page, '/');
  expect(await displayOf(page, 'bone.sternum')).toBe('visible');
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByRole('tab', { name: 'Content' }).click();
  // The quizzes stand on the same shelf (INT-133), so the view is looked up by its title.
  const card = page.locator('[data-card]').filter({ hasText: 'Without a sternum' });
  await expect(card).toHaveCount(1);
  // The picture is no black sheet: it holds light and dark places.
  const spread = await card.locator('img').evaluate(async (image) => {
    if (!(image instanceof HTMLImageElement)) return 0;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) return 0;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let least = 255;
    let most = 0;
    for (let i = 0; i < data.length; i += 4) {
      least = Math.min(least, data[i] ?? 0);
      most = Math.max(most, data[i] ?? 0);
    }
    return most - least;
  });
  expect(spread).toBeGreaterThan(120);

  await page.getByRole('button', { name: 'Without a sternum', exact: true }).click();
  expectPoseClose(await settledPose(page), saved);
  expect(await displayOf(page, 'bone.sternum')).toBe('hidden');
});

test('plays a video, with speed, place and captions (F-25, ADD-106)', async ({ page }) => {
  await page.goto('/library?tab=videos');
  await page.getByRole('button', { name: 'Sample clip (test pattern)', exact: true }).click();
  const player = page.getByRole('dialog', { name: /^Video: Sample clip/ });
  await expect(player).toBeVisible();
  const video = player.locator('video');
  await expect
    .poll(() => video.evaluate((one: HTMLVideoElement) => one.currentTime), { timeout: 15_000 })
    .toBeGreaterThan(0.1);
  // It started by itself. The clip lasts four seconds, which a slow machine can need to get
  // here; the button then says "Play", as it should. Going round, it cannot end.
  await video.evaluate(async (one: HTMLVideoElement) => {
    one.loop = true;
    if (one.paused) await one.play();
  });
  await page.mouse.move(400, 400);
  await player.getByRole('button', { name: 'Pause' }).click();
  await expect(player.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  expect(await video.evaluate((one: HTMLVideoElement) => one.paused)).toBe(true);
  await player.getByRole('button', { name: 'Speed' }).click();
  await player.getByRole('button', { name: '2.0', exact: true }).click();
  expect(await video.evaluate((one: HTMLVideoElement) => one.playbackRate)).toBe(2);
  await player.getByRole('slider', { name: 'Place in the video' }).fill('2');
  expect(await video.evaluate((one: HTMLVideoElement) => one.currentTime)).toBeCloseTo(2, 1);
  await player.getByRole('button', { name: 'Captions' }).click();
  expect(await video.evaluate((one: HTMLVideoElement) => one.textTracks[0]?.mode)).toBe('showing');
  await page.keyboard.press('Escape');
  await expect(player).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
});

test('lists on the Hub what was opened last, and leads back to the model (F-44, ADD-107)', async ({
  page,
}) => {
  await openModel(page);
  await page.getByRole('button', { name: 'Models', exact: true }).click();
  await page
    .getByRole('region', { name: 'Models', exact: true })
    .getByRole('button', { name: 'Back', exact: true })
    .click();
  await settledPose(page);
  await page.getByRole('link', { name: 'Hub' }).click();
  await page.getByRole('button', { name: 'Recents' }).click();
  const recents = page.getByRole('complementary', { name: 'Recents' });
  await expect(recents.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('link', { name: /^Models/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('Region: Back')).toBeVisible();
});
