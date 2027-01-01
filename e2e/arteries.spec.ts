import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { displayOf, expect, expectPoseClose, openModel, settledPose, test } from './support.ts';

const SOLEUS = 'muscle.soleus.left';
const FIBULAR = 'artery.fibular-artery.left';
const markOf = (page: Page, meshId: string): Promise<string | null> =>
  page.evaluate((id) => window.__ANATOMY_TEST__?.markOf(id) ?? null, meshId);

/** Chooses a muscle through the search and opens its section Arteries. */
async function openArteries(page: Page, name: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.keyboard.type(name.replace(/ \(.*/, ''));
  await page.keyboard.press('Enter');
  await page
    .getByRole('region', { name: 'Search', exact: true })
    .getByRole('button', { name })
    .first()
    .click();
  const sheet = page.getByRole('region', { name, exact: true });
  await expect(sheet).toBeVisible();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-mesh-count', '1164', {
    timeout: 60_000,
  });
  await sheet.getByRole('tab', { name: 'Arteries', exact: true }).click();
  return sheet;
}

test.describe('the arteries of a muscle (F-53, DR-50, INT-172)', () => {
  test('are shown in the translucent body and by themselves, with their names', async ({
    page,
  }) => {
    await openModel(page);
    const sheet = await openArteries(page, 'Soleus Muscle (Left)');
    const before = await settledPose(page);
    await sheet.getByRole('button', { name: 'Highlight Arterial Supply Path' }).click();

    const viewer = page.getByRole('region', { name: 'Arteries: Soleus Muscle (Left)' });
    await expect(viewer).toBeVisible();
    await expect.poll(() => markOf(page, FIBULAR), { timeout: 60_000 }).toBe('supply');
    await settledPose(page);
    expect(await displayOf(page, SOLEUS)).toBe('visible');
    expect(await displayOf(page, 'bone.tibia.left')).toBe('faded');
    expect(await displayOf(page, 'vein.great-saphenous-vein.left')).toBe('hidden');
    const list = viewer.getByRole('region', { name: 'Arterial supply' }).getByRole('listitem');
    await expect(list).toHaveText(['Posterior Tibial Artery', 'Fibular Artery']);

    // The muscle lets the arteries under it be seen.
    const through = viewer.getByRole('button', { name: 'See through the muscle' });
    await through.click();
    await expect(through).toHaveAttribute('aria-pressed', 'true');
    expect(await displayOf(page, SOLEUS)).toBe('faded');
    await through.click();

    await viewer.getByRole('button', { name: 'Isolate Arterial Supply Path' }).click();
    await settledPose(page);
    expect(await displayOf(page, 'bone.tibia.left')).toBe('visible');
    expect(await displayOf(page, 'bone.femur.right')).toBe('hidden');
    expect(await markOf(page, FIBULAR)).toBe('supply');

    // Left as it was: no vessel in the main view, and the same view of the muscle.
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    expectPoseClose(await settledPose(page), before);
    expect(await displayOf(page, FIBULAR)).toBe('hidden');
    await expect(sheet.getByRole('button', { name: 'Isolate Arterial Supply Path' })).toBeFocused();
  });

  test('name what the model lacks; a download that is given up leaves the viewer', async ({
    page,
  }) => {
    await openModel(page);
    const sheet = await openArteries(page, 'Diaphragm');
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/cardiovascular/*.glb', async (route) => {
      await held;
      await route.continue().catch(() => undefined);
    });
    await sheet.getByRole('button', { name: 'Isolate Arterial Supply Path' }).click();
    const viewer = page.getByRole('region', { name: 'Arteries: Diaphragm' });
    await expect(viewer.getByText('Pericardiacophrenic Artery (not in the model)')).toBeVisible();
    await expect(viewer.getByText(/does not have every artery/)).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html ?? ''}`)).toEqual([]);
    const loader = page.getByRole('status').filter({ hasText: 'Preparing the heart and vessels' });
    await loader.getByRole('button', { name: 'Cancel' }).click();
    await expect(viewer).toHaveCount(0);
    await expect(sheet).toBeVisible();
    release();
  });

  test('are no tab of a muscle without one in the model', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.keyboard.type('deep part of masseter');
    await page.keyboard.press('Enter');
    await page
      .getByRole('region', { name: 'Search', exact: true })
      .getByRole('button', { name: /^Deep Part of Masseter.*\(Left\)/ })
      .first()
      .click();
    await expect(page.getByRole('tab', { name: 'O/I', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Arteries', exact: true })).toHaveCount(0);
  });
});
