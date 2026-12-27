import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { clickRow, emptySpot, expect, openModel, openTree, settledPose, test } from '../support';

/**
 * Pictures of the running app for docs/PHASE_4_REPORT.md: Isolate, the lists
 * of a bone and their viewer, and Slices. Each picture is named after what it
 * shows; the comment says which research screenshot or entry it is compared
 * with. Run with `pnpm screenshots phase4`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase4');
mkdirSync(OUT, { recursive: true });

const CRANIUM = ['Skeletal System', 'Axial Skeleton', 'Bones of Head', 'Bones of Cranium'];
const LEFT_ARM = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Upper Limb (Left)',
  'Bones of Free Part of Upper Limb (Left)',
];
const LEFT_LEG = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Lower Limb (Left)',
  'Bones of Free Part of Lower Limb (Left)',
];

/** Every small picture on the page has been drawn. */
const picturesDrawn = (page: Page): Promise<void> =>
  expect
    .poll(
      () =>
        page.evaluate(() => {
          const all = document.querySelectorAll<HTMLCanvasElement>(
            '[data-testid="thumbnail"], [data-testid="section"]',
          );
          return [...all].filter((canvas) => canvas.dataset.drawn !== 'true').length;
        }),
      { timeout: 60_000 },
    )
    .toBe(0);

/** Lets the view and the small pictures come to rest, then takes the picture. */
const save = async (page: Page, name: string): Promise<void> => {
  await settledPose(page);
  await picturesDrawn(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

/** Selects a row of the tree and closes the tree again. */
async function choose(page: Page, rows: readonly string[], name: string, nth = 0): Promise<void> {
  const tree = await openTree(page, rows);
  await clickRow(tree.getByRole('treeitem', { name, exact: true }).nth(nth));
  await page.getByRole('button', { name: 'Anatomy Tree' }).click();
  await expect(tree).toBeHidden();
  await settledPose(page);
  const spot = await emptySpot(page);
  await page.mouse.move(spot.x, spot.y);
}
const section = (page: Page, name: string): Promise<void> =>
  page.getByRole('tab', { name, exact: true }).click();
const entry = (page: Page, name: string): Locator =>
  page.getByRole('button', { name, exact: true });
const preset = (page: Page, name: string): Promise<void> =>
  page.getByRole('group', { name: 'Views' }).getByRole('button', { name, exact: true }).click();

function pictures(prefix: string): void {
  test('Isolate', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `06_21`, INT-052, ADD-75: the frontal bone from the front, in its own colour, no preset marked.
    await choose(page, [...CRANIUM, 'Bones of Neurocranium'], 'Frontal Bone');
    await section(page, 'Isolate');
    await save(page, `${prefix}01-isolate-frontal-bone`);
    // `06_22` and `06_23`: turned by a preset, which is marked.
    await preset(page, 'L.Lateral');
    await save(page, `${prefix}02-isolate-left-lateral`);
    await preset(page, 'Posterior');
    await save(page, `${prefix}03-isolate-posterior`);
    await page.keyboard.press('Escape');

    // `14_24`, ADD-76: the radius keeps the colour of the selection, its joint surfaces their own.
    await choose(
      page,
      [...LEFT_ARM, 'Bones of Arm & Forearm (Left)', 'Radius (Left)'],
      'Radius (Left)',
      1,
    );
    await section(page, 'Isolate');
    await save(page, `${prefix}04-isolate-radius`);
    await page.keyboard.press('Escape');

    // `09_03`, INT-082: a group in its own colours, with its text and three presets.
    await choose(page, [...LEFT_ARM, 'Bones of Hand (Left)'], 'Carpal Bones (Left)');
    await section(page, 'Isolate');
    await save(page, `${prefix}05-isolate-carpal-bones`);
    await page.keyboard.press('Escape');

    // `10_06`, INT-093: the bones of the foot from the side.
    await choose(page, LEFT_LEG, 'Bones of Foot (Left)');
    await section(page, 'Isolate');
    await preset(page, 'Lateral');
    await save(page, `${prefix}06-isolate-foot-lateral`);
  });

  test('Parts and Surfaces', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await choose(page, [...CRANIUM, 'Bones of Neurocranium'], 'Frontal Bone');

    // `06_08`, INT-048: the list of the parts, each with a small picture.
    await section(page, 'Parts');
    await save(page, `${prefix}07-parts-list`);
    // `06_10`, INT-049: the viewer: the bone in tints, the chosen part in the colour of the selection.
    await entry(page, 'Squamous Part of Frontal Bone').click();
    await save(page, `${prefix}08-parts-viewer`);
    // `06_12`: what is written about the part.
    await section(page, 'Description');
    await save(page, `${prefix}09-parts-viewer-description`);
    // `06_13`: the list again, with a frame round the part that was shown.
    await page.keyboard.press('Escape');
    await save(page, `${prefix}10-parts-list-after-close`);
    // `06_09`: the list of the surfaces.
    await section(page, 'Surfaces');
    await save(page, `${prefix}11-surfaces-list`);
    // Our viewer for a surface (only the list was seen).
    await entry(page, 'External Surface of Squamous Part').click();
    await save(page, `${prefix}12-surfaces-viewer`);
    await page.keyboard.press('Escape');

    // `08_04` and `08_07`, INT-075, INT-076: the sternum, and the picture enlarged.
    await choose(page, ['Skeletal System', 'Axial Skeleton', 'Bones of Thorax'], 'Sternum');
    await section(page, 'Parts');
    await entry(page, 'Manubrium of Sternum').click();
    await save(page, `${prefix}13-parts-sternum`);
    await entry(page, 'Body of Sternum').click();
    await entry(page, 'Enlarge the picture').click();
    await save(page, `${prefix}14-parts-sternum-enlarged`);
  });

  test('Landmarks, Sutures and Craniometrics', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `14_19` and `14_20`, INT-145: a landmark of the humerus, and what is written about it.
    await choose(
      page,
      [...LEFT_ARM, 'Bones of Arm & Forearm (Left)', 'Humerus (Left)'],
      'Humerus (Left)',
      1,
    );
    await section(page, 'Landmarks');
    await entry(page, 'Capitulum of Humerus').click();
    await save(page, `${prefix}15-landmarks-viewer`);
    await section(page, 'Description');
    await save(page, `${prefix}16-landmarks-viewer-description`);
    await page.keyboard.press('Escape');

    // `06_15` and `06_16`, INT-050: the lists of the sutures and of the measuring points.
    await choose(page, [...CRANIUM, 'Bones of Neurocranium'], 'Frontal Bone');
    await section(page, 'Sutures');
    await save(page, `${prefix}17-sutures-list`);
    await entry(page, 'Frontonasal Suture (Frontal Part)').click();
    await save(page, `${prefix}18-sutures-viewer`);
    await page.keyboard.press('Escape');
    await section(page, 'Craniometrics');
    await save(page, `${prefix}19-craniometrics-list`);
    await entry(page, 'Nasion (Frontal Part)').click();
    await save(page, `${prefix}20-craniometrics-viewer`);
  });

  test('Slices', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);

    // `14_33` to `14_35`, INT-152: the tibia: the list, the second slice, and back.
    await choose(
      page,
      [...LEFT_LEG, 'Bones of Thigh & Leg (Left)', 'Tibia (Left)'],
      'Tibia (Left)',
      1,
    );
    await section(page, 'Slices');
    await save(page, `${prefix}21-slices-list`);
    await entry(page, 'Slice 2').click();
    await save(page, `${prefix}22-slices-tibia`);
    await entry(page, 'Back').click();
    await save(page, `${prefix}23-slices-back`);

    // `06_18` and `06_19`, INT-051: the frontal bone in the ring of the skull.
    await choose(page, [...CRANIUM, 'Bones of Neurocranium'], 'Frontal Bone');
    await section(page, 'Slices');
    await entry(page, 'Slice 1').click();
    await save(page, `${prefix}24-slices-frontal-bone-1`);
    await entry(page, 'Slice 3').click();
    await save(page, `${prefix}25-slices-frontal-bone-3`);
  });
}

test.describe('Phase 4 screenshots', () => {
  pictures('');
});

test.describe('Phase 4 screenshots in the window the reference was recorded in (ADD-56)', () => {
  test.use({ viewport: { width: 882, height: 693 } });
  pictures('small-');
});

test.describe('Phase 4 screenshots, wide window', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a list beside the panel, and its viewer', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await choose(page, [...CRANIUM, 'Bones of Neurocranium'], 'Frontal Bone');
    await section(page, 'Landmarks');
    await save(page, 'wide-26-landmarks-list');
    await entry(page, 'Frontal Crest').click();
    await save(page, 'wide-27-landmarks-viewer');
  });
});
