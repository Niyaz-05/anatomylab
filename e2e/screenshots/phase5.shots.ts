import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import {
  boxOf,
  drag,
  drawnAt,
  emptySpot,
  expect,
  openModel,
  type Point,
  settledPose,
  test,
} from '../support';

/**
 * Pictures of the running app for docs/PHASE_5_REPORT.md: the frame of a tool,
 * labels, cuts, the pen, a text, a sketch and an imported file. The comment
 * says which research screenshot or entry a picture is compared with. Run with
 * `pnpm screenshots phase5`; not part of `pnpm e2e`.
 */
const OUT = path.resolve('docs/screenshots/phase5');
mkdirSync(OUT, { recursive: true });

const FEMUR = 'bone.femur.left';

const save = async (page: Page, name: string): Promise<void> => {
  await settledPose(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};
async function take(page: Page, name: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('region', { name: 'Tools' }).getByRole('button', { name }).click();
  const frame = page.getByRole('region', { name, exact: true });
  await expect(frame).toBeVisible();
  await settledPose(page);
  return frame;
}
const middleOf = async (page: Page, meshId: string): Promise<Point> =>
  drawnAt(page, (await boxOf(page, [meshId])).middle);
const restPointer = async (page: Page): Promise<void> => {
  const spot = await emptySpot(page);
  await page.mouse.move(spot.x, spot.y);
};

function pictures(prefix: string): void {
  test('Labels', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await save(page, `${prefix}01-tools-panel`); // 00_19; ADD-85
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    const tool = await take(page, 'Labels');
    await save(page, `${prefix}02-labels-start`); // ADD-85, ADD-86
    for (const bone of [FEMUR, 'bone.sternum', 'bone.humerus.right']) {
      const at = await middleOf(page, bone);
      await page.mouse.click(at.x, at.y);
    }
    await tool.getByRole('button', { name: /right/i }).first().click();
    const skull = await middleOf(page, 'bone.frontal-bone');
    await page.mouse.click(skull.x, skull.y);
    await save(page, `${prefix}03-labels`); // ADD-86, ADD-90
    await tool.getByRole('button', { name: 'Done' }).click();
    await drag(page, { x: 150, y: 350 }, { x: 260, y: 350 });
    await save(page, `${prefix}04-labels-after-turning`); // ADD-91
  });

  test('Cut', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    const cut = await take(page, 'Cut');
    const at = await middleOf(page, FEMUR);
    await drag(page, { x: at.x - 60, y: at.y }, { x: at.x + 50, y: at.y - 6 });
    await save(page, `${prefix}05-cut-line`); // ADD-87
    await cut.getByRole('button', { name: /above the line/ }).click();
    await settledPose(page);
    await page.getByRole('application', { name: /^3D model/ }).focus();
    for (let i = 0; i < 20; i += 1) await page.keyboard.press('ArrowDown');
    await settledPose(page);
    const face = await middleOf(page, FEMUR);
    await page.mouse.move(face.x, face.y);
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.wheel(0, -100);
      await settledPose(page);
    }
    await restPointer(page);
    await save(page, `${prefix}06-cut-face`); // ADD-92
    await cut.getByRole('button', { name: 'Done' }).click();
    await save(page, `${prefix}07-cut-after-done`); // ADD-93
  });

  test('Cut out a loop', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    const cut = await take(page, 'Cut');
    await cut.getByRole('button', { name: 'Cut everything the line crosses' }).click();
    await cut.getByRole('button', { name: 'Cut out a loop' }).click();
    const at = await middleOf(page, 'bone.sternum');
    await page.mouse.move(at.x - 40, at.y - 35);
    await page.mouse.down();
    for (let step = 1; step <= 20; step += 1) {
      const turn = (step / 20) * 2 * Math.PI - 2.4;
      await page.mouse.move(at.x + 48 * Math.cos(turn), at.y + 42 * Math.sin(turn));
    }
    // The pen is still down, so the view does not count as at rest yet.
    await page.screenshot({ path: path.join(OUT, `${prefix}08-loop-drawn.png`) }); // ADD-92
    await page.mouse.up();
    await restPointer(page);
    await save(page, `${prefix}09-loop-cut`); // ADD-92
  });

  test('Pen', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    const pen = await take(page, 'Pen');
    const at = await middleOf(page, FEMUR);
    await drag(page, { x: at.x - 160, y: at.y - 40 }, { x: at.x - 40, y: at.y + 10 });
    await pen.getByRole('button', { name: '3D: draw on the model' }).click();
    await drag(page, { x: at.x, y: at.y - 60 }, { x: at.x, y: at.y + 60 });
    await save(page, `${prefix}10-pen`); // ADD-88
    await pen.getByRole('button', { name: /^Colour/ }).click();
    await save(page, `${prefix}11-pen-colours`); // ADD-94
  });

  test('Textbox and Sketch', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    const text = await take(page, 'Textbox');
    await text.getByRole('button', { name: 'Large heading' }).click();
    await page.keyboard.type('The thigh bone');
    await page.keyboard.press('Enter');
    await text.getByRole('button', { name: 'Plain text' }).click();
    await page.keyboard.type('Longest bone of the body.');
    await page.keyboard.press('Enter');
    await text.getByRole('button', { name: 'List with dots' }).click();
    await page.keyboard.type('Head and neck');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Shaft');
    await save(page, `${prefix}12-textbox`); // ADD-95
    await text.getByRole('button', { name: 'Done' }).click();
    const sketch = await take(page, 'Sketch');
    const pad = await page.getByRole('img', { name: /^Drawing with/ }).boundingBox();
    if (!pad) throw new Error('No pad');
    const x = pad.x + pad.width / 2;
    const y = pad.y + pad.height / 2;
    await drag(page, { x: x - 60, y: y + 20 }, { x: x + 60, y: y - 25 });
    await drag(page, { x: x - 60, y: y - 25 }, { x: x + 60, y: y + 20 });
    await save(page, `${prefix}13-sketch`); // ADD-96
    await sketch.getByRole('button', { name: 'Done' }).click();
    await save(page, `${prefix}14-text-and-sketch-after-done`); // ADD-95, ADD-96
  });

  test('Import', async ({ page }) => {
    test.setTimeout(600_000);
    await openModel(page);
    const tool = await take(page, 'Import');
    await save(page, `${prefix}15-import-start`); // our design
    // A ball of our own, so that the picture shows light and shade.
    const lines: string[] = [];
    const around = 24;
    const rows = 14;
    for (let row = 0; row <= rows; row += 1) {
      for (let i = 0; i < around; i += 1) {
        const up = (row / rows) * Math.PI;
        const turn = (i / around) * 2 * Math.PI;
        lines.push(
          `v ${Math.sin(up) * Math.cos(turn)} ${Math.cos(up)} ${-Math.sin(up) * Math.sin(turn)}`,
        );
      }
    }
    for (let row = 0; row < rows; row += 1) {
      for (let i = 0; i < around; i += 1) {
        const next = (i + 1) % around;
        const [a, b] = [row * around + i + 1, row * around + next + 1];
        lines.push(`f ${a} ${a + around} ${b + around} ${b}`);
      }
    }
    await tool.getByLabel('3D file', { exact: true }).setInputFiles({
      name: 'ball.obj',
      mimeType: 'text/plain',
      buffer: Buffer.from(lines.join('\n')),
    });
    await expect(tool.getByText('ball.obj')).toBeVisible();
    await save(page, `${prefix}16-import`); // our design
  });
}

test.describe('Phase 5 screenshots', () => {
  pictures('');
});

test.describe('Phase 5 screenshots in the window the reference was recorded in (ADD-56)', () => {
  test.use({ viewport: { width: 882, height: 693 } });
  pictures('small-');
});
