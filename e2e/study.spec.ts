import type { Locator, Page } from '@playwright/test';
import {
  ALL_MESH_IDS,
  boxOf,
  clickRow,
  directionOf,
  displayCounts,
  displayOf,
  drag,
  drawnAt,
  expect,
  expectPoseClose,
  meshIdsOf,
  openModel,
  openTree,
  picture,
  settledPose,
  test,
  treeRow as row,
  turnBetween,
  viewCanvas,
} from './support.ts';

/** Every mesh of the model. */
const TOTAL = ALL_MESH_IDS.length;
/** The window of the tests, and the column a study mode puts at its left: 28 % of the width (ADD-79). */
const WINDOW = { width: 1102, height: 866 };
const COLUMN = Math.round(WINDOW.width * 0.28);

const LEFT_FOREARM = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Upper Limb (Left)',
  'Bones of Free Part of Upper Limb (Left)',
  'Bones of Arm & Forearm (Left)',
];
const NEUROCRANIUM = [
  'Skeletal System',
  'Axial Skeleton',
  'Bones of Head',
  'Bones of Cranium',
  'Bones of Neurocranium',
];
const LEFT_HAND = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Upper Limb (Left)',
  'Bones of Free Part of Upper Limb (Left)',
  'Bones of Hand (Left)',
];

const THORAX = ['Skeletal System', 'Axial Skeleton', 'Bones of Thorax'];
const LEFT_LEG = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Lower Limb (Left)',
  'Bones of Free Part of Lower Limb (Left)',
  'Bones of Thigh & Leg (Left)',
];

/** The radius with its joint surfaces: what Isolate shows for the bone (ADD-76). */
const RADIUS = meshIdsOf('group.radius.left');
const CARPALS = meshIdsOf('group.carpal-bones.left');

const stageKey = (page: Page): Promise<string | null> =>
  page.evaluate(() => window.__ANATOMY_TEST__?.stage() ?? null);
/** The meshes among `meshIds` that are drawn in the colour of the selection. */
const markedAmong = (page: Page, meshIds: readonly string[]): Promise<string[]> =>
  page.evaluate(
    (ids) => ids.filter((id) => window.__ANATOMY_TEST__?.marked(id) === true),
    [...meshIds],
  );
const isolateTab = (page: Page): Locator => page.getByRole('tab', { name: 'Isolate' });
const isolateMode = (page: Page, name: string): Locator =>
  page.getByRole('region', { name: `Isolate Mode: ${name}` });
const views = (page: Page): Locator => page.getByRole('group', { name: 'Views' });
const preset = (page: Page, name: string): Locator =>
  views(page).getByRole('button', { name, exact: true });

/** A tab of the selection sheet, opened: the list it shows. */
async function openList(page: Page, tab: string, bone: string): Promise<Locator> {
  await page.getByRole('tab', { name: tab, exact: true }).click();
  const list = page.getByRole('list', { name: `${tab} of ${bone}` });
  await expect(list).toBeVisible();
  return list;
}
const viewer = (page: Page, title: string): Locator => page.getByRole('region', { name: title });
/** What is painted on the model, and how much of a mesh carries a tint. */
const paintKey = (page: Page): Promise<string | null> =>
  page.evaluate(() => window.__ANATOMY_TEST__?.paint() ?? null);
const tintedShare = (page: Page, meshId: string): Promise<number | null> =>
  page.evaluate((id) => window.__ANATOMY_TEST__?.tintedShare(id) ?? null, meshId);

/** How much of a small picture is drawn: the share of its pixels that are not clear. */
function drawnShare(canvas: Locator): Promise<number> {
  return canvas.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement) || element.width === 0) return 0;
    const context = element.getContext('2d');
    if (!context) return 0;
    const { data } = context.getImageData(0, 0, element.width, element.height);
    let drawn = 0;
    for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) drawn += 1;
    return drawn / (element.width * element.height);
  });
}

/** Where the middle of what a mode leaves free lies, as a place of the page. */
const freeMiddle = (column: number) => ({
  x: column + (WINDOW.width - column) / 2,
  y: WINDOW.height / 2,
});

test.describe('Isolate Mode (F-15)', () => {
  test('shows a bone by itself from the front, turns it, and gives the main view back', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, [...LEFT_FOREARM, 'Radius (Left)']);
    // The bone row inside the group of the same name.
    await clickRow(row(tree, 'Radius (Left)').nth(1));
    const before = await settledPose(page);

    await isolateTab(page).click();
    await expect(isolateMode(page, 'Radius (Left)')).toBeVisible();
    const opened = await settledPose(page);
    expect(await stageKey(page)).toBe('isolate:bone.radius.left');
    // The bone and its joint surfaces, and nothing else (ADD-76).
    expect(await displayCounts(page)).toEqual({
      visible: RADIUS.length,
      faded: 0,
      hidden: TOTAL - RADIUS.length,
    });
    // From the front and level, whatever the view was before (ADD-75).
    const from = directionOf(opened);
    expect(turnBetween(from.turn, 0)).toBeLessThan(0.5);
    expect(Math.abs(from.tilt - 90)).toBeLessThan(0.5);
    // In the middle of what the column leaves free.
    const box = await boxOf(page, RADIUS);
    const middle = await drawnAt(page, box.middle);
    expect(Math.abs(middle.x - freeMiddle(COLUMN).x)).toBeLessThan(3);
    expect(Math.abs(middle.y - freeMiddle(COLUMN).y)).toBeLessThan(3);
    // The bone keeps the colour of the selection, its joint surfaces their own:
    // more is shown than was selected.
    expect(await markedAmong(page, RADIUS)).toEqual(['bone.radius.left']);
    const marked = await picture(page);
    expect(marked.selection).toBeGreaterThan(0.01);
    expect(marked.selection).toBeGreaterThan(marked.bone * 3);

    // Six views, none marked, each with a picture of the bone from that side (ADD-109).
    const sides = ['Anterior', 'Lateral', 'Posterior', 'Medial', 'Inferior', 'Superior'];
    await expect(views(page).getByRole('button')).toHaveText(sides);
    for (const name of sides) {
      await expect(preset(page, name)).toHaveAttribute('aria-pressed', 'false');
    }
    const pictures = views(page).getByTestId('thumbnail');
    await expect(pictures).toHaveCount(6);
    for (const index of sides.keys()) {
      await expect
        .poll(() => drawnShare(pictures.nth(index)), { message: `picture ${index} is drawn` })
        .toBeGreaterThan(0.01);
    }

    // A preset turns the bone there and is marked (ADD-75).
    await preset(page, 'Posterior').click();
    const behind = directionOf(await settledPose(page));
    expect(turnBetween(behind.turn, 180)).toBeLessThan(0.5);
    await expect(preset(page, 'Posterior')).toHaveAttribute('aria-pressed', 'true');
    await preset(page, 'Lateral').click();
    // The left of the body is the outer side of a left bone.
    expect(turnBetween(directionOf(await settledPose(page)).turn, 90)).toBeLessThan(0.5);

    // Once the user turns the view, it is no preset any more (our design).
    const canvas = await viewCanvas(page).boundingBox();
    if (!canvas) throw new Error('No canvas');
    const start = { x: canvas.x + canvas.width * 0.7, y: canvas.y + canvas.height * 0.8 };
    await drag(page, start, { x: start.x + 80, y: start.y });
    await settledPose(page);
    await expect(preset(page, 'Lateral')).toHaveAttribute('aria-pressed', 'false');

    // The cross: the main view as it was, the bone still selected (ADD-77).
    await page.getByRole('button', { name: 'Close Isolate Mode' }).click();
    await expect(isolateMode(page, 'Radius (Left)')).toBeHidden();
    expectPoseClose(await settledPose(page), before);
    expect(await stageKey(page)).toBeNull();
    expect(await displayCounts(page)).toEqual({ visible: TOTAL, faded: 0, hidden: 0 });
    await expect(page.getByRole('heading', { name: 'Radius (Left)' })).toBeVisible();
    await expect(isolateTab(page)).toBeFocused();
    // Nothing of the mode is a step for Undo: one press takes the selection back.
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(isolateTab(page)).toBeHidden();
  });

  test('shows a bone of the midline in its own colour, from six sides', async ({ page }) => {
    await openModel(page);
    const tree = await openTree(page, NEUROCRANIUM);
    await clickRow(row(tree, 'Frontal Bone'));
    await settledPose(page);
    await isolateTab(page).click();
    await expect(isolateMode(page, 'Frontal Bone')).toBeVisible();
    await settledPose(page);
    expect(await displayCounts(page)).toEqual({ visible: 1, faded: 0, hidden: TOTAL - 1 });
    // Nothing else is shown, so nothing has to be told apart: its own colour (`06_21`).
    expect(await markedAmong(page, ['bone.frontal-bone'])).toEqual([]);
    const plain = await picture(page);
    expect(plain.bone).toBeGreaterThan(0.02);
    expect(plain.selection).toBeLessThan(0.001);

    await expect(views(page).getByRole('button')).toHaveText([
      'Anterior',
      'L.Lateral',
      'Posterior',
      'R.Lateral',
      'Inferior',
      'Superior',
    ]);
    await preset(page, 'L.Lateral').click();
    expect(turnBetween(directionOf(await settledPose(page)).turn, 90)).toBeLessThan(0.5);

    // From above the eye looks down, and the front of the bone is at the top of the picture.
    await preset(page, 'Superior').scrollIntoViewIfNeeded();
    await preset(page, 'Superior').click();
    const above = await settledPose(page);
    expect(directionOf(above).tilt).toBeLessThan(1);
    const box = await boxOf(page, ['bone.frontal-bone']);
    const front = await drawnAt(page, [box.middle[0], box.middle[1], box.max[2]]);
    const back = await drawnAt(page, [box.middle[0], box.middle[1], box.min[2]]);
    expect(front.y).toBeLessThan(back.y - 20);
  });

  test('draws the pictures of the smallest bones, and fits them to the window', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, []);
    await page.getByRole('searchbox', { name: 'Search this model' }).fill('stapes');
    await clickRow(tree.getByRole('treeitem', { name: /^Stapes \(Left\)/ }).first());
    await settledPose(page);
    await isolateTab(page).click();
    await expect(isolateMode(page, 'Stapes (Left)')).toBeVisible();
    const opened = await settledPose(page);
    // Three millimetres of bone: the eye of the small picture stands a few
    // millimetres away from it, nearer than the view itself ever draws.
    const pictures = views(page).getByTestId('thumbnail');
    for (const index of [0, 1, 2]) {
      await expect.poll(() => drawnShare(pictures.nth(index))).toBeGreaterThan(0.02);
    }

    // A lower window: the bone is fitted to it again, as long as nobody has turned it.
    const height = async (): Promise<number> => {
      const box = await boxOf(page, ['bone.stapes.left']);
      const top = await drawnAt(page, [box.middle[0], box.max[1], box.middle[2]]);
      const bottom = await drawnAt(page, [box.middle[0], box.min[1], box.middle[2]]);
      return bottom.y - top.y;
    };
    const share = (await height()) / WINDOW.height;
    await page.setViewportSize({ width: 560, height: WINDOW.height });
    await expect
      .poll(async () => (await height()) / WINDOW.height, { message: 'the bone is made smaller' })
      .toBeLessThan(share * 0.9);
    await page.setViewportSize(WINDOW);
    await expect
      .poll(async () => (await height()) / WINDOW.height, { message: 'and as large as before' })
      .toBeGreaterThan(share * 0.98);
    expectPoseClose(await settledPose(page), opened);
  });

  test('shows a group in its own colours, and only the picture when it is enlarged', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, LEFT_HAND);
    await clickRow(row(tree, 'Carpal Bones (Left)'));
    await settledPose(page);
    await isolateTab(page).click();
    await expect(isolateMode(page, 'Carpal Bones (Left)')).toBeVisible();
    await settledPose(page);
    expect(await displayCounts(page)).toEqual({
      visible: CARPALS.length,
      faded: 0,
      hidden: TOTAL - CARPALS.length,
    });
    // A whole group stands in its own colours (`09_03`).
    expect(await markedAmong(page, CARPALS)).toEqual([]);
    expect((await picture(page)).bone).toBeGreaterThan(0.005);
    await expect(views(page).getByRole('button')).toHaveText(['Anterior', 'Lateral', 'Posterior']);
    // What is written about the group stands beside it.
    await expect(isolateMode(page, 'Carpal Bones (Left)')).toContainText(
      'eight small bones of the wrist',
    );

    const box = await boxOf(page, CARPALS);
    const withColumn = await drawnAt(page, box.middle);
    expect(Math.abs(withColumn.x - freeMiddle(COLUMN).x)).toBeLessThan(3);

    // Enlarged, the column is away and the bones stand in the middle of the window (`08_07`).
    await page.getByRole('button', { name: 'Enlarge the picture' }).click();
    await expect(views(page)).toBeHidden();
    await settledPose(page);
    const enlarged = await drawnAt(page, box.middle);
    expect(Math.abs(enlarged.x - freeMiddle(0).x)).toBeLessThan(3);

    // Escape: the column again, then out of the mode with the group still selected (our design).
    await page.keyboard.press('Escape');
    await expect(views(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(isolateMode(page, 'Carpal Bones (Left)')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Carpal Bones (Left)' })).toBeVisible();
    await settledPose(page);
    expect(await displayCounts(page)).toEqual({ visible: TOTAL, faded: 0, hidden: 0 });
  });
});

test.describe('The lists of a bone and their viewer (F-16 to F-20)', () => {
  test('shows the parts of a bone in tints, the chosen one in the colour of the selection', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, THORAX);
    await clickRow(row(tree, 'Sternum'));
    const before = await settledPose(page);
    const list = await openList(page, 'Parts', 'Sternum');
    // Every row has a small picture of the bone with its part marked (`08_03`).
    const pictures = list.getByTestId('thumbnail');
    await expect(pictures).toHaveCount(3);
    for (const index of [0, 1, 2]) {
      await expect.poll(() => drawnShare(pictures.nth(index))).toBeGreaterThan(0.02);
    }

    await list.getByRole('button', { name: 'Manubrium of Sternum' }).click();
    await expect(viewer(page, 'Parts: Sternum')).toBeVisible();
    const opened = await settledPose(page);
    expect(await stageKey(page)).toBe('regions:bone.sternum:parts');
    expect(await displayCounts(page)).toEqual({ visible: 1, faded: 0, hidden: TOTAL - 1 });
    expect(turnBetween(directionOf(opened).turn, 0)).toBeLessThan(0.5);
    // The parts divide the bone between them: every corner of it carries a tint.
    expect(await tintedShare(page, 'bone.sternum')).toBe(1);
    const manubrium = await picture(page);
    expect(manubrium.selection).toBeGreaterThan(0.003);

    // The body is the largest part: more of the picture has the colour of the selection now.
    // The view stays where it was (D-70).
    const cards = viewer(page, 'Parts: Sternum').getByRole('list', { name: 'Parts of Sternum' });
    await cards.getByRole('button', { name: 'Body of Sternum' }).click();
    await expect.poll(() => paintKey(page)).toBe('bone.sternum:parts:part.sternum.body');
    expectPoseClose(await settledPose(page), opened);
    expect((await picture(page)).selection).toBeGreaterThan(manubrium.selection * 1.5);

    // The cross: the main view as it was, nothing painted, the last part framed in the list.
    await page.getByRole('button', { name: 'Close Parts' }).click();
    const last = list.getByRole('button', { name: 'Body of Sternum' });
    await expect(last).toBeFocused();
    await expect(last).toHaveAttribute('data-recent', 'true');
    expectPoseClose(await settledPose(page), before);
    expect(await paintKey(page)).toBeNull();
    expect(await tintedShare(page, 'bone.sternum')).toBeNull();
    expect(await displayCounts(page)).toEqual({ visible: TOTAL, faded: 0, hidden: 0 });
  });

  test('marks landmarks on a bone in its own colour, and the chosen one on top', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, [...LEFT_FOREARM, 'Humerus (Left)']);
    await clickRow(row(tree, 'Humerus (Left)').nth(1));
    await settledPose(page);
    const list = await openList(page, 'Landmarks', 'Humerus (Left)');
    await list.getByRole('button', { name: 'Medial Epicondyle' }).click();
    await expect(viewer(page, 'Landmarks: Humerus (Left)')).toBeVisible();
    await settledPose(page);
    // Only the landmarks are tinted; the bone keeps its colour (`14_19`).
    const share = await tintedShare(page, 'bone.humerus.left');
    expect(share).toBeGreaterThan(0.01);
    expect(share).toBeLessThan(0.5);
    const drawn = await picture(page);
    expect(drawn.bone).toBeGreaterThan(0.01);
    // The joint surface of the elbow is one of the landmarks and has no paint on it.
    const TROCHLEA = 'feature.humerus.trochlea.left';
    expect(await displayOf(page, TROCHLEA)).toBe('visible');
    expect(await tintedShare(page, TROCHLEA)).toBeNull();

    // The hollow above it reaches under it: once chosen, it is painted on it as well.
    await viewer(page, 'Landmarks: Humerus (Left)')
      .getByRole('button', { name: 'Olecranon Fossa' })
      .click();
    await expect.poll(() => tintedShare(page, TROCHLEA)).toBe(1);

    // What is written about it stands behind the second tab.
    await page.getByRole('tab', { name: 'Description' }).click();
    await expect(page.getByRole('tabpanel')).toContainText('takes the tip of the ulna');
    await page.keyboard.press('Escape');
    await expect(viewer(page, 'Landmarks: Humerus (Left)')).toBeHidden();
    await settledPose(page);
    expect(await tintedShare(page, TROCHLEA)).toBeNull();
  });

  test('marks the sutures and the measuring points of the skull', async ({ page }) => {
    await openModel(page);
    const tree = await openTree(page, NEUROCRANIUM);
    await clickRow(row(tree, 'Parietal Bone (Left)'));
    await settledPose(page);
    const sutures = await openList(page, 'Sutures', 'Parietal Bone (Left)');
    await sutures.getByRole('button', { name: 'Coronal Suture (Parietal Part)' }).click();
    await expect(viewer(page, 'Sutures: Parietal Bone (Left)')).toBeVisible();
    await settledPose(page);
    expect((await picture(page)).selection).toBeGreaterThan(0.002);
    await page.getByRole('button', { name: 'Close Sutures' }).click();

    const points = await openList(page, 'Craniometrics', 'Parietal Bone (Left)');
    await points.getByRole('button', { name: 'Bregma (Parietal Part)' }).click();
    await expect(viewer(page, 'Craniometrics: Parietal Bone (Left)')).toBeVisible();
    await settledPose(page);
    // Four small patches on the bone; nearly all of it stays plain (ADD-110).
    const share = await tintedShare(page, 'bone.parietal-bone.left');
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(0.2);
  });
});

test.describe('Slices Mode (F-21)', () => {
  test('cuts the model through a bone, and Back gives the list and the view back', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, [...LEFT_LEG, 'Tibia (Left)']);
    await clickRow(row(tree, 'Tibia (Left)').nth(1));
    const before = await settledPose(page);
    const list = await openList(page, 'Slices', 'Tibia (Left)');
    await expect(list.getByRole('button')).toHaveCount(7);
    await expect.poll(() => drawnShare(list.getByTestId('section').first())).toBeGreaterThan(0.05);
    await list.getByRole('button', { name: 'Slice 2' }).click();

    const mode = viewer(page, 'Slices Mode: Tibia (Left)');
    await expect(mode).toBeVisible();
    // The cut shows this leg and not the other one.
    const cut = mode.getByRole('img');
    await expect(cut).toHaveAccessibleName(
      /slice 2 of 7.*Tibia \(Left\) is marked.*Fibula \(Left\)/,
    );
    await expect(cut).not.toHaveAccessibleName(/Right/);
    const shapes = await cutColours(cut);
    // The shin bone takes more of the cut than the calf bone, and lies in front of it, to its left.
    expect(shapes.marked.share).toBeGreaterThan(shapes.bone.share * 2);
    expect(shapes.bone.share).toBeGreaterThan(0.005);
    expect(shapes.marked.x).toBeLessThan(shapes.bone.x);
    expect(shapes.marked.y).toBeLessThan(shapes.bone.y);

    // Another slice: another picture, at once.
    await mode.getByRole('button', { name: 'Slice 5' }).click();
    await expect(cut).toHaveAccessibleName(/slice 5 of 7/);
    // The two bars stay in sight and take no clicks (`14_34`).
    await expect(page.locator('[inert]').getByText('Muscular')).toBeVisible();
    await expect(page.locator('[inert]').getByText('Anatomy Tree')).toBeVisible();

    await mode.getByRole('button', { name: 'Back' }).click();
    await expect(mode).toBeHidden();
    await expect(list.getByRole('button', { name: 'Slice 5' })).toBeFocused();
    expectPoseClose(await settledPose(page), before);
    expect(await displayCounts(page)).toEqual({ visible: TOTAL, faded: 0, hidden: 0 });
  });
});

interface Shape {
  /** Share of the picture. */
  readonly share: number;
  /** The middle of it, in shares of the width and the height. */
  readonly x: number;
  readonly y: number;
}

/** Where the marked bone and the other bones lie in the picture of a cut, told by their colours. */
function cutColours(cut: Locator): Promise<{ marked: Shape; bone: Shape }> {
  return cut.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) throw new Error('No picture');
    const { width, height } = element;
    const { data } = element.getContext('2d')?.getImageData(0, 0, width, height) ?? {};
    if (!data) throw new Error('No picture');
    const sums = { marked: { n: 0, x: 0, y: 0 }, bone: { n: 0, x: 0, y: 0 } };
    for (let i = 0; i < data.length; i += 4) {
      if ((data[i + 3] ?? 0) < 128) continue;
      const pixel = i / 4;
      const kind = (data[i + 2] ?? 0) > (data[i] ?? 0) ? sums.marked : sums.bone;
      kind.n += 1;
      kind.x += (pixel % width) / width;
      kind.y += Math.floor(pixel / width) / height;
    }
    const shape = ({ n, x, y }: { n: number; x: number; y: number }) => ({
      share: n / (width * height),
      x: x / n,
      y: y / n,
    });
    return { marked: shape(sums.marked), bone: shape(sums.bone) };
  });
}
