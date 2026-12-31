import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  displayCounts,
  displayOf,
  expect,
  expectPoseClose,
  meshIdsOf,
  MESH_COUNT,
  openModel,
  openTree,
  picture,
  settledPose,
  test,
  treeRow,
} from './support.ts';

interface MuscleNode {
  id: string;
  layerDepth: number;
  meshIds: string[];
}
const MUSCLES = (
  JSON.parse(readFileSync('content/hierarchy/muscular.json', 'utf8')) as { nodes: MuscleNode[] }
).nodes.filter((node) => node.meshIds.length > 0);
/** How many muscles and tendons a step of the layer control shows. */
const upTo = (layer: number): number => MUSCLES.filter((node) => node.layerDepth < layer).length;
const BONES = Number(MESH_COUNT);
const WITH_MUSCLES = String(BONES + MUSCLES.length);
const FILES = '**/muscular/*.glb';
const BICEPS = 'muscle.short-head-of-biceps-brachii.left';

const viewport = (page: Page): Locator => page.getByTestId('viewport');
const button = (page: Page, state: string): Locator =>
  page.getByRole('button', { name: `Muscular, ${state}`, exact: true });
const control = (page: Page): Locator => page.getByRole('dialog', { name: 'Muscular layers' });

/** Opens the layer control and presses + until the given layer is shown. */
async function showLayers(page: Page, layer: number): Promise<void> {
  await button(page, 'Off').click();
  const more = control(page).getByRole('button', { name: 'Show more layers' });
  for (let step = 1; step <= layer; step += 1) {
    await more.click();
    await expect(button(page, `Layer ${step}`)).toBeVisible();
  }
  await expect(viewport(page)).toHaveAttribute('data-mesh-count', WITH_MUSCLES, {
    timeout: 60_000,
  });
  await settledPose(page);
}

test.describe('the layers of the muscles (F-25, INT-156)', () => {
  test('are fetched when they are first shown, and build up from the bones', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/muscular/')) asked.push(request.url());
    });
    await openModel(page);
    const before = await settledPose(page);
    expect(asked).toEqual([]);
    expect((await picture(page)).bone).toBeGreaterThan(0.02);

    await showLayers(page, 1);
    expect(asked).toHaveLength(1);
    expect((await displayCounts(page)).visible).toBe(BONES + upTo(1));
    expect(await displayOf(page, 'muscle.diaphragm')).toBe('visible');
    expect(await displayOf(page, 'muscle.platysma.left')).toBe('hidden');

    // Every step adds its layer, and the last one is the end of it.
    const more = control(page).getByRole('button', { name: 'Show more layers' });
    for (let layer = 2; layer <= 7; layer += 1) {
      await more.click();
      await expect(button(page, `Layer ${layer}`)).toBeVisible();
      expect((await displayCounts(page)).visible).toBe(BONES + upTo(layer));
    }
    await expect(more).toHaveAttribute('aria-disabled', 'true');
    // Still one file, and the view has not moved.
    expect(asked).toHaveLength(1);
    expectPoseClose(await settledPose(page), before);

    // Off takes the muscles away and leaves the bones.
    const fewer = control(page).getByRole('button', { name: 'Show fewer layers' });
    for (let layer = 6; layer >= 0; layer -= 1) await fewer.click();
    await expect(button(page, 'Off')).toBeVisible();
    await settledPose(page);
    expect((await displayCounts(page)).visible).toBe(BONES);
  });

  test('say how far the download is, and can be given up (DR-13)', async ({ page }) => {
    await openModel(page);
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(FILES, async (route) => {
      await held;
      await route.continue().catch(() => undefined);
    });
    await button(page, 'Off').click();
    await control(page).getByRole('button', { name: 'Show more layers' }).click();
    const loader = page.getByRole('status').filter({ hasText: 'Preparing the muscles' });
    await expect(loader).toContainText('%');
    expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
    await page.keyboard.press('Escape');
    await loader.getByRole('button', { name: 'Cancel' }).click();
    await expect(loader).toHaveCount(0);
    await expect(button(page, 'Off')).toBeVisible();
    release();
    // Asked for again, they come.
    await page.unroute(FILES);
    await showLayers(page, 1);
    expect(await displayOf(page, 'muscle.diaphragm')).toBe('visible');
  });
});

test.describe('one muscle', () => {
  test('is chosen on the model, with its Latin name and its facts (INT-160, INT-161)', async ({
    page,
  }) => {
    await openModel(page);
    await showLayers(page, 7);
    await page.keyboard.press('Escape');
    await clickStructure(page, BICEPS);
    const sheet = page.getByRole('region', { name: 'Short Head of Biceps Brachii (Left)' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Caput breve')).toBeVisible();
    for (const name of ['Description', 'Isolate', 'Slices', 'Models'])
      await expect(sheet.getByRole('tab', { name, exact: true })).toBeVisible();
    await sheet.getByRole('tab', { name: 'Description' }).click();
    for (const term of ['Origin', 'Insertion', 'Action', 'Innervation', 'Arterial supply'])
      await expect(sheet.getByRole('term').filter({ hasText: term })).toBeVisible();
    await expect(sheet).toContainText('Musculocutaneous nerve');
    // Nobody with training has checked it, and the sheet says so.
    await expect(sheet).toContainText('Sample text written for development');
  });

  test('can be hidden to see what lies under it (INT-176)', async ({ page }) => {
    await openModel(page);
    await showLayers(page, 7);
    await page.keyboard.press('Escape');
    await clickStructure(page, BICEPS);
    await page.getByRole('button', { name: 'Hide', exact: true }).click();
    await settledPose(page);
    expect(await displayOf(page, BICEPS)).toBe('hidden');
    await page.getByRole('button', { name: 'Undo' }).click();
    await settledPose(page);
    expect(await displayOf(page, BICEPS)).toBe('visible');
    // The bar of the systems comes back when the sheet is closed, and says what is missing (INT-179).
    await page.getByRole('button', { name: 'Hide', exact: true }).click();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(
      page.getByRole('button', {
        name: 'Muscular, Layer 7, some structures are hidden or faded',
      }),
    ).toBeVisible();
  });

  test('is found by the search while the muscles are off, and stands alone (INT-106)', async ({
    page,
  }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.keyboard.type('soleus');
    await page.keyboard.press('Enter');
    await page
      .getByRole('region', { name: 'Search', exact: true })
      .getByRole('button', { name: /^Soleus Muscle \(Left\)/ })
      .first()
      .click();
    await expect(viewport(page)).toHaveAttribute('data-mesh-count', WITH_MUSCLES, {
      timeout: 60_000,
    });
    await settledPose(page);
    expect(await displayOf(page, 'muscle.soleus.left')).toBe('visible');
    expect(await displayOf(page, 'muscle.soleus.right')).toBe('hidden');
    expect((await displayCounts(page)).visible).toBe(BONES + 1);
  });

  test('stands by itself in Isolate with the bones it is attached to (INT-178)', async ({
    page,
  }) => {
    await openModel(page);
    await showLayers(page, 7);
    await page.keyboard.press('Escape');
    await clickStructure(page, BICEPS);
    await page.getByRole('tab', { name: 'Isolate' }).click();
    await expect(
      page.getByRole('region', { name: 'Isolate Mode: Short Head of Biceps Brachii (Left)' }),
    ).toBeVisible();
    await settledPose(page);
    // The short head runs into the tendon of the long one, which stands with it (D-90).
    const shown =
      2 + meshIdsOf('group.scapula.left').length + meshIdsOf('group.radius.left').length;
    expect((await displayCounts(page)).visible).toBe(shown);
    expect(await displayOf(page, 'muscle.long-head-of-biceps-brachii.left')).toBe('visible');
    expect(await displayOf(page, 'bone.humerus.left')).toBe('hidden');
    await page.getByRole('button', { name: 'Close Isolate Mode' }).click();
    await settledPose(page);
    expect((await displayCounts(page)).visible).toBe(BONES + MUSCLES.length);
  });

  test('is chosen in the tree, and raises the layers as far as it takes', async ({ page }) => {
    await openModel(page);
    await showLayers(page, 1);
    await page.keyboard.press('Escape');
    const tree = await openTree(page, ['Muscular System', 'Muscles of Head', 'Facial Muscles']);
    await clickRow(treeRow(tree, 'Platysma'));
    await settledPose(page);
    expect(await displayOf(page, 'muscle.platysma.left')).toBe('visible');
    // The bar of the systems lies under the tree and the sheet; Escape closes both.
    await page.keyboard.press('Escape');
    await expect(button(page, 'Layer 7')).toBeVisible();
  });
});
