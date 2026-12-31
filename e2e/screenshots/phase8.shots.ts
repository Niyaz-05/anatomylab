import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  expect,
  openModel,
  openTree,
  settledPose,
  test,
  treeRow,
} from '../support';

/**
 * Pictures of the running app for docs/PHASE_8_REPORT.md: the seven layers of
 * the muscles, a muscle that is chosen, Isolate, Slices, origin and insertion,
 * a movement and a region. The
 * comment says which entry a picture is compared with. Run with
 * `pnpm screenshots phase8`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase8');
mkdirSync(OUT, { recursive: true });

/** The window of the recordings, and the same window measured for a page (ADD-56). */
const SIZES = [
  { prefix: '', width: 1102, height: 866 },
  { prefix: 'small-', width: 882, height: 693 },
] as const;

const BICEPS = 'muscle.short-head-of-biceps-brachii.left';

/** Presses + in the layer control until `layer` is shown and the muscles are drawn. */
async function showLayers(page: Page, from: number, to: number): Promise<void> {
  if (from === 0) await page.getByRole('button', { name: 'Muscular, Off', exact: true }).click();
  const more = page.getByRole('button', { name: 'Show more layers' });
  for (let layer = from + 1; layer <= to; layer += 1) {
    await more.click();
    await expect(
      page.getByRole('button', { name: `Muscular, Layer ${layer}`, exact: true }),
    ).toBeVisible();
  }
  // The 449 muscles and tendons are in the model now.
  await expect
    .poll(async () => Number(await page.getByTestId('viewport').getAttribute('data-mesh-count')), {
      timeout: 60_000,
    })
    .toBeGreaterThan(1000);
  await settledPose(page);
}

for (const { prefix, width, height } of SIZES) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });
    const save = (page: Page, name: string): Promise<Buffer> =>
      page.screenshot({ path: path.join(OUT, `${prefix}${name}.png`) });

    test('layers', async ({ page }) => {
      await openModel(page);
      // INT-156, ADD-112: from the deepest to the surface.
      for (const layer of prefix === '' ? [1, 2, 3, 4, 5, 6, 7] : [7]) {
        const shown = prefix === '' ? layer - 1 : 0;
        await showLayers(page, shown, layer);
        await save(page, `0${layer}-layer-${layer}`);
      }
      await page.keyboard.press('Escape');
      // ADD-113: from behind.
      await page.getByRole('application', { name: /^3D model/ }).focus();
      for (let i = 0; i < 90; i += 1) await page.keyboard.press('ArrowLeft');
      await settledPose(page);
      await save(page, '08-behind');
    });

    test('one muscle', async ({ page }) => {
      await openModel(page);
      await showLayers(page, 0, 7);
      await page.keyboard.press('Escape');
      // INT-160: the part, with its Latin name; the muscle orange, its tendons yellow.
      await clickStructure(page, BICEPS);
      await settledPose(page);
      await save(page, '10-chosen');
      await page.getByRole('tab', { name: 'Description' }).click();
      await save(page, '11-facts');
      // INT-178: alone with the bones it is attached to.
      await page.getByRole('tab', { name: 'Isolate' }).click();
      await settledPose(page);
      await save(page, '12-isolate');
      await page.getByRole('button', { name: 'Close Isolate Mode' }).click();
      await settledPose(page);
      await page.getByRole('tab', { name: 'Slices' }).click();
      await page.getByRole('button', { name: 'Slice 3' }).click();
      await expect(
        page.getByRole('region', { name: /^Slices Mode/ }).getByRole('img'),
      ).toHaveAttribute('data-drawn', 'true');
      await save(page, '13-slices');
      await page.getByRole('button', { name: 'Back', exact: true }).click();
    });

    test('origin, insertion and movement', async ({ page }) => {
      await openModel(page);
      await showLayers(page, 0, 7);
      await page.keyboard.press('Escape');
      await clickStructure(page, BICEPS);
      await settledPose(page);
      const sheet = page.getByRole('region', { name: 'Short Head of Biceps Brachii (Left)' });
      // `15_19`: the list, with a picture beside each name.
      await sheet.getByRole('tab', { name: 'O/I' }).click();
      await expect(sheet.locator('canvas[data-drawn="true"]')).toHaveCount(3);
      await save(page, '30-oi-list');
      // `15_21`, INT-164: the origin of the short head on the whole skeleton.
      await sheet.getByRole('button', { name: 'Origin of Short Head' }).click();
      await settledPose(page);
      await save(page, '31-oi-origin');
      await page.getByRole('button', { name: 'Bones only' }).click();
      await settledPose(page);
      await save(page, '32-oi-bones');
      await page.getByRole('button', { name: 'Close O/I' }).click();
      // `15_11`: the three movements of the biceps.
      await sheet.getByRole('tab', { name: 'Motion' }).click();
      await expect(sheet.locator('canvas[data-drawn="true"]')).toHaveCount(3);
      await save(page, '33-motion-list');
      // `15_15`, INT-162: the elbow bends, and the angle stands beside the slider.
      await sheet.getByRole('button', { name: 'Elbow Flexion' }).click();
      await page.getByRole('button', { name: 'Stop the movement' }).click();
      await page.getByRole('slider').focus();
      await page.keyboard.press('Home');
      for (let i = 0; i < 9; i += 1) await page.keyboard.press('PageUp');
      await settledPose(page);
      await save(page, '34-motion-elbow');
      await page.getByRole('button', { name: 'Shoulder Flexion' }).click();
      await page.getByRole('button', { name: 'Stop the movement' }).click();
      await page.getByRole('slider').focus();
      await page.keyboard.press('End');
      await settledPose(page);
      await save(page, '35-motion-shoulder');
    });

    test('tree', async ({ page }) => {
      await openModel(page);
      await showLayers(page, 0, 7);
      await page.keyboard.press('Escape');
      // INT-157 to INT-159: the regions of the body, and a muscle with its two heads.
      const tree = await openTree(page, ['Muscular System', 'Muscles of Neck']);
      await save(page, '20-tree');
      await clickRow(treeRow(tree, 'Muscles of Neck'));
      await settledPose(page);
      await save(page, '21-group');
    });
  });
}
