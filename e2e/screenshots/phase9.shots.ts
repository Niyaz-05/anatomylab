import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { clickStructure, expect, openModel, openTree, settledPose, test } from '../support.ts';

/**
 * Pictures of the vessels for the Phase 9 report: the layers of Arterial and
 * of Venous, a vessel that is chosen with its Quick Facts, the tree, and the
 * arteries of a muscle. The comment says which entry a picture is compared
 * with. Run with `pnpm screenshots phase9`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase9');
mkdirSync(OUT, { recursive: true });

/** The window of the recordings, and the same window measured for a page (ADD-56). */
const SIZES = [
  { prefix: '', width: 1102, height: 866 },
  { prefix: 'small-', width: 882, height: 693 },
] as const;

/** Presses + in the layer control of a button until `layer` is shown and the vessels are drawn. */
async function showLayers(page: Page, name: string, from: number, to: number): Promise<void> {
  if (from === 0) await page.getByRole('button', { name: `${name}, Off`, exact: true }).click();
  const more = page
    .getByRole('dialog', { name: `${name} layers` })
    .getByRole('button', { name: 'Show more layers' });
  for (let layer = from + 1; layer <= to; layer += 1) {
    await more.click();
    await expect(
      page.getByRole('button', { name: `${name}, Layer ${layer}`, exact: true }),
    ).toBeVisible();
  }
  await expect
    .poll(async () => Number(await page.getByTestId('viewport').getAttribute('data-mesh-count')), {
      timeout: 60_000,
    })
    .toBeGreaterThan(1200);
  await settledPose(page);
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

    test('layers', async ({ page }) => {
      await openModel(page);
      // INT-051: two buttons with five layers each.
      for (const layer of prefix === '' ? [1, 2, 3, 4, 5] : [5]) {
        await showLayers(page, 'Arterial', prefix === '' ? layer - 1 : 0, layer);
        await save(page, `0${layer}-arterial-${layer}`);
      }
      await page.keyboard.press('Escape');
      await showLayers(page, 'Venous', 0, 5);
      await page.keyboard.press('Escape');
      await save(page, '06-both');
    });

    test('one vessel', async ({ page }) => {
      await openModel(page);
      await showLayers(page, 'Arterial', 0, 5);
      await page.keyboard.press('Escape');
      await clickStructure(page, 'artery.femoral-artery.left');
      await settledPose(page);
      await page.getByRole('tab', { name: 'Description', exact: true }).click();
      await save(page, '10-facts');
      // INT-157: one root for the heart, the arteries and the veins.
      await openTree(page, ['Cardiovascular System', 'Arteries']);
      await save(page, '11-tree');
    });

    test('regions', async ({ page }) => {
      test.skip(prefix !== '', 'one size is enough');
      await openModel(page);
      await showLayers(page, 'Arterial', 0, 5);
      await page.keyboard.press('Escape');
      await showLayers(page, 'Venous', 0, 5);
      await page.keyboard.press('Escape');
      // ADD-100: everything outside the region is left out.
      const regions = ['Head & Neck', 'Thorax', 'Abdomen', 'Pelvis & Perineum', 'Back'];
      for (const [at, title] of [...regions, 'Upper Limb (Left)', 'Lower Limb (Left)'].entries()) {
        await page.getByRole('button', { name: 'Models', exact: true }).click();
        const picker = page.getByRole('region', { name: 'Models', exact: true });
        await picker.getByRole('button', { name: title, exact: true }).click();
        await expect(page.getByText(`Region: ${title}`)).toBeVisible();
        if (await picker.count()) await page.keyboard.press('Escape');
        await settledPose(page);
        await save(page, `3${at}-region`);
      }
    });

    test('the arteries of a muscle', async ({ page }) => {
      await openModel(page);
      // INT-172, `16_08`: the two rows.
      const name = 'Sternocostal Head of Pectoralis Major Muscle (Right)';
      await find(page, 'sternocostal head of pectoralis major', name);
      await settledPose(page);
      const sheet = page.getByRole('region', { name, exact: true });
      await sheet.getByRole('tab', { name: 'Arteries', exact: true }).click();
      await expect(sheet.locator('canvas[data-drawn="true"]')).toHaveCount(2, { timeout: 60_000 });
      await save(page, '20-arteries-list');
      // `16_09`: in the translucent body.
      await sheet.getByRole('button', { name: 'Highlight Arterial Supply Path' }).click();
      const viewer = page.getByRole('region', { name: `Arteries: ${name}` });
      await settledPose(page);
      await save(page, '21-highlight');
      await viewer.getByRole('button', { name: 'See through the muscle' }).click();
      await settledPose(page);
      await save(page, '22-see-through');
      // `16_07`: alone with its bones.
      await viewer.getByRole('button', { name: 'Isolate Arterial Supply Path' }).click();
      await settledPose(page);
      await save(page, '23-isolate');
    });
  });
}
