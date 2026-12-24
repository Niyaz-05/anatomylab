import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  chooseQuality,
  detailLoaded,
  expect,
  FULL_MODEL_FIRST_LEVEL,
  MODEL_LEVEL,
  openModel,
  settledPose,
  test,
  zoomInOn,
} from '../support';

/**
 * Pictures of the skeleton model for docs/SKELETON_MODEL_REPORT.md: the whole
 * body and close-ups of the regions the research screenshots show (`03_01`
 * whole body, `03_05` thorax, `03_06` pelvis, `03_07` knees), plus the hand,
 * the skull, the shoulder, the foot, the lower edge of the rib cage with the
 * cartilages of ribs 8 to 10, and the wrist at close range.
 *
 * The test browser draws with the processor, so by itself it gets the lightest
 * level of detail. The close-ups are taken with the quality setting "High",
 * which gives it the model a device with a graphics chip gets.
 * Run with `pnpm screenshots`; this file is not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/skeleton');
mkdirSync(OUT, { recursive: true });

const save = async (page: Page, name: string): Promise<void> => {
  await settledPose(page);
  // The pointer rests on the view after a zoom; move it off the model.
  await page.mouse.move(8, 400);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

/** Returns to the whole body and waits for the view to rest there. */
const home = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Home' }).click();
  await settledPose(page);
};

test.describe('skeleton model, narrow window (1102 x 866)', () => {
  test('whole body and close-ups', async ({ page }) => {
    // Many frames of the full model, drawn by the processor.
    test.setTimeout(1_200_000);
    await openModel(page);
    const viewport = page.getByTestId('viewport');
    await expect(viewport).toHaveAttribute('data-model-level', MODEL_LEVEL);
    await save(page, '01-whole-body-lightest-level');

    await chooseQuality(page, 'High (sharpest)');
    await expect(viewport).toHaveAttribute('data-model-level', FULL_MODEL_FIRST_LEVEL, {
      timeout: 60_000,
    });
    await expect.poll(() => detailLoaded(page), { timeout: 120_000 }).toBe(true);
    await save(page, '02-whole-body');

    // The wheel zooms in steps of 0.7 (ADD-23): from 3.83 m the camera stands at
    // about 0.92, 0.64, 0.45, 0.32 and 0.22 m after four to eight steps. Each
    // limit below lies half a step above the step that is meant (see zoomInOn).
    const closeUps: readonly (readonly [name: string, meshId: string, distance: number])[] = [
      ['03-thorax', 'bone.sternum', 1.1],
      ['04-pelvis-and-hips', 'bone.sacrum', 1.1],
      ['05-knees', 'bone.patella.left', 0.77],
      ['06-knee-close', 'bone.patella.left', 0.38],
      ['07-hand', 'bone.metacarpal-3.left', 0.54],
      ['08-skull', 'bone.maxilla.left', 0.54],
      ['09-shoulder', 'bone.scapula.left', 0.54],
      ['10-foot', 'bone.talus.left', 0.54],
      ['11-lower-ribs', 'cartilage.costal-cartilage-8.left', 0.54],
      ['12-wrist-close', 'bone.capitate-bone.left', 0.26],
    ];
    for (const [name, meshId, distance] of closeUps) {
      await zoomInOn(page, meshId, distance);
      await save(page, name);
      await home(page);
    }
  });
});
