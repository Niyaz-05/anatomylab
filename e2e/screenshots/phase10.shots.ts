import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  displayCounts,
  expect,
  meshIdsOf,
  openModel,
  openTree,
  settledPose,
  test,
} from '../support.ts';

/**
 * Pictures of the brain, the spinal cord and the nerves for the Phase 10
 * report. The comment says which entry a picture is compared with. Run with
 * `pnpm screenshots phase10`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase10');
mkdirSync(OUT, { recursive: true });

/** The window of the recordings, and the same window measured for a page (ADD-56). */
const SIZES = [
  { prefix: '', width: 1102, height: 866 },
  { prefix: 'small-', width: 882, height: 693 },
] as const;

/** How many meshes the brain and the spinal cord have. */
const CENTRAL = meshIdsOf('group.central-nervous-system').length;

/** Presses + in the layer control of Nervous until `layer` is shown and the brain is drawn. */
async function showNerves(page: Page, layer: number): Promise<void> {
  await page.getByRole('button', { name: 'Nervous, Off', exact: true }).click();
  const more = page
    .getByRole('dialog', { name: 'Nervous layers' })
    .getByRole('button', { name: 'Show more layers' });
  for (let step = 1; step <= layer; step += 1) {
    await more.click();
    await expect(
      page.getByRole('button', { name: `Nervous, Layer ${step}`, exact: true }),
    ).toBeVisible();
  }
  await expect
    .poll(async () => Number(await page.getByTestId('viewport').getAttribute('data-mesh-count')), {
      timeout: 60_000,
    })
    .toBeGreaterThan(800);
  await settledPose(page);
  await page.keyboard.press('Escape');
}

async function find(page: Page, words: string, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.keyboard.type(words);
  await page.keyboard.press('Enter');
  await page
    .getByRole('region', { name: 'Search', exact: true })
    .getByRole('button', { name })
    .first()
    .click();
  await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
}

for (const { prefix, width, height } of SIZES) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });
    const save = (page: Page, name: string): Promise<Buffer> =>
      page.screenshot({ path: path.join(OUT, `${prefix}${name}.png`) });

    test('the brain', async ({ page }) => {
      await openModel(page);
      await showNerves(page, 5);
      await save(page, '01-layer-5');
      // INT-134: Nervous System › Central Nervous System › Brain.
      const tree = await openTree(page, ['Nervous System', 'Central Nervous System', 'Brain']);
      await save(page, '02-tree');
      await tree.press('Escape');
      await find(page, 'central nervous system', 'Central Nervous System');
      await page.getByRole('tab', { name: 'Isolate', exact: true }).click();
      await expect(
        page.getByRole('region', { name: 'Isolate Mode: Central Nervous System' }),
      ).toBeVisible();
      await expect.poll(async () => (await displayCounts(page)).visible).toBe(CENTRAL);
      await settledPose(page);
      // Without a graphics chip the next frame can take a second or two.
      await page.waitForTimeout(4000);
      await save(page, '03-central');
    });

    test('a fold of the brain', async ({ page }) => {
      await openModel(page);
      await showNerves(page, 5);
      await page.getByRole('button', { name: 'Skeletal, Bone', exact: true }).click();
      await page
        .getByRole('dialog', { name: 'Skeletal layers' })
        .getByRole('button', { name: 'Show fewer layers' })
        .click();
      await page.keyboard.press('Escape');
      await find(page, 'middle frontal gyrus', 'Middle Frontal Gyrus (Left)');
      await settledPose(page);
      await save(page, '04-gyrus');
    });

    test('a cut of the head', async ({ page }) => {
      await openModel(page);
      await showNerves(page, 5);
      await find(page, 'frontal bone', 'Frontal Bone');
      await page.getByRole('tab', { name: 'Slices', exact: true }).click();
      await expect(page.locator('canvas[data-drawn="true"]').first()).toBeVisible({
        timeout: 60_000,
      });
      // Screenshot 06_18: the brain in the cut of a skull bone, grey outside and white inside.
      await page.getByRole('button', { name: /Slice 1/ }).click();
      await expect(page.locator('canvas[data-drawn="true"]')).toHaveCount(6, { timeout: 60_000 });
      await save(page, '10-slice');
    });
  });
}
