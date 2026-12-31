import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { clickStructure, expect, openModel, settledPose, test } from '../support';

/**
 * Pictures of the running app for docs/PHASE_7_REPORT.md: the shelf, the start
 * panel (INT-132), a question of each kind, the answer, the result and New
 * Quiz. Run with `pnpm screenshots phase7`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase7');
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { prefix: '', width: 1102, height: 866 },
  { prefix: 'small-', width: 882, height: 693 },
  { prefix: 'phone-', width: 375, height: 812 },
] as const;

for (const { prefix, width, height } of SIZES) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });
    test('a quiz', async ({ page }) => {
      const save = async (name: string): Promise<void> => {
        await settledPose(page).catch(() => undefined);
        await page.screenshot({ path: path.join(OUT, `${prefix}${name}.png`) });
      };
      const press = (name: string): Promise<void> =>
        page.getByRole('button', { name, exact: true }).click();
      const shelf = async (at: Page): Promise<void> => {
        await at.getByRole('link', { name: 'Library' }).click();
        await at.getByRole('tab', { name: 'Content' }).click();
        await expect(at.getByRole('button', { name: 'New Quiz' })).toBeVisible();
      };
      await openModel(page);
      await shelf(page);
      // INT-133: the card "New Quiz" and the quizzes.
      await expect
        .poll(() =>
          page
            .locator('[data-card] img')
            .evaluateAll((all) =>
              all.every((one) => one instanceof HTMLImageElement && one.naturalWidth > 0),
            ),
        )
        .toBe(true);
      await save('01-library');
      await press('New Quiz');
      await expect(page.getByRole('button', { name: 'Create' })).toBeEnabled();
      await save('02-new-quiz');
      await page.keyboard.press('Escape');
      await press('The Skull');
      await save('03-start');
      await press('Start the quiz');
      await settledPose(page);
      await clickStructure(page, 'bone.frontal-bone');
      await save('04-find');
      await press('Check');
      await save('05-find-answer');
      await press('Next question');
      await save('06-name');
      await page.getByRole('radio', { name: 'Frontal Bone' }).check({ force: true });
      await press('Check');
      await save('07-name-answer');
      for (let at = 3; at <= 8; at += 1) {
        await press('Next question');
        if (at === 5) await save('08-choose');
        await press('Skip');
      }
      await press('See your result');
      await save('09-result');
      await press('Back to the library');
      await press('Landmarks of the Long Bones');
      await press('Start the quiz');
      await save('10-place');
    });
  });
}
