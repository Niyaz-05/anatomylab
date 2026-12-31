import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  boxOf,
  chooseQuality,
  directionOf,
  drag,
  drawnAt,
  expect,
  meshIdsOf,
  openModel,
  settledPose,
  test,
  TURN_RATE,
} from '../support';

/**
 * The pictures of the models, of the ready-made screens and of the quizzes,
 * taken from the running app itself (`pnpm pictures`): nothing in them comes
 * from anywhere else. Run it again after a change of the model, of its light or
 * of a file in content/models, content/screens or content/quizzes.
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
/** On the card of a quiz its subject stands in the faded skeleton, which needs more room. */
const ROOM_AROUND = 0.2;
/** Lighter than this (0 to 255) is only what is not faded. */
const BRIGHT = 150;

/** The test browser has no graphics chip and would get the lightest model only. */
async function openBestModel(page: Page): Promise<void> {
  await openModel(page);
  await chooseQuality(page, 'High (sharpest)');
  await page.waitForFunction(() => window.__ANATOMY_TEST__?.detailLoaded() ?? false);
}

/**
 * Keeps the picture of what is in view. The app leaves room round a structure
 * for its panels; on a card there are none, so the empty room is cut away. With
 * `amongFaded` only what is not faded is fitted into the card.
 */
async function keep(page: Page, name: string, amongFaded = false): Promise<void> {
  await settledPose(page);
  await page.waitForFunction(() => window.__ANATOMY_TEST__?.detailLoaded() ?? false);
  const picture = await page.evaluate(
    async ([taken, card, room, bright]) => {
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
          const away =
            bright === null
              ? [0, 1, 2].some((k) => Math.abs((data[at + k] ?? 0) - (data[k] ?? 0)) > 24)
              : (data[at + 1] ?? 0) > bright;
          if (!away) continue;
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
        }
      }
      if (right <= left) return null;

      const fits = 1 - 2 * room;
      const fitted = Math.min(
        (card.width * fits) / (right - left),
        (card.height * fits) / (bottom - top),
        1,
      );
      // What is faded goes on to the edges of the card: no empty room beside it.
      const cover = Math.max(card.width / taken.width, card.height / taken.height);
      const scale = bright === null ? fitted : Math.max(fitted, cover);
      const middleOf = (from: number, to: number, shown: number, all: number): number => {
        const middle = (from + to) / 2;
        const half = shown / scale / 2;
        return bright === null ? middle : Math.min(Math.max(middle, half), all - half);
      };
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
      target.drawImage(
        sheet,
        -middleOf(left, right, card.width, taken.width),
        -middleOf(top, bottom, card.height, taken.height),
      );
      return small.toDataURL('image/jpeg', 0.86);
    },
    [TAKEN, CARD, amongFaded ? ROOM_AROUND : ROOM, amongFaded ? BRIGHT : null] as const,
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

/** Finds a structure by its name, which also frames it, and presses "Fade": on, or off again. */
async function toggleFade(page: Page, name: string): Promise<void> {
  const panel = page.getByRole('region', { name: 'Search', exact: true });
  // Escape closes the search together with the selection.
  if (!(await panel.isVisible())) {
    await page.getByRole('button', { name: 'Search', exact: true }).click();
  }
  await panel.getByRole('searchbox').fill(name);
  await page.keyboard.press('Enter');
  await panel
    .getByRole('region', { name: 'Skeletal System' })
    .getByRole('button', { name })
    .first()
    .click();
  const toolbar = page.getByRole('group', { name: 'Visibility of the selection' });
  await toolbar.getByRole('button', { name: 'Fade', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(toolbar).toHaveCount(0);
  await settledPose(page);
}

/** Drags, unless there is nowhere to go: a drag of no length is a click, and that selects. */
async function dragBy(page: Page, x: number, y: number, button: 'left' | 'right'): Promise<void> {
  if (Math.hypot(x, y) < 6) return;
  const box = (await page.locator('canvas').first().boundingBox())!;
  const from = { x: box.x + (box.width - x) / 2, y: box.y + (box.height - y) / 2 };
  await drag(page, from, { x: from.x + x, y: from.y + y }, { button });
}

/**
 * Turns the model until it is seen from a direction, in degrees (see
 * `directionOf`), and moves what the picture is about to its middle.
 */
async function lookFrom(page: Page, nodeId: string, turn: number, tilt: number): Promise<void> {
  const now = directionOf(await settledPose(page));
  const round = ((now.turn - turn + 540) % 360) - 180;
  await dragBy(page, round / TURN_RATE, (now.tilt - tilt) / TURN_RATE, 'left');
  await settledPose(page);
  const { middle } = await boxOf(page, meshIdsOf(nodeId));
  const at = await drawnAt(page, middle);
  const box = (await page.locator('canvas').first().boundingBox())!;
  const { width } = page.viewportSize()!;
  // A small picture is cut round the middle of the window, not of the canvas.
  await dragBy(page, width / 2 - at.x, box.y + box.height / 2 - at.y, 'right');
}

interface QuizFile {
  cover: string;
  view: { turn?: number; tilt?: number };
}

test('the quizzes', async ({ page }) => {
  test.setTimeout(900_000);
  // Wide enough for the view to fill the whole of its picture.
  await page.setViewportSize({ width: 1500, height: 860 });
  await openBestModel(page);
  const read = (file: string): unknown => JSON.parse(readFileSync(path.resolve(file), 'utf8'));
  const { nodes } = read('content/hierarchy/skeletal.json') as {
    nodes: { id: string; name: string }[];
  };
  // What a quiz is about stands bright in the faded skeleton (INT-133).
  await toggleFade(page, 'Axial Skeleton');
  await toggleFade(page, 'Appendicular Skeleton');
  // QUIZZES=quiz.the-skull,quiz.the-hand takes these alone: each one needs most of a minute.
  const only = process.env.QUIZZES?.split(',');
  for (const id of only ?? idsIn('quizzes')) {
    const { cover, view } = read(`content/quizzes/${id.replace('quiz.', '')}.json`) as QuizFile;
    const name = nodes.find((node) => node.id === cover)?.name ?? '';
    await toggleFade(page, name);
    await lookFrom(page, cover, view.turn ?? 0, view.tilt ?? 90);
    await keep(page, id.replace('quiz.', 'quiz-'), true);
    await toggleFade(page, name);
  }
});
