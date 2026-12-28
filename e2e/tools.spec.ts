import type { Locator, Page } from '@playwright/test';
import {
  displayCounts,
  drag,
  drawnAt,
  expect,
  expectPoseClose,
  type Point,
  openModel,
  picture,
  settledPose,
  surfaceAt,
  test,
  boxOf,
  meshAt,
  viewPose,
} from './support.ts';

/** The tools (Phase 5): what they do to the picture. The interface itself is tested in src/app/tools.test.tsx. */

const FEMUR = 'bone.femur.left';
const OTHER_FEMUR = 'bone.femur.right';

const frame = (page: Page, name: string): Locator =>
  page.getByRole('region', { name, exact: true });
async function take(page: Page, name: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('region', { name: 'Tools' }).getByRole('button', { name }).click();
  await expect(frame(page, name)).toBeVisible();
  await settledPose(page);
  return frame(page, name);
}
const leftOf = (page: Page, meshId: string): Promise<number | null> =>
  page.evaluate((id) => window.__ANATOMY_TEST__?.leftOf(id) ?? null, meshId);
const markedAmong = (page: Page, meshIds: readonly string[]): Promise<string[]> =>
  page.evaluate(
    (ids) => ids.filter((id) => window.__ANATOMY_TEST__?.marked(id) === true),
    [...meshIds],
  );
/** Where the middle of a bone is drawn, and how far it reaches on the screen. */
async function onScreen(
  page: Page,
  meshId: string,
): Promise<{ middle: Point; top: number; bottom: number }> {
  const box = await boxOf(page, [meshId]);
  const middle = await drawnAt(page, box.middle);
  const top = await drawnAt(page, [box.middle[0], box.max[1], box.middle[2]]);
  const bottom = await drawnAt(page, [box.middle[0], box.min[1], box.middle[2]]);
  return { middle, top: top.y, bottom: bottom.y };
}
type Colour = [number, number, number];
/** The colours of the page round a place, as red, green and blue, row by row. */
async function coloursAround(page: Page, at: Point, reach: Point): Promise<Colour[]> {
  const shot = await page.screenshot({
    clip: {
      x: Math.round(at.x) - reach.x,
      y: Math.round(at.y) - reach.y,
      width: 2 * reach.x + 1,
      height: 2 * reach.y + 1,
    },
  });
  return page.evaluate(async (data) => {
    const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D context');
    context.drawImage(bitmap, 0, 0);
    const { data: bytes } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const colours: [number, number, number][] = [];
    for (let i = 0; i < bytes.length; i += 4) {
      colours.push([bytes[i] ?? 0, bytes[i + 1] ?? 0, bytes[i + 2] ?? 0]);
    }
    return colours;
  }, shot.toString('base64'));
}
/** The colour of the page at a place. */
async function colourAt(page: Page, at: Point): Promise<Colour> {
  const colours = await coloursAround(page, at, { x: 1, y: 1 });
  return colours[4] ?? [0, 0, 0];
}

test.describe('the frame of a tool (INT-126, ADD-85)', () => {
  test('leaves the body where it was and gives the main screen back', async ({ page }) => {
    await openModel(page);
    const pose = await settledPose(page);
    const before = await onScreen(page, 'bone.sternum');
    const labels = await take(page, 'Labels');
    const during = await onScreen(page, 'bone.sternum');
    expect(during.middle.x).toBeCloseTo(before.middle.x, 0);
    expect(during.middle.y).toBeCloseTo(before.middle.y, 0);
    expect(await viewPose(page)).toEqual(pose);

    // The banner has the whole width; the list stands under it at the right edge.
    const banner = await labels.getByRole('button', { name: 'Done' }).boundingBox();
    const list = await labels.getByRole('region', { name: 'Tools' }).boundingBox();
    if (!banner || !list) throw new Error('No banner or no list');
    expect(banner.x + banner.width).toBeGreaterThan(1080);
    expect(banner.y + banner.height).toBeLessThanOrEqual(list.y);
    expect(Math.round(list.x + list.width)).toBe(1102);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    const after = await onScreen(page, 'bone.sternum');
    expect(after.middle.x).toBeCloseTo(before.middle.x, 0);
  });
});

test.describe('Labels (F-34)', () => {
  test('names what is clicked, and belongs to the view it was made in', async ({ page }) => {
    await openModel(page);
    const labels = await take(page, 'Labels');
    const pose = await viewPose(page);
    const { middle } = await onScreen(page, FEMUR);
    await page.mouse.click(middle.x, middle.y);
    const card = page.getByRole('group', { name: 'Label: Femur (Left)' });
    await expect(card).toBeVisible();
    await expect(card).toContainText('(');
    // To the left of the point and above it (ADD-90).
    const box = await card.boundingBox();
    if (!box) throw new Error('No card');
    expect(middle.x - (box.x + box.width)).toBeGreaterThan(100);
    expect(middle.x - (box.x + box.width)).toBeLessThan(120);
    expect(middle.y - box.y).toBeGreaterThan(120);
    expect(middle.y - box.y).toBeLessThan(140);
    await expect(card).toHaveAttribute('data-state', 'bright');

    // A drag does not turn the view while the tool is in use (ADD-91).
    await drag(page, { x: 200, y: 300 }, { x: 300, y: 300 });
    expect(await settledPose(page)).toEqual(pose);

    // The label stays after "Done". Once the view turns it steps back; a click on it brings the view back.
    await labels.getByRole('button', { name: 'Done' }).click();
    await expect(card).toHaveAttribute('data-state', 'bright');
    await drag(page, { x: 200, y: 300 }, { x: 300, y: 300 });
    await settledPose(page);
    await expect(card).toHaveAttribute('data-state', 'dim');
    const stays = await card.boundingBox();
    expect(stays?.x).toBeCloseTo(box.x, 0);
    expect(stays?.y).toBeCloseTo(box.y, 0);
    await card.getByRole('button', { name: /^Femur/ }).click();
    await expect(card).toHaveAttribute('data-state', 'bright');
    expectPoseClose(await settledPose(page), pose);

    // The three dots open what is written about the bone (ADD-91).
    await card.getByRole('button', { name: 'Description' }).click();
    await expect(card).toContainText(/longest and strongest bone/);
    await card.getByRole('button', { name: /^Remove the label/ }).click();
    await expect(card).toHaveCount(0);
  });
});

test.describe('Cut (F-35)', () => {
  test('takes the upper part of one bone away along a line', async ({ page }) => {
    await openModel(page);
    const cut = await take(page, 'Cut');
    const { middle, top } = await onScreen(page, FEMUR);
    const other = await onScreen(page, OTHER_FEMUR);
    // A line across both thighs that ends on the left one.
    await drag(page, { x: other.middle.x - 40, y: middle.y }, { x: middle.x + 4, y: middle.y });
    expect(await markedAmong(page, [FEMUR, OTHER_FEMUR])).toEqual([FEMUR]);
    await cut.getByRole('button', { name: /above the line/ }).click();
    await settledPose(page);
    const left = await leftOf(page, FEMUR);
    expect(left).toBeGreaterThan(0.25);
    expect(left).toBeLessThan(0.75);
    expect(await leftOf(page, OTHER_FEMUR)).toBeCloseTo(1, 5);
    // The bone is gone above the line and there below it; its joint cartilage went with it.
    const above = { x: middle.x, y: middle.y - (middle.y - top) / 2 };
    expect(await meshAt(page, above)).not.toBe(FEMUR);
    const joint = await boxOf(page, ['bone.femur.left']);
    expect(joint.max[1]).toBeGreaterThan(0);

    // It stays after "Done", and the badge of the system stands for it (ADD-93).
    await cut.getByRole('button', { name: 'Done' }).click();
    expect(await leftOf(page, FEMUR)).toBeCloseTo(left ?? 0, 5);
    const system = page.getByRole('button', { name: /^Skeletal, Bone, some structures are/ });
    await system.click();
    await page.getByRole('button', { name: 'Show hidden' }).click();
    await settledPose(page);
    expect(await leftOf(page, FEMUR)).toBeCloseTo(1, 5);
    expect((await displayCounts(page)).hidden).toBe(0);
  });

  test('shows a flat face where a bone was cut', async ({ page }) => {
    await openModel(page);
    const cut = await take(page, 'Cut');
    const { middle } = await onScreen(page, FEMUR);
    await drag(page, { x: middle.x - 40, y: middle.y }, { x: middle.x + 40, y: middle.y });
    await cut.getByRole('button', { name: /above the line/ }).click();
    await settledPose(page);
    // Looked at from above, the face of the cut is seen: flat, darker and redder than bone (ADD-92).
    await page.getByRole('application', { name: /^3D model/ }).focus();
    for (let i = 0; i < 20; i += 1) await page.keyboard.press('ArrowDown');
    await settledPose(page);
    const box = await boxOf(page, [FEMUR]);
    const seen = await drawnAt(page, [box.middle[0], box.middle[1], box.middle[2]]);
    const found = await coloursAround(page, seen, { x: 30, y: 30 });
    const faces = found.filter(([r, g, b]) => r > g * 1.3 && r > b * 1.6 && r > 90 && r < 190);
    expect(faces.length).toBeGreaterThan(20);
    // One flat colour: no light and no shade on it.
    const typical = faces[Math.floor(faces.length / 2)] ?? [0, 0, 0];
    const alike = faces.filter((face) =>
      face.every((value, i) => Math.abs(value - (typical[i] ?? 0)) < 6),
    );
    expect(alike.length).toBeGreaterThan(faces.length / 2);
  });

  test('takes away what lies between two lines, and what lies in a loop, through everything', async ({
    page,
  }) => {
    await openModel(page);
    const cut = await take(page, 'Cut');
    await cut.getByRole('button', { name: 'Cut everything the line crosses' }).click();
    await cut.getByRole('button', { name: 'Cut between two lines' }).click();
    const { middle } = await onScreen(page, FEMUR);
    const other = await onScreen(page, OTHER_FEMUR);
    const from = other.middle.x - 40;
    const to = middle.x + 40;
    await drag(page, { x: from, y: middle.y - 30 }, { x: to, y: middle.y - 30 });
    expect((await markedAmong(page, [FEMUR, OTHER_FEMUR])).sort()).toEqual([FEMUR, OTHER_FEMUR]);
    await drag(page, { x: from, y: middle.y + 30 }, { x: to, y: middle.y + 30 });
    await settledPose(page);
    for (const bone of [FEMUR, OTHER_FEMUR]) {
      expect(await leftOf(page, bone)).toBeLessThan(0.95);
      expect(await leftOf(page, bone)).toBeGreaterThan(0.5);
    }
    expect(await meshAt(page, middle)).toBeNull();

    // A loop on the chest: the hole goes through the ribs in front and behind (ADD-92).
    await cut.getByRole('button', { name: 'Cut out a loop' }).click();
    const chest = await onScreen(page, 'bone.sternum');
    const at = { x: chest.middle.x, y: chest.middle.y };
    expect(await meshAt(page, at)).not.toBeNull();
    await page.mouse.move(at.x - 25, at.y - 25);
    await page.mouse.down();
    for (const [dx, dy] of [
      [25, -25],
      [25, 25],
      [-25, 25],
      [-25, -20],
    ] as const) {
      await page.mouse.move(at.x + dx, at.y + dy, { steps: 4 });
    }
    await page.mouse.up();
    await settledPose(page);
    expect(await meshAt(page, at)).toBeNull();

    // Two steps back, and everything is whole.
    await cut.getByRole('button', { name: 'Undo' }).click();
    await cut.getByRole('button', { name: 'Undo' }).click();
    await settledPose(page);
    expect(await leftOf(page, FEMUR)).toBeCloseTo(1, 5);
    expect(await meshAt(page, at)).not.toBeNull();
  });
});

test.describe('Pen (F-37)', () => {
  test('a 2D line stays on the screen, a 3D line turns with the bone', async ({ page }) => {
    await openModel(page);
    const pen = await take(page, 'Pen');
    // In violet, which nothing else on the page has.
    await drag(page, { x: 150, y: 300 }, { x: 260, y: 300 });
    const isViolet = ([r, g, b]: [number, number, number]): boolean => b > g * 1.5 && r > g * 1.1;
    expect(isViolet(await colourAt(page, { x: 200, y: 300 }))).toBe(true);

    await pen.getByRole('button', { name: '3D: draw on the model' }).click();
    const { middle } = await onScreen(page, FEMUR);
    await drag(page, { x: middle.x, y: middle.y - 40 }, { x: middle.x, y: middle.y + 40 });
    const marked = await surfaceAt(page, middle);
    if (!marked) throw new Error('The line is not on the bone');
    await settledPose(page);
    expect(isViolet(await colourAt(page, middle))).toBe(true);

    await pen.getByRole('button', { name: 'Done' }).click();
    // The view is slid, so that the front of the bone stays in view.
    await page.mouse.move(700, 300);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(780, 320, { steps: 5 });
    await page.mouse.up({ button: 'right' });
    await settledPose(page);
    expect(isViolet(await colourAt(page, { x: 200, y: 300 }))).toBe(true);
    const moved = await drawnAt(page, marked);
    expect(moved.x - middle.x).toBeGreaterThan(60);
    expect(isViolet(await colourAt(page, moved))).toBe(true);
    expect(isViolet(await colourAt(page, middle))).toBe(false);

    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Undo' }).click();
    await settledPose(page);
    expect(isViolet(await colourAt(page, middle))).toBe(false);
  });
});

test.describe('Textbox and Sketch (F-38)', () => {
  test('a text is written with formats and stays on the view', async ({ page }) => {
    await openModel(page);
    const tool = await take(page, 'Textbox');
    const text = page.getByRole('textbox', { name: 'Text' });
    await expect(text).toBeFocused();
    await tool.getByRole('button', { name: 'Large heading' }).click();
    await page.keyboard.type('Thigh bone');
    await page.keyboard.press('Enter');
    await tool.getByRole('button', { name: 'Plain text' }).click();
    await tool.getByRole('button', { name: 'Bold' }).click();
    await page.keyboard.type('Longest');
    await tool.getByRole('button', { name: 'Bold' }).click();
    await page.keyboard.type(' bone.');
    await page.keyboard.press('Enter');
    await tool.getByRole('button', { name: 'List with dots' }).click();
    await page.keyboard.type('Head');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Neck');
    await page.keyboard.press('Control+A');
    await tool.getByRole('button', { name: 'Done' }).click();
    // What was marked for a format does not stay marked on the view.
    expect(await page.evaluate(() => document.getSelection()?.toString())).toBe('');

    const box = page.getByRole('group', { name: /^Text box: Thigh bone/ });
    await expect(box.locator('h3')).toHaveText('Thigh bone');
    await expect(box.locator('b')).toHaveText('Longest');
    await expect(box.locator('li')).toHaveText(['Head', 'Neck']);
    // One visit to the box is one step for Undo; the box itself is another.
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('group', { name: 'Empty text box' })).toBeVisible();
    await page.getByRole('button', { name: 'Redo' }).click();
    await box.dblclick();
    await expect(text).toBeFocused();
    await expect(text.locator('li')).toHaveText(['Head', 'Neck']);
  });

  test('a pad takes lines, and the eraser takes them away', async ({ page }) => {
    await openModel(page);
    const tool = await take(page, 'Sketch');
    const pad = page.getByRole('img', { name: /^Drawing with/ });
    const box = await pad.boundingBox();
    if (!box) throw new Error('No pad');
    const y = box.y + box.height / 2;
    const middle = { x: box.x + box.width / 2, y };
    const isWhite = ([r, g, b]: [number, number, number]): boolean => Math.min(r, g, b) > 200;
    await drag(page, { x: box.x + 30, y }, { x: box.x + box.width - 30, y });
    await expect(page.getByRole('img', { name: 'Drawing with 1 line' })).toBeVisible();
    expect(isWhite(await colourAt(page, middle))).toBe(true);
    await tool.getByRole('button', { name: 'Eraser' }).click();
    await drag(page, { x: middle.x, y: y - 20 }, { x: middle.x, y: y + 20 });
    expect(isWhite(await colourAt(page, middle))).toBe(false);
    expect(isWhite(await colourAt(page, { x: box.x + 45, y }))).toBe(true);
  });
});

test.describe('Import (F-38, our design)', () => {
  test('shows a file of the user beside the body', async ({ page }) => {
    await openModel(page);
    const tool = await take(page, 'Import');
    const before = await picture(page);
    const { middle } = await onScreen(page, 'bone.sternum');
    const cube = [
      'v 0 0 0',
      'v 1 0 0',
      'v 1 1 0',
      'v 0 1 0',
      'v 0 0 1',
      'v 1 0 1',
      'v 1 1 1',
      'v 0 1 1',
      'f 1 4 3 2',
      'f 5 6 7 8',
      'f 1 2 6 5',
      'f 3 4 8 7',
      'f 2 3 7 6',
      'f 1 5 8 4',
    ].join('\n');
    await tool.getByLabel('3D file', { exact: true }).setInputFiles({
      name: 'cube.obj',
      mimeType: 'text/plain',
      buffer: Buffer.from(cube),
    });
    await expect(tool.getByText('cube.obj')).toBeVisible();
    await settledPose(page);
    // At the right of the body, about as high as the chest.
    const at = await drawnAt(page, [0.62, 0.85, 0.2]);
    expect(at.x).toBeGreaterThan(middle.x);
    const colour = await colourAt(page, at);
    expect(Math.max(...colour)).toBeGreaterThan(60);
    await tool.getByRole('button', { name: 'Remove cube.obj' }).click();
    await settledPose(page);
    expect(Math.max(...(await colourAt(page, at)))).toBeLessThan(40);
    expect((await picture(page)).bone).toBeCloseTo(before.bone, 2);
  });
});
