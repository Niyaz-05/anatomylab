import type { Locator, Page } from '@playwright/test';
import {
  boxOf,
  clickStructure,
  DEFAULT_POSE,
  displayCounts,
  displayOf,
  drawnAt,
  expect,
  expectPoseClose,
  MESH_COUNT,
  openModel,
  picture,
  settledPose,
  test,
  viewPose,
} from './support.ts';

/** The models (F-22 to F-24): the picker, a region of the body and a detailed model. */

const viewport = (page: Page): Locator => page.getByTestId('viewport');
async function openPicker(page: Page, tab: 'Male' | 'Detailed' = 'Male'): Promise<Locator> {
  await page.getByRole('button', { name: 'Models', exact: true }).click();
  const picker = page.getByRole('region', { name: 'Models', exact: true });
  await picker.getByRole('tab', { name: tab, exact: true }).click();
  return picker;
}
const tile = (picker: Locator, name: string): Locator =>
  picker.getByRole('button', { name, exact: true });
async function toBoneTissue(page: Page): Promise<void> {
  await tile(await openPicker(page, 'Detailed'), 'Bone Tissue').click();
  await expect(viewport(page)).toHaveAttribute('data-model', 'model.bone-tissue', {
    timeout: 60_000,
  });
  await settledPose(page);
}

test.describe('the models picker', () => {
  test('covers half the window, and every tile has its picture (ADD-99)', async ({ page }) => {
    await openModel(page);
    const picker = await openPicker(page);
    const box = (await picker.boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.width).toBeGreaterThan(500);
    await expect(picker.getByRole('listitem')).toHaveCount(10);
    // Full Body is two rows high.
    const body = (await tile(picker, 'Full Body').boundingBox())!;
    const thorax = (await tile(picker, 'Thorax').boundingBox())!;
    expect(body.height).toBeGreaterThan(thorax.height * 1.8);
    const pictures = picker.locator('img');
    await expect
      .poll(() =>
        pictures.evaluateAll((all) =>
          all.every((one) => one instanceof HTMLImageElement && one.naturalWidth > 100),
        ),
      )
      .toBe(true);
    await picker.getByRole('tab', { name: 'Female' }).click();
    await expect(picker.getByRole('tabpanel')).toContainText('There is no female body yet');
  });

  test('shows a region from the front, and Home shows it again (ADD-100)', async ({ page }) => {
    await openModel(page);
    const before = await settledPose(page);
    const all = (await displayCounts(page)).visible;
    await tile(await openPicker(page), 'Thorax').click();
    const region = await settledPose(page);
    await expect(page.getByText('Region: Thorax')).toBeVisible();
    expect(await displayOf(page, 'bone.sternum')).toBe('visible');
    expect(await displayOf(page, 'bone.femur.left')).toBe('hidden');
    expect((await displayCounts(page)).visible).toBeLessThan(all / 2);
    expect(region.position[2]).toBeLessThan(before.position[2]);
    expect(Math.abs(region.position[0] - region.target[0])).toBeLessThan(0.02);
    // It stands where the body stood: in the middle of the window, not of what the side bar leaves.
    const middle = page.viewportSize()!.width / 2;
    const sternum = await drawnAt(page, (await boxOf(page, ['bone.sternum'])).middle);
    expect(Math.abs(sternum.x - middle)).toBeLessThan(12);

    // Turned away, Home leads back to the region, not to the whole body.
    await page.getByRole('application', { name: /^3D model/ }).focus();
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowLeft');
    await settledPose(page);
    await page.getByRole('button', { name: 'Home' }).click();
    expectPoseClose(await settledPose(page), region);

    // A bone that is hidden can be brought back beside the name, without leaving the region.
    await clickStructure(page, 'bone.sternum');
    await page.getByRole('button', { name: 'Hide', exact: true }).click();
    await settledPose(page);
    await page.getByRole('button', { name: 'Show all of Thorax again' }).click();
    await settledPose(page);
    expect(await displayOf(page, 'bone.sternum')).toBe('visible');
    expect(await displayOf(page, 'bone.femur.left')).toBe('hidden');

    // Full Body brings the rest back.
    await page.keyboard.press('Escape');
    await tile(await openPicker(page), 'Full Body').click();
    await settledPose(page);
    expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
    await expect(page.getByText('Region: Thorax')).toHaveCount(0);
  });

  test('shows its vessels when Arterial is switched on, and stands still', async ({ page }) => {
    await openModel(page);
    await tile(await openPicker(page), 'Thorax').click();
    await page.keyboard.press('Escape');
    const region = await settledPose(page);
    await page.getByRole('button', { name: 'Arterial, Off', exact: true }).click();
    await page.getByRole('button', { name: 'Show more layers' }).click();
    await expect
      .poll(() => displayOf(page, 'organ.wall-of-heart'), { timeout: 60_000 })
      .toBe('visible');
    expectPoseClose(await settledPose(page), region);
    expect(await displayOf(page, 'artery.ascending-aorta')).toBe('visible');
    expect(await displayOf(page, 'artery.abdominal-aorta')).toBe('hidden');
    await expect(page.getByText('Region: Thorax')).toBeVisible();
  });

  test('goes to a region that was chosen while the model was still loading', async ({ page }) => {
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/skeletal/*.glb', async (route) => {
      await held;
      await route.continue().catch(() => undefined);
    });
    await page.goto('/');
    await tile(await openPicker(page), 'Thorax').click();
    await expect(page.getByText('Region: Thorax')).toBeVisible();
    await expect(viewport(page)).toHaveCount(0);
    release();
    await expect(viewport(page)).toHaveAttribute('data-mesh-count', MESH_COUNT);
    const region = await settledPose(page);
    expect(region.position[2]).toBeLessThan(DEFAULT_POSE.position[2] / 2);
    expect(await displayOf(page, 'bone.femur.left')).toBe('hidden');
    // One step for Undo, camera and all.
    await page.getByRole('button', { name: 'Undo' }).click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
  });
});

test.describe('a detailed model', () => {
  test('replaces the body, is drawn, and gives the body back as it was (ADD-101, INT-119)', async ({
    page,
  }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await page.keyboard.press('Escape');
    await page.getByRole('application', { name: /^3D model/ }).focus();
    for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowRight');
    const left = await settledPose(page);

    await toBoneTissue(page);
    await expect(page.getByText('Detailed Model: Bone Tissue')).toBeVisible();
    expect(await displayOf(page, 'bone.femur.left')).toBeNull();
    for (const layer of ['tissue.trabeculae', 'tissue.fibrous-layer', 'tissue.arterioles']) {
      expect(await displayOf(page, layer)).toBe('visible');
    }
    // What was selected on the body is not selected here.
    await expect(page.getByRole('group', { name: 'Visibility of the selection' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Skeletal/ })).toHaveCount(0);

    // Its layers can be chosen in the picture, and have a description of their own.
    await clickStructure(page, 'tissue.concentric-lamellae');
    const sheet = page.getByRole('region', { name: 'Concentric Lamellae' });
    await expect(sheet.getByRole('tab')).toHaveCount(1);
    await sheet.getByRole('tab', { name: 'Description' }).click();
    await expect(sheet.getByRole('tabpanel')).not.toBeEmpty();
    await page.keyboard.press('Escape');

    await tile(await openPicker(page), 'Full Body').click();
    await expect(viewport(page)).toHaveAttribute('data-mesh-count', MESH_COUNT);
    await settledPose(page);
    expectPoseClose(await viewPose(page), left);
    expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
  });

  test('gives way to a region, which is framed at once', async ({ page }) => {
    await openModel(page);
    await toBoneTissue(page);
    await tile(await openPicker(page), 'Thorax').click();
    await expect(viewport(page)).toHaveAttribute('data-mesh-count', MESH_COUNT);
    const region = await settledPose(page);
    expect(region.position[2]).toBeLessThan(DEFAULT_POSE.position[2] / 2);
    expect(region.target[1]).toBeGreaterThan(1);
    expect(await displayOf(page, 'bone.sternum')).toBe('visible');
  });

  test('says how far it is, and can be given up (DR-13, INT-117)', async ({ page }) => {
    await openModel(page);
    // The file is held back until the test lets it go.
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/bone-tissue/*.glb', async (route) => {
      await held;
      await route.continue().catch(() => undefined);
    });
    await tile(await openPicker(page, 'Detailed'), 'Bone Tissue').click();
    const loader = page.getByRole('status').filter({ hasText: 'Preparing Bone Tissue' });
    await expect(loader).toContainText('%');
    // The body is still there meanwhile.
    expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
    await expect(loader).toContainText('The connection may be slow', { timeout: 15_000 });
    await loader.getByRole('button', { name: 'Cancel' }).click();
    await expect(loader).toHaveCount(0);
    release();
    await settledPose(page);
    await expect(viewport(page)).toHaveAttribute('data-model', 'body');
  });

  test('is opened by the search for one of its layers', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.keyboard.type('trabeculae');
    await page.keyboard.press('Enter');
    await page
      .getByRole('region', { name: 'Bone Tissue' })
      .getByRole('button', { name: /^Trabeculae/ })
      .click();
    await expect(viewport(page)).toHaveAttribute('data-model', 'model.bone-tissue', {
      timeout: 60_000,
    });
    await settledPose(page);
    await expect(page.getByRole('region', { name: 'Trabeculae' })).toBeVisible();
    // Far more than the veins of the model, which are blue as well.
    expect((await picture(page)).selection).toBeGreaterThan(0.01);
  });
});
