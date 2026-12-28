import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { chooseQuality, expect, openModel, settledPose, test } from '../support';

/**
 * The pictures of the models and of the ready-made screens, taken from the
 * running app itself (`pnpm pictures`): nothing in them comes from anywhere
 * else. Run it again after a change of the model, of its light or of a file in
 * content/models or content/screens.
 */
const OUT = path.resolve('public/pictures');
mkdirSync(OUT, { recursive: true });
const idsIn = (folder: string): string[] =>
  readdirSync(path.resolve('content', folder)).map(
    (file) =>
      (JSON.parse(readFileSync(path.resolve('content', folder, file), 'utf8')) as { id: string })
        .id,
  );

/** Twice the size at which a card shows it, for screens with fine dots. */
const CARD = { width: 480, height: 360 };
/** Taken larger than that, so that what is in it can be cut out without being enlarged. */
const TAKEN = { width: 960, height: 720 };
/** Free room round what is in the picture, as a share of the card. */
const ROOM = 0.07;

/** The test browser has no graphics chip and would get the lightest model only. */
async function openBestModel(page: Page): Promise<void> {
  await openModel(page);
  await chooseQuality(page, 'High (sharpest)');
  await page.waitForFunction(() => window.__ANATOMY_TEST__?.detailLoaded() ?? false);
}

/**
 * Keeps the picture of what is in view. The app leaves room round a structure
 * for its panels; on a card there are none, so the empty room is cut away.
 */
async function keep(page: Page, name: string): Promise<void> {
  await settledPose(page);
  await page.waitForFunction(() => window.__ANATOMY_TEST__?.detailLoaded() ?? false);
  const picture = await page.evaluate(
    async ([taken, card, room]) => {
      const whole = window.__ANATOMY_TEST__?.picture(taken.width, taken.height);
      if (!whole) return null;
      const image = new Image();
      image.src = whole;
      await image.decode();
      const sheet = document.createElement('canvas');
      sheet.width = taken.width;
      sheet.height = taken.height;
      const context = sheet.getContext('2d', { willReadFrequently: true });
      if (!context) return null;
      context.drawImage(image, 0, 0);

      // What differs from the corner, which is always background.
      const { data } = context.getImageData(0, 0, taken.width, taken.height);
      let [left, top, right, bottom] = [taken.width, taken.height, 0, 0];
      for (let y = 0; y < taken.height; y += 1) {
        for (let x = 0; x < taken.width; x += 1) {
          const at = (y * taken.width + x) * 4;
          const away = [0, 1, 2].some((k) => Math.abs((data[at + k] ?? 0) - (data[k] ?? 0)) > 24);
          if (!away) continue;
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
        }
      }
      if (right <= left) return null;

      const fits = 1 - 2 * room;
      const scale = Math.min(
        (card.width * fits) / (right - left),
        (card.height * fits) / (bottom - top),
        1,
      );
      const small = document.createElement('canvas');
      small.width = card.width;
      small.height = card.height;
      const target = small.getContext('2d');
      if (!target) return null;
      target.fillStyle = `rgb(${data[0] ?? 0} ${data[1] ?? 0} ${data[2] ?? 0})`;
      target.fillRect(0, 0, card.width, card.height);
      target.imageSmoothingQuality = 'high';
      target.translate(card.width / 2, card.height / 2);
      target.scale(scale, scale);
      target.drawImage(sheet, -(left + right) / 2, -(top + bottom) / 2);
      return small.toDataURL('image/jpeg', 0.86);
    },
    [TAKEN, CARD, ROOM] as const,
  );
  if (!picture) throw new Error(`No picture of ${name}`);
  writeFileSync(path.join(OUT, `${name}.jpg`), Buffer.from(picture.split(',')[1] ?? '', 'base64'));
}

test.use({ viewport: { width: 1280, height: 860 } });

test('the models', async ({ page }) => {
  test.setTimeout(900_000);
  await openBestModel(page);
  await keep(page, 'body');
  for (const id of idsIn('models')) {
    await page.getByRole('button', { name: 'Models', exact: true }).click();
    const picker = page.getByRole('region', { name: 'Models', exact: true });
    if (id === 'model.bone-tissue') await picker.getByRole('tab', { name: 'Detailed' }).click();
    else await picker.getByRole('tab', { name: 'Male', exact: true }).click();
    await picker.locator(`[data-model="${id}"]`).click();
    if (id === 'model.bone-tissue') {
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-model', id, {
        timeout: 60_000,
      });
    }
    await keep(page, id.replace('model.', ''));
  }
});

test('the screens of the atlas', async ({ page }) => {
  test.setTimeout(900_000);
  await openBestModel(page);
  for (const id of idsIn('screens')) {
    await page.getByRole('link', { name: 'Library' }).click();
    await page.locator(`[data-card="${id}"] button`).first().click();
    await keep(page, id.replace('screen.', 'screen-'));
  }
});
