import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  emptySpot,
  expect,
  openModel,
  openTree,
  settledPose,
  test,
  treeScrollSettled,
} from '../support';

/**
 * Pictures of the running app for docs/PHASE_2_REPORT.md: the Anatomy Tree,
 * its search, the path, the selection sheet and Escape. Each picture is named
 * after what it shows; the comment says which research screenshot or entry it
 * is compared with. Run with `pnpm screenshots`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase2');
mkdirSync(OUT, { recursive: true });

const panelOf = (page: Page): Locator => page.getByRole('region', { name: 'Anatomy Tree' });
const treeOf = (page: Page): Locator => page.getByRole('tree', { name: 'Structures' });
const fieldOf = (page: Page): Locator =>
  panelOf(page).getByRole('searchbox', { name: 'Search this model' });
const rowOf = (page: Page, name: string): Locator =>
  treeOf(page).getByRole('treeitem', { name, exact: true });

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

test.describe('phase 2 pictures, narrow window (1102 x 866)', () => {
  test('the tree and its search', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `00_16`: the panel as it opens: cursor in the field, two tabs, the systems.
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await expect(fieldOf(page)).toBeFocused();
    await pointerAway(page);
    await save(page, '01-tree-opened');

    // `06_58`: a search reduces the tree and prints the match in bold.
    await fieldOf(page).fill('hyoid');
    await expect(treeOf(page).getByRole('treeitem')).toHaveCount(3);
    await save(page, '02-search-hyoid');

    // `12_32`, `12_33`: "femur", the bone row chosen; a long name runs on to a
    // second line; the path is cut off at the left.
    await fieldOf(page).fill('femur');
    await clickRow(rowOf(page, 'Femur (Left)').nth(1));
    await expect(page.getByRole('heading', { name: 'Femur (Left)' })).toBeVisible();
    await pointerAway(page);
    await save(page, '03-search-femur-selected');

    // `12_31`: the text is kept; typing adds to it and nothing is found.
    await panelOf(page).getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await page.keyboard.type('femur');
    await expect(panelOf(page).getByText('No results')).toBeVisible();
    await save(page, '04-search-no-results');

    // `12_34`: emptied, the tree is as it was before the search; the selection stays.
    await panelOf(page).getByRole('button', { name: 'Clear search' }).click();
    await expect(treeOf(page).getByRole('treeitem')).toHaveCount(11);
    await save(page, '05-search-emptied');

    // Ours (DR-32): found by another name, which is shown under the row.
    await fieldOf(page).fill('thigh bone');
    await expect(rowOf(page, 'Femur (Left)').nth(1)).toContainText('Thigh Bone');
    await save(page, '06-search-by-another-name');

    // Ours (DR-32): a slip of the keys still finds the bone.
    await fieldOf(page).fill('humerous');
    await expect(panelOf(page).getByText('Showing the closest names')).toBeVisible();
    await save(page, '07-search-close-names');

    // INT-096: the order is the order of the tree, so facets of other bones come first.
    await fieldOf(page).fill('cuboid');
    await expect(treeOf(page).getByRole('treeitem')).toHaveCount(36);
    await save(page, '08-search-cuboid-order');

    // INT-057: deep rows make the tree scroll sideways; the selected row is at the top.
    await fieldOf(page).fill('cuboid articular surface');
    await clickRow(rowOf(page, 'Cuboid Articular Surface of Calcaneus (Left)'));
    await expect(
      page.getByRole('heading', { name: 'Cuboid Articular Surface of Calcaneus (Left)' }),
    ).toBeVisible();
    await pointerAway(page);
    await save(page, '09-deep-row-selected');
  });

  test('the row of the whole skeleton, its menu and Escape', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    // As in the recording: the thigh bone first, then the row of the system.
    await openTree(page, ['Skeletal System', 'Axial Skeleton']);
    await fieldOf(page).fill('femur');
    await clickRow(rowOf(page, 'Femur (Left)').nth(1));
    await expect(page.getByRole('heading', { name: 'Femur (Left)' })).toBeVisible();
    await panelOf(page).getByRole('button', { name: 'Clear search' }).click();

    // `12_35`: the system selected: the path keeps its lower levels, the first
    // one is marked, Hide cannot be used, the whole skeleton is seen from behind.
    await clickRow(rowOf(page, 'Skeletal System'));
    await expect(page.getByRole('heading', { name: 'Skeletal System' })).toBeVisible();
    await pointerAway(page);
    await save(page, '10-skeletal-system-selected');

    // `12_36`: the menu of the row; for a system only Fade can be used.
    await rowOf(page, 'Skeletal System')
      .getByRole('button', { name: 'More options for Skeletal System' })
      .click();
    await expect(page.getByRole('menu', { name: 'Options for Skeletal System' })).toBeVisible();
    await save(page, '11-row-menu-of-a-system');

    // `12_37`: one Escape closes menu, tree and selection; the view stays.
    await page.keyboard.press('Escape');
    await expect(panelOf(page)).toHaveCount(0);
    await save(page, '12-after-escape');
  });

  test('rows that are hidden, and the Mapped tab', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await openTree(page, [
      'Skeletal System',
      'Axial Skeleton',
      'Bones of Head',
      'Bones of Cranium',
      'Bones of Viscerocranium',
    ]);

    // `12_33`: the pointer on a row shows its eye and its menu button.
    const mandible = rowOf(page, 'Mandible').first();
    await mandible.hover();
    await save(page, '13-row-under-the-pointer');

    // INT-056, F-29, INT-105: hidden with the eye: the row is grey and keeps a
    // crossed eye; the rows above show that they are shown in part.
    await mandible.getByRole('button', { name: 'Hide Mandible' }).click();
    // The eye of a row exists for the pointer only while the pointer is on the row.
    const vomer = rowOf(page, 'Vomer').first();
    await vomer.hover();
    await vomer.getByRole('button', { name: 'Hide Vomer' }).click();
    await pointerAway(page);
    // With the row above them in the picture, which carries the sign.
    await rowOf(page, 'Bones of Viscerocranium')
      .first()
      .evaluate((element) => {
        element.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
      });
    await save(page, '14-hidden-rows');

    // The menu of a bone: Hide is ticked while it is hidden.
    await mandible.getByRole('button', { name: 'More options for Mandible' }).click();
    await expect(page.getByRole('menu', { name: 'Options for Mandible' })).toBeVisible();
    await save(page, '15-row-menu-of-a-hidden-bone');
    await page.keyboard.press('Escape');

    // `00_18`: the Mapped tab. What it lists is not decided (INT-008, INT-134).
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await panelOf(page).getByRole('tab', { name: 'Mapped' }).click();
    await pointerAway(page);
    await save(page, '16-mapped-tab');
  });

  test('the sheet and the path', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `12_28`: the other names of the thigh bone, above their button.
    await clickStructure(page, 'bone.femur.left');
    const sheet = page.getByRole('region', { name: 'Femur (Left)' });
    await sheet.getByRole('button', { name: 'Alternative names' }).click();
    await expect(page.getByRole('dialog', { name: 'Names of Femur (Left)' })).toBeVisible();
    await save(page, '17-other-names');
    await page.keyboard.press('Escape');

    // `06_58` (the sheet in it): a structure with one name has the speaker.
    await clickStructure(page, 'bone.frontal-bone');
    await expect(page.getByRole('heading', { name: 'Frontal Bone' })).toBeVisible();
    await save(page, '18-sheet-with-speaker');

    // `09_02`: a group: the path ends at CARPALS, the sheet has three sections.
    await openTree(page, [
      'Skeletal System',
      'Appendicular Skeleton',
      'Bones of Upper Limb (Left)',
      'Bones of Free Part of Upper Limb (Left)',
      'Bones of Hand (Left)',
    ]);
    await clickRow(rowOf(page, 'Carpal Bones (Left)'));
    await expect(page.getByRole('heading', { name: 'Carpal Bones (Left)' })).toBeVisible();
    await settledPose(page);
    await panelOf(page).getByRole('button', { name: 'Close' }).click();
    await save(page, '19-carpal-bones-path');

    // `11_04`: the group of the hip bone: the path ends at HIP.
    await openTree(page, [
      'Skeletal System',
      'Appendicular Skeleton',
      'Bones of Lower Limb (Left)',
    ]);
    await clickRow(rowOf(page, 'Hip Bone (Left)').first());
    await expect(page.getByRole('heading', { name: 'Hip Bone (Left)' })).toBeVisible();
    await settledPose(page);
    await panelOf(page).getByRole('button', { name: 'Close' }).click();
    await save(page, '20-hip-bone-path');
  });
});

test.describe('phase 2 pictures, wide window (1440 x 900)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the whole skeleton chosen in the tree', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    // `00_05`: the system selected from the tree in a wide window: the panel
    // on the left, the tree on the right, the skeleton from behind.
    await openTree(page, ['Skeletal System', 'Axial Skeleton']);
    await clickRow(rowOf(page, 'Skeletal System'));
    await expect(page.getByRole('heading', { name: 'Skeletal System' })).toBeVisible();
    await save(page, '21-wide-skeletal-system-selected');
  });
});

test.describe('phase 2 pictures, a long list', () => {
  test('nearly every structure listed, and a row far down chosen', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    // DR-31: one letter lists nearly everything; the tree draws the rows
    // around the part in view and keeps the room of the others.
    await fieldOf(page).fill('tibia');
    await clickRow(rowOf(page, 'Tibia (Right)').nth(1));
    await expect(page.getByRole('heading', { name: 'Tibia (Right)' })).toBeVisible();
    await fieldOf(page).fill('t');
    await expect(treeOf(page)).toHaveAttribute('data-row-count', /^\d{3,}$/);
    // Opened again, the panel keeps its text (INT-122) and the tree stands at
    // the selected row (INT-053), which is far down this list.
    await panelOf(page).getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await expect(treeOf(page)).toHaveAttribute('data-row-count', /^\d{3,}$/);
    await pointerAway(page);
    await save(page, '22-long-list');
  });
});
