import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { clickStructure, expect, openModel, settledPose, test } from '../support';

/**
 * Pictures of the running app for docs/PHASE_6_REPORT.md: the picker, a
 * region, the detailed model, search, library, the player, Save Screen and the
 * Hub. The comment says which entry a picture is compared with. Run with
 * `pnpm screenshots phase6`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase6');
mkdirSync(OUT, { recursive: true });

/** The window of the recordings, and the same window measured for a page (ADD-56). */
const SIZES = [
  { prefix: '', width: 1102, height: 866 },
  { prefix: 'small-', width: 882, height: 693 },
] as const;

/** Every picture that can be seen has arrived; one that never does would show here. */
const picturesLoaded = (page: Page): Promise<void> =>
  expect
    .poll(() =>
      page.locator('img:visible').evaluateAll((all) =>
        all
          .filter((one) => {
            const box = one.getBoundingClientRect();
            return box.top < window.innerHeight && box.bottom > 0;
          })
          .every((one) => one instanceof HTMLImageElement && one.complete && one.naturalWidth > 0),
      ),
    )
    .toBe(true);

for (const { prefix, width, height } of SIZES) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });
    const save = async (page: Page, name: string): Promise<void> => {
      await picturesLoaded(page);
      await page.screenshot({ path: path.join(OUT, `${prefix}${name}.png`) });
    };
    const picker = async (page: Page, tab: string) => {
      await page.getByRole('button', { name: 'Models', exact: true }).click();
      const region = page.getByRole('region', { name: 'Models', exact: true });
      await region.getByRole('tab', { name: tab, exact: true }).click();
      return region;
    };

    test('models', async ({ page }) => {
      await openModel(page);
      // ADD-99: half of the window, four tiles to a row.
      const male = await picker(page, 'Male');
      await save(page, '01-models-picker');
      // ADD-100: a region, framed, with its name in a bar.
      await male.getByRole('button', { name: 'Thorax', exact: true }).click();
      await settledPose(page);
      await save(page, '02-region-thorax');
      // ADD-101: the detailed model.
      const detailed = await picker(page, 'Detailed');
      await save(page, '03-models-detailed');
      await detailed.getByRole('button', { name: 'Bone Tissue', exact: true }).click();
      await expect(page.getByTestId('viewport')).toHaveAttribute(
        'data-model',
        'model.bone-tissue',
        { timeout: 60_000 },
      );
      await settledPose(page);
      await save(page, '04-bone-tissue');
      await clickStructure(page, 'tissue.concentric-lamellae');
      await page.getByRole('tab', { name: 'Description' }).click();
      await settledPose(page);
      await save(page, '05-bone-tissue-layer');
    });

    test('search', async ({ page }) => {
      await openModel(page);
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      await save(page, '06-search-empty');
      await page.keyboard.type('femur');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('tab', { name: 'Structures' })).toBeVisible();
      // ADD-103: kinds as tabs, groups under headings, the word in bold.
      await save(page, '07-search-results');
      // ADD-102: Models in the sheet of a bone. The panel would lie over the bone.
      await page
        .getByRole('region', { name: 'Search', exact: true })
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await clickStructure(page, 'bone.femur.left');
      await page.getByRole('tab', { name: 'Models' }).click();
      await settledPose(page);
      await save(page, '08-sheet-models');
    });

    test('library, player, Save Screen and Hub', async ({ page }) => {
      await openModel(page);
      await clickStructure(page, 'bone.sternum');
      await page.getByRole('button', { name: 'Hide', exact: true }).click();
      await page.keyboard.press('Escape');
      await settledPose(page);
      // ADD-108.
      await page.getByRole('button', { name: 'Save Screen' }).click();
      const dialog = page.getByRole('dialog', { name: 'Save New Screen' });
      await dialog.getByRole('textbox', { name: 'Title' }).fill('Without a sternum');
      await dialog.getByRole('button', { name: 'Add description' }).click();
      await save(page, '09-save-screen');
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      // ADD-105.
      await page.getByRole('link', { name: 'Library' }).click();
      await save(page, '10-library-atlas');
      await page.getByRole('button', { name: 'Sort' }).click();
      await save(page, '11-library-sort');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Filter' }).click();
      await save(page, '12-library-filter');
      await page.keyboard.press('Escape');
      await page.getByRole('tab', { name: 'Content' }).click();
      await save(page, '13-library-content');
      // ADD-106.
      await page.getByRole('tab', { name: 'Videos' }).click();
      await page.getByRole('button', { name: 'Sample clip (test pattern)', exact: true }).click();
      const player = page.getByRole('dialog', { name: /^Video: Sample clip/ });
      await expect
        .poll(() => player.locator('video').evaluate((one: HTMLVideoElement) => one.currentTime))
        .toBeGreaterThan(0.5);
      await page.mouse.move(width / 2, height / 2);
      await player.getByRole('button', { name: 'Speed' }).click();
      await save(page, '14-player');
      await page.keyboard.press('Escape');
      // ADD-107.
      await page.goto('/hub');
      await save(page, '15-hub');
      await page.getByRole('button', { name: 'Recents' }).click();
      await save(page, '16-hub-recents');
    });
  });
}
