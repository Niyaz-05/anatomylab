import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  displayOf,
  emptySpot,
  expect,
  openModel,
  openTree,
  settledPose,
  test,
  treeScrollSettled,
} from '../support';

/**
 * Pictures of the running app for docs/PHASE_3_REPORT.md: the layer control of
 * a system, hiding and fading, the "others" commands, and what the tree shows
 * of it. Each picture is named after what it shows; the comment says which
 * research screenshot or entry it is compared with. Run with
 * `pnpm screenshots`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase3');
mkdirSync(OUT, { recursive: true });

const BADGED = 'Skeletal, Bone, some structures are hidden or faded';
const treeOf = (page: Page): Locator => page.getByRole('tree', { name: 'Structures' });
const rowOf = (page: Page, name: string): Locator =>
  treeOf(page).getByRole('treeitem', { name, exact: true });
const toolbar = (page: Page): Locator =>
  page.getByRole('group', { name: 'Visibility of the selection' });
const othersButton = (page: Page): Locator =>
  toolbar(page).getByRole('button', { name: /^More visibility options/ });
const othersMenu = (page: Page): Locator =>
  page.getByRole('menu', { name: 'The other structures' });
const layerControl = (page: Page): Locator => page.getByRole('dialog', { name: 'Skeletal layers' });

/** Lets the view, the tree and the toasts come to rest, then takes the picture. */
const save = async (page: Page, name: string): Promise<void> => {
  await settledPose(page);
  const tree = treeOf(page);
  if (await tree.isVisible()) await treeScrollSettled(tree);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

/** Moves the pointer off the panels, so that no row shows its buttons by chance. */
const pointerAway = async (page: Page): Promise<void> => {
  const spot = await emptySpot(page);
  await page.mouse.move(spot.x, spot.y);
};

const pressEye = async (item: Locator, name: string): Promise<void> => {
  await item.hover();
  await item.getByRole('button', { name }).click();
};

function pictures(prefix: string): void {
  test('the layer control of a system', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `15_01`, ADD-57, ADD-58: the control above its button; plus is dimmed at the top step.
    await page.getByRole('button', { name: 'Skeletal, Bone', exact: true }).click();
    await expect(layerControl(page)).toBeVisible();
    await save(page, `${prefix}01-layer-control`);

    // `11_22`, ADD-59: every system off: the empty view says so; minus is dimmed.
    await layerControl(page).getByRole('button', { name: 'Show fewer layers' }).click();
    await expect(page.getByRole('button', { name: 'Skeletal, Off', exact: true })).toBeVisible();
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('hidden');
    await save(page, `${prefix}02-all-systems-off`);
  });

  test('hiding, fading and the other structures', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `12_03`, INT-110, ADD-62: FADE on the selected thigh bone.
    await clickStructure(page, 'bone.femur.left');
    await toolbar(page).getByRole('button', { name: 'Fade', exact: true }).click();
    await expect.poll(() => displayOf(page, 'bone.femur.left')).toBe('faded');
    await save(page, `${prefix}03-fade-on`);
    await toolbar(page).getByRole('button', { name: 'Fade', exact: true }).click();

    // `12_05`, ADD-68: the menu beside HIDE and FADE, to the right of its button.
    await othersButton(page).click();
    await expect(othersMenu(page)).toBeVisible();
    await save(page, `${prefix}04-others-menu`);

    // `12_06`, INT-111, ADD-69: Fade others: everything else is grey and see-through.
    await othersMenu(page).getByRole('menuitemcheckbox', { name: 'Fade others' }).click();
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('faded');
    await save(page, `${prefix}05-fade-others`);

    // ADD-68: the entry in force is printed in bold, and the menu button is lit.
    await othersButton(page).click();
    await expect(othersMenu(page)).toBeVisible();
    await save(page, `${prefix}06-others-menu-in-force`);

    // `12_09`, INT-112: Hide others: only the thigh bone is left, with its joint surfaces.
    await othersMenu(page).getByRole('menuitemcheckbox', { name: 'Hide others' }).click();
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('hidden');
    await save(page, `${prefix}07-hide-others`);

    // `12_10`, ADD-70: the sheet closed: the others stay hidden, the system carries the badge.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: BADGED })).toBeVisible();
    await save(page, `${prefix}08-sheet-closed-badge`);

    // `12_11`, `11_20`, ADD-61: the control with Show Hidden on top.
    await page.getByRole('button', { name: BADGED }).click();
    await expect(layerControl(page).getByRole('button', { name: 'Show hidden' })).toBeVisible();
    await save(page, `${prefix}09-show-hidden`);
  });

  test('the tree and what is in view', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await openTree(page, [
      'Skeletal System',
      'Axial Skeleton',
      'Bones of Head',
      'Bones of Cranium',
      'Bones of Viscerocranium',
    ]);

    // ADD-65: hidden rows are grey and keep a crossed eye and their menu
    // button; the rows above carry the sign for "shown in part".
    for (const name of ['Maxilla (Left)', 'Maxilla (Right)', 'Zygomatic Bone (Left)']) {
      await pressEye(rowOf(page, name), `Hide ${name}`);
    }
    await pointerAway(page);
    await save(page, `${prefix}10-tree-hidden-rows`);

    // ADD-71: the menu of a row opens beside its button and does not select the row.
    const hidden = rowOf(page, 'Maxilla (Left)');
    await hidden.getByRole('button', { name: 'More options for Maxilla (Left)' }).click();
    await expect(page.getByRole('menu', { name: 'Options for Maxilla (Left)' })).toBeVisible();
    await save(page, `${prefix}11-row-menu-of-a-hidden-row`);
    await page
      .getByRole('menu', { name: 'Options for Maxilla (Left)' })
      .getByRole('menuitemcheckbox', { name: 'Hide', exact: true })
      .click();

    // ADD-66: a hidden row that is chosen comes into view; the rest stays hidden.
    await clickRow(rowOf(page, 'Maxilla (Right)'));
    await expect(page.getByRole('heading', { name: 'Maxilla (Right)' })).toBeVisible();
    await pointerAway(page);
    await save(page, `${prefix}12-hidden-row-chosen`);
  });

  test('a structure brought out of a system that is off', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await openTree(page, ['Skeletal System', 'Axial Skeleton', 'Bones of Thorax']);

    // ADD-67: the eye of the system row switches the system off.
    await pressEye(rowOf(page, 'Skeletal System'), 'Hide Skeletal System');
    await expect(page.getByRole('button', { name: 'Skeletal, Off', exact: true })).toBeVisible();
    await pointerAway(page);
    await save(page, `${prefix}13-tree-system-off`);

    // `11_14`, INT-105, ADD-66: a row of the system that is off, chosen: it is
    // shown alone, the system is on with the badge, the rows above carry the sign.
    await clickRow(rowOf(page, 'Sternum'));
    await expect(page.getByRole('heading', { name: 'Sternum' })).toBeVisible();
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('visible');
    await pointerAway(page);
    await save(page, `${prefix}14-brought-out-of-a-system-that-is-off`);

    // `11_16`, INT-106: the sheet closed: the system is on and carries the badge.
    await page
      .getByRole('region', { name: 'Sternum' })
      .getByRole('button', { name: 'Close' })
      .click();
    await expect(page.getByRole('button', { name: BADGED })).toBeVisible();
    await pointerAway(page);
    await save(page, `${prefix}15-system-on-with-badge`);
  });
}

test.describe('phase 3 pictures, narrow window (1102 x 866)', () => {
  pictures('');
});

test.describe('phase 3 pictures, the size the reference was recorded in (882 x 693)', () => {
  // ADD-55, ADD-56: its window of 1102 x 866 on a screen set to 125 %.
  test.use({ viewport: { width: 882, height: 693 } });
  pictures('small-');
});

test.describe('phase 3 pictures, wide window (1440 x 900)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the other structures hidden from the side panel', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await clickStructure(page, 'bone.humerus.right');
    await expect(page.getByRole('heading', { name: 'Humerus (Right)' })).toBeVisible();
    await othersButton(page).click();
    await othersMenu(page).getByRole('menuitemcheckbox', { name: 'Fade others' }).click();
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('faded');
    await othersButton(page).click();
    await expect(othersMenu(page)).toBeVisible();
    await save(page, 'wide-16-fade-others');
  });
});
