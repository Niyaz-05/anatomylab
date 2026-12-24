import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  drag,
  emptySpot,
  expect,
  openModel,
  openTree,
  pointOn,
  settledPose,
  test,
  TURN_RATE,
  whole,
} from '../support';

/**
 * Pictures of the running app for docs/PHASE_1_REPORT.md. Each one is named
 * after what it shows; the comment says which research screenshot or entry it
 * is compared with. Run with `pnpm screenshots`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase1');
mkdirSync(OUT, { recursive: true });

const save = async (page: Page, name: string): Promise<void> => {
  await settledPose(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

/** Chooses a row of the tree by its name and closes the tree. */
const choose = async (page: Page, name: string, which = 0): Promise<void> => {
  const tree = page.getByRole('tree', { name: 'Structures' });
  await clickRow(tree.getByRole('treeitem', { name, exact: true }).nth(which));
  await settledPose(page);
  // Not Escape: that would close the selection as well (INT-124).
  await page
    .getByRole('region', { name: 'Anatomy Tree' })
    .getByRole('button', { name: 'Close' })
    .click();
};

const LEFT_LEG = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Lower Limb (Left)',
  'Bones of Free Part of Lower Limb (Left)',
  'Bones of Thigh & Leg (Left)',
];

test.describe('phase 1 pictures, narrow window (1102 x 866)', () => {
  test('turning, tilting and zooming', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    // `03_01`: the opening view. The body takes up four fifths of the height (ADD-20).
    await save(page, '01-opening-view');

    // INT-042: a drag of 200 pixels, held before release, gives the view from the side.
    const empty = whole(await emptySpot(page));
    await drag(page, empty, { x: empty.x + 90 / TURN_RATE, y: empty.y });
    await save(page, '02-side-view-after-200-px');
    await page.getByRole('button', { name: 'Home' }).click();
    await settledPose(page);

    // `02_05`, `02_06`: the tilt stops at the view from above and from below (ADD-22).
    await drag(page, empty, { x: empty.x, y: empty.y + 260 }, { steps: 16 });
    await save(page, '03-view-from-above');
    await page.getByRole('button', { name: 'Home' }).click();
    await settledPose(page);
    await drag(
      page,
      { x: empty.x, y: empty.y + 300 },
      { x: empty.x, y: empty.y - 250 },
      { steps: 24 },
    );
    await save(page, '04-view-from-below');
    await page.getByRole('button', { name: 'Home' }).click();
    await settledPose(page);

    // `02_08`: zooming out stops two wheel steps beyond the opening view (ADD-25).
    await page.mouse.move(empty.x, empty.y);
    for (let step = 0; step < 4; step += 1) {
      await page.mouse.wheel(0, 100);
      await settledPose(page);
    }
    await save(page, '05-zoomed-out-to-the-limit');
    await page.getByRole('button', { name: 'Home' }).click();
    await settledPose(page);

    // `02_07`: four wheel steps over the pelvis; the place under the pointer stays (ADD-23).
    const pelvis = whole(await pointOn(page, 'bone.sacrum'));
    await page.mouse.move(pelvis.x, pelvis.y);
    for (let step = 0; step < 4; step += 1) {
      await page.mouse.wheel(0, -100);
      await settledPose(page);
    }
    await page.mouse.move(8, 400);
    await save(page, '06-four-steps-in-over-the-pelvis');
  });

  test('going to a structure from the tree', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `12_02`: the thigh bone, shown from behind, at half the height of the window.
    await openTree(page, [...LEFT_LEG, 'Femur (Left)']);
    await choose(page, 'Femur (Left)', 1);
    await expect(page.getByRole('heading', { name: 'Femur (Left)' })).toBeVisible();
    await save(page, '07-femur-from-the-tree');

    // INT-141: a drag on empty space now turns the view about the bone.
    const empty = whole(await emptySpot(page));
    await drag(page, empty, { x: empty.x + 120, y: empty.y });
    await save(page, '08-femur-turned-about-itself');

    // `14_28`: the kneecap, shown from the front and no closer than a view 30 cm high.
    await openTree(page, [...LEFT_LEG, 'Patella (Left)']);
    await choose(page, 'Patella (Left)', 1);
    await save(page, '09-patella-from-the-tree');

    // `14_32`: the shin bone, from behind.
    await openTree(page, [...LEFT_LEG, 'Tibia (Left)']);
    await choose(page, 'Tibia (Left)', 1);
    await save(page, '10-tibia-from-the-tree');

    // `14_16`: the bone of the upper arm, from behind.
    await openTree(page, [
      'Skeletal System',
      'Appendicular Skeleton',
      'Bones of Upper Limb (Left)',
      'Bones of Free Part of Upper Limb (Left)',
      'Bones of Arm & Forearm (Left)',
      'Humerus (Left)',
    ]);
    await choose(page, 'Humerus (Left)', 1);
    await save(page, '11-humerus-from-the-tree');

    // `02_10`: a large group, the axial skeleton, from behind.
    await openTree(page, ['Skeletal System']);
    await choose(page, 'Axial Skeleton');
    await save(page, '12-axial-skeleton-from-the-tree');

    // `10_02`: the bones of the foot, a small group that stays clear of the sheet.
    await openTree(page, [
      'Skeletal System',
      'Appendicular Skeleton',
      'Bones of Lower Limb (Left)',
      'Bones of Free Part of Lower Limb (Left)',
    ]);
    await choose(page, 'Bones of Foot (Left)');
    await save(page, '13-bones-of-foot-from-the-tree');
  });

  test('double-click and keyboard', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // ADD-30: a double-click goes to the bone and keeps the direction of view.
    const empty = whole(await emptySpot(page));
    await drag(page, empty, { x: empty.x - 70, y: empty.y + 20 });
    const femur = whole(await pointOn(page, 'bone.femur.left'));
    await page.mouse.dblclick(femur.x, femur.y);
    await expect(page.getByRole('heading', { name: 'Femur (Left)' })).toBeVisible();
    await save(page, '14-femur-after-a-double-click');
    await page.getByRole('button', { name: 'Home' }).click();
    await settledPose(page);

    // D-42: the 3D view with the keyboard focus, turned with the arrow keys.
    const view = page.getByRole('application', { name: /3D model of the human skeleton/ });
    await view.focus();
    for (let press = 0; press < 12; press += 1) await page.keyboard.press('ArrowLeft');
    await save(page, '15-keyboard-focus-and-arrow-keys');
    await page.getByRole('button', { name: 'Home' }).click();
    await settledPose(page);

    // A bone selected with a click: the camera stays where it is (ADD-28).
    await clickStructure(page, 'bone.sternum');
    await expect(page.getByRole('heading', { name: 'Sternum' })).toBeVisible();
    await save(page, '16-sternum-selected-with-a-click');
  });
});

test.describe('phase 1 pictures, wide window (1440 x 900)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('going to a structure beside the panel', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    // ADD-35: the middle of what the list of the panel leaves free.
    await openTree(page, [...LEFT_LEG, 'Femur (Left)']);
    await choose(page, 'Femur (Left)', 1);
    await expect(page.getByRole('heading', { name: 'Femur (Left)' })).toBeVisible();
    await save(page, '17-wide-femur-from-the-tree');
  });
});
