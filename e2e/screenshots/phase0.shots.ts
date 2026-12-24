import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { clickStructure, drag, expect, openModel, pointOn, settledPose, test } from '../support';

/**
 * Pictures of the running app for docs/PHASE_0_REPORT.md. Each one is named
 * after the reference screenshot or research entry it is compared with.
 * Run with `pnpm screenshots`; this file is not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase0');
mkdirSync(OUT, { recursive: true });

const save = async (page: Page, name: string): Promise<void> => {
  // Let toasts, tooltips and animated moves finish first.
  await settledPose(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

test.describe('phase 0 pictures, narrow window (1102 x 866)', () => {
  test('model view', async ({ page }) => {
    await openModel(page);
    await save(page, '01-default-view');

    // A structure selected in the 3D view: path, floating actions and the sheet (INT-019).
    await clickStructure(page, 'bone.frontal-bone');
    await expect(page.getByRole('heading', { name: 'Frontal Bone' })).toBeVisible();
    await save(page, '02-frontal-bone-selected');

    // A section opened: the sheet grows and shows the description (INT-027).
    await clickStructure(page, 'bone.femur.left');
    await page.getByRole('tab', { name: 'Description' }).click();
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await save(page, '03-femur-description');

    // The same structure with a section that is not built yet.
    await page.getByRole('tab', { name: 'Parts' }).click();
    await save(page, '04-femur-planned-section');
    await page.getByRole('button', { name: 'Make panel smaller' }).click();

    // The tree beside the sheet; no row is covered (INT-143).
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await expect(page.getByRole('tree')).toBeVisible();
    await save(page, '05-tree-with-selection');
    // Not Escape: that would close the selection as well (INT-124).
    await page
      .getByRole('region', { name: 'Anatomy Tree' })
      .getByRole('button', { name: 'Close' })
      .click();

    // Hidden and faded structures, and the badge on the system (INT-107, INT-113).
    await page.getByRole('button', { name: 'Hide', exact: true }).click();
    await clickStructure(page, 'bone.tibia.left');
    await page.getByRole('button', { name: 'Fade', exact: true }).click();
    // On a narrow window the system bar returns when the sheet is closed.
    await page
      .getByRole('region', { name: 'Tibia (Left)' })
      .getByRole('button', { name: 'Close' })
      .click();
    await page.getByRole('button', { name: /^Skeletal, Bone/ }).click();
    await expect(page.getByRole('button', { name: 'Show hidden' })).toBeVisible();
    await save(page, '06-hidden-faded-system-popup');
    await page.keyboard.press('Escape');

    // The view turned and zoomed: Home, Undo appear (UI Inventory, section 1).
    const chest = await pointOn(page, 'bone.sternum');
    await drag(page, chest, { x: chest.x + 150, y: chest.y + 20 }, { steps: 12 });
    await expect(page.getByRole('button', { name: 'Home' })).toBeVisible();
    await save(page, '07-view-turned-home-undo');
  });

  test('panels and pages', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Tools' }).click();
    await expect(page.getByRole('region', { name: 'Tools', exact: true })).toBeVisible();
    await save(page, '08-tools-panel');

    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('region', { name: 'Settings', exact: true })).toBeVisible();
    await save(page, '09-settings-panel');
    await page.keyboard.press('Escape');

    await page.getByRole('link', { name: 'Hub' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hub' })).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '10-hub-page.png') });

    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1, name: 'Help & About' })).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '11-about-page.png') });

    await page.goto('/design-system');
    await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '12-design-system.png'), fullPage: false });
  });
});

test.describe('phase 0 pictures, wide window (1440 x 900)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('selection in the left panel', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.humerus.right');
    await expect(page.getByRole('heading', { name: 'Humerus (Right)' })).toBeVisible();
    await save(page, '13-wide-selection-panel');

    await page.getByRole('tab', { name: 'Description' }).click();
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await save(page, '14-wide-description');
  });
});
