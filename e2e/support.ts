import { readFileSync } from 'node:fs';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import type { Vec3Tuple, ViewerDebugApi, ViewPose } from '../src/viewer/types.ts';

declare global {
  interface Window {
    /** Present in test builds only; see src/features/viewport/ModelViewport.tsx. */
    __ANATOMY_TEST__?: ViewerDebugApi | undefined;
  }
}

export { expect };
export type { Vec3Tuple, ViewPose };

/** A place of the page, in CSS pixels. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

interface ModelFiles {
  files: { systemId: string; nodeIds: string[]; lods: { level: number; file: string }[] }[];
}
const MANIFEST = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as ModelFiles;
const MODEL_FILES = MANIFEST.files.find((file) => file.systemId === 'system.skeletal');
if (!MODEL_FILES)
  throw new Error('public/assets/manifest.json lists no skeleton; run "pnpm models:build".');

/** Meshes of the skeleton model (docs/ASSET_SPEC.md, docs/MODEL_PIPELINE.md). */
export const MESH_COUNT = String(MODEL_FILES.nodeIds.length);
/** The muscles, the heart, the vessels and the nerves, which the model holds once they have been fetched (D-93). */
const LATER_MESH_IDS: readonly string[] = MANIFEST.files
  .filter(({ systemId }) =>
    ['system.muscular', 'system.cardiovascular', 'system.nervous'].includes(systemId),
  )
  .flatMap(({ nodeIds }) => nodeIds);
/** Every mesh of the skeleton. */
export const ALL_MESH_IDS: readonly string[] = MODEL_FILES.nodeIds;

interface HierarchyNode {
  id: string;
  parentId: string | null;
  meshIds: string[];
}
const HIERARCHY = ['skeletal', 'nervous'].flatMap(
  (file) =>
    (
      JSON.parse(readFileSync(`content/hierarchy/${file}.json`, 'utf8')) as {
        nodes: HierarchyNode[];
      }
    ).nodes,
);

/** The meshes of a structure and of everything below it: what the app highlights and frames. */
export function meshIdsOf(nodeId: string): string[] {
  const out: string[] = [];
  const visit = (id: string): void => {
    for (const node of HIERARCHY) {
      if (node.id === id) out.push(...node.meshIds);
      if (node.parentId === id) visit(node.id);
    }
  };
  visit(nodeId);
  if (out.length === 0) throw new Error(`${nodeId} has no meshes`);
  return out;
}
/**
 * The level of detail the test browser gets: it draws with the processor, so
 * the app gives it the lightest one (src/features/viewport/modelFiles.ts).
 */
export const MODEL_LEVEL = String(Math.max(...MODEL_FILES.lods.map((lod) => lod.level)));
const LEVELS = MODEL_FILES.lods.map((lod) => lod.level).sort((a, b) => a - b);
/**
 * The level a device with a graphics chip is shown first, which is also what the
 * quality setting "High" gives the test browser: the middle one. The most detailed
 * level follows in the background.
 */
export const FULL_MODEL_FIRST_LEVEL = String(LEVELS[1] ?? LEVELS[0]);
/** The credit the licence of the skeleton model asks for; the About page must show it. */
export const MODEL_CREDIT =
  /BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4\.0 International/;
/** The view the app opens in and Home returns to (src/stores/camera.ts). */
export const DEFAULT_POSE: ViewPose = { position: [0, 0.75, 3.83], target: [0, 0.75, 0] };
/** One step of the wheel towards the model and away from it (ADD-23). */
export const ZOOM_IN = 0.7;
export const ZOOM_OUT = 1.3;
/** Degrees the view turns for a pixel of a drag (ADD-21). */
export const TURN_RATE = 0.45;
/** The camera opens at 30 degrees; half of that, as a tangent, turns a distance into a height. */
export const TAN_HALF_FOV = Math.tan((15 * Math.PI) / 180);
/**
 * A framed structure stands this far right of the middle of the 3D view, in
 * CSS pixels: the middle of what the list of the selection panel leaves free
 * (src/features/viewport/framing.ts; ADD-35, ADD-42).
 */
export const FRAME_SHIFT = 114;

/**
 * Every test fails if the page logs an error or throws. Tests that expect an
 * error (there are none yet) can empty `consoleErrors` before they end.
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('pageerror', (error) => {
        errors.push(String(error));
      });
      await use(errors);
      expect(errors, 'errors in the browser console').toEqual([]);
    },
    { auto: true },
  ],
});

/** Opens an address of the app and waits until the 3D view has drawn the model. */
export async function openModel(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-mesh-count', MESH_COUNT);
  await page.waitForFunction(() => (window.__ANATOMY_TEST__?.frameCount() ?? 0) > 0);
}

/**
 * Gives the browser a voice of its own that says nothing aloud: those of the
 * device reach the test browser late or not at all.
 * What it was asked to say is in `window.said`.
 */
export async function giveVoice(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    const voice = { name: 'Near', lang: 'en-GB', localService: true, default: true };
    class Utterance extends EventTarget {
      readonly text: string;
      constructor(text: string) {
        super();
        this.text = text;
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [voice],
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        cancel: () => undefined,
        speak: (utterance: { text: string }) => said.push(utterance.text),
      },
    });
  });
}

/**
 * The canvas of the 3D view. A second canvas lies over it, which holds the
 * picture as it was while a change of what is shown is faded (ADD-74).
 */
export const viewCanvas = (page: Page): Locator => page.locator('canvas').first();

/** A point of the page where the structure is the front-most thing in the 3D view, if it is in view. */
export async function findOnScreen(
  page: Page,
  meshId: string,
): Promise<{ x: number; y: number } | null> {
  return page.evaluate((id) => {
    const canvas = document.querySelector('canvas');
    const point = window.__ANATOMY_TEST__?.pointOn(id);
    if (!canvas || !point) return null;
    const box = canvas.getBoundingClientRect();
    return { x: box.left + point.x, y: box.top + point.y };
  }, meshId);
}

export async function pointOn(page: Page, meshId: string): Promise<{ x: number; y: number }> {
  const point = await findOnScreen(page, meshId);
  if (!point) throw new Error(`${meshId} is not visible in the 3D view`);
  return point;
}

/** Clicks a structure in the 3D view, as a user would. */
export async function clickStructure(page: Page, meshId: string): Promise<void> {
  const point = await pointOn(page, meshId);
  await page.mouse.click(point.x, point.y);
}

export async function viewPose(page: Page): Promise<ViewPose> {
  return page.evaluate(() => {
    const api = window.__ANATOMY_TEST__;
    if (!api) throw new Error('The 3D view is not ready');
    return api.pose();
  });
}

/**
 * Waits until the view has stopped moving (inertia, animated moves) and returns where it is.
 *
 * The pose only changes when a frame is drawn, and the software renderer of the test
 * browser can take longer than a poll for one frame. Two equal readings therefore prove
 * nothing; the view itself is asked whether it is still moving.
 */
export async function settledPose(page: Page): Promise<ViewPose> {
  const read = (): Promise<{ moving: boolean; pose: string }> =>
    page.evaluate(() => {
      const api = window.__ANATOMY_TEST__;
      if (!api) throw new Error('The 3D view is not ready');
      return { moving: api.moving(), pose: JSON.stringify(api.pose()) };
    });
  let previous = (await read()).pose;
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(200);
        const current = await read();
        const still = !current.moving && current.pose === previous;
        previous = current.pose;
        return still;
      },
      { timeout: 20_000, message: 'the view should come to rest' },
    )
    .toBe(true);
  return JSON.parse(previous) as ViewPose;
}

/** Chooses the rendering quality in the Settings panel, as a user would. */
export async function chooseQuality(
  page: Page,
  label: 'Automatic' | 'Low (fastest)' | 'High (sharpest)',
): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Rendering quality').selectOption({ label });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Settings', exact: true })).toHaveCount(0);
}

/** Whether the detailed level of the model has arrived; it follows in the background. */
export async function detailLoaded(page: Page): Promise<boolean> {
  return page.evaluate(() => window.__ANATOMY_TEST__?.detailLoaded() ?? false);
}

/** Whether a structure is drawn with its detailed mesh at the moment. */
export async function usesDetail(page: Page, meshId: string): Promise<boolean> {
  return page.evaluate((id) => window.__ANATOMY_TEST__?.usesDetail(id) ?? false, meshId);
}

/**
 * Brings a structure to the middle of the 3D view and zooms in on it with the
 * wheel, as a user would, until the camera is at most `distance` metres from
 * it. One step of the wheel multiplies that distance by 0.7, and the place
 * under the pointer stays where it is (ADD-23). From the opening view the
 * camera stands at about 3.83 x 0.7^n metres after n steps, a little less or
 * more by how far the structure is in front of the middle of the body or
 * behind it; a limit of 3.83 x 0.7^(n - 0.5) therefore means n steps.
 */
export async function zoomInOn(page: Page, meshId: string, distance: number): Promise<void> {
  const box = await viewCanvas(page).boundingBox();
  if (!box) throw new Error('No canvas');
  const middle = whole({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const from = whole(await pointOn(page, meshId));
  if (Math.hypot(from.x - middle.x, from.y - middle.y) > 4) {
    // The right button slides the view: the point pressed follows the pointer.
    await drag(page, from, middle, { button: 'right' });
  }
  await page.mouse.move(middle.x, middle.y);
  for (let step = 0; step < 20; step += 1) {
    if (distanceOf(await settledPose(page)) <= distance) return;
    await page.mouse.wheel(0, -100);
  }
  throw new Error(`The view did not come within ${distance} m of ${meshId}`);
}

/**
 * Opens the Anatomy Tree and unfolds the rows with the given names, one inside
 * the other. A row that is already unfolded is left as it is.
 */
export async function openTree(page: Page, names: readonly string[]): Promise<Locator> {
  const tree = page.getByRole('tree', { name: 'Structures' });
  if (!(await tree.isVisible())) await page.getByRole('button', { name: 'Anatomy Tree' }).click();
  await expect(tree).toBeVisible();
  for (const name of names) {
    const row = tree.getByRole('treeitem', { name, exact: true }).first();
    if ((await row.getAttribute('aria-expanded')) !== 'true') {
      await row.locator('[data-tree-toggle]').first().click();
    }
  }
  return tree;
}

/** A row of the Anatomy Tree by its name. A bone and the group that holds it share one. */
export const treeRow = (tree: Locator, name: string): Locator =>
  tree.getByRole('treeitem', { name, exact: true });

/**
 * Clicks a row of the tree on its name, as a user would. The eye and the menu
 * button follow the name directly (ADD-48), so the middle of a row can lie on
 * one of them.
 */
export async function clickRow(row: Locator): Promise<void> {
  await row.locator('[data-tree-text]').click();
}

/**
 * Waits until the tree has stopped scrolling and returns where it stands. The
 * place is read once for every frame the browser draws, so a frame that takes
 * long cannot be mistaken for rest.
 */
export function treeScrollSettled(tree: Locator): Promise<{ top: number; left: number }> {
  return tree.locator('xpath=..').evaluate(
    (element) =>
      new Promise<{ top: number; left: number }>((resolve) => {
        let top = element.scrollTop;
        let left = element.scrollLeft;
        let same = 0;
        const step = (): void => {
          same = element.scrollTop === top && element.scrollLeft === left ? same + 1 : 0;
          top = element.scrollTop;
          left = element.scrollLeft;
          if (same >= 12) resolve({ top, left });
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
  );
}

/**
 * Drags from one place to another with a button held, as a user would. The
 * pointer rests before it lets go, which leaves the view exactly where the
 * drag put it; `flick` lets go in full swing instead, and the view coasts on
 * (INT-039).
 */
export async function drag(
  page: Page,
  from: Point,
  to: Point,
  options: { button?: 'left' | 'right' | 'middle'; steps?: number; flick?: boolean } = {},
): Promise<void> {
  const button = options.button ?? 'left';
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button });
  await page.mouse.move(to.x, to.y, { steps: options.steps ?? 8 });
  if (!options.flick) await page.waitForTimeout(250);
  await page.mouse.up({ button });
}

/** A place in whole pixels: the browser reports the pointer in whole pixels, too. */
export const whole = (point: Point): Point => ({ x: Math.round(point.x), y: Math.round(point.y) });

/** Where a point of the model is drawn, as a place of the page. */
export async function drawnAt(page: Page, point: Vec3Tuple): Promise<Point> {
  const at = await page.evaluate((world) => {
    const box = document.querySelector('canvas')?.getBoundingClientRect();
    const seen = window.__ANATOMY_TEST__?.project(world);
    return box && seen ? { x: box.left + seen.x, y: box.top + seen.y } : null;
  }, point);
  if (!at) throw new Error(`The point ${point.join(', ')} is behind the camera`);
  return at;
}

/** The point of the model that is drawn at a place of the page, if any. */
export async function surfaceAt(page: Page, at: Point): Promise<Vec3Tuple | null> {
  return page.evaluate(({ x, y }) => {
    const box = document.querySelector('canvas')?.getBoundingClientRect();
    if (!box) return null;
    return window.__ANATOMY_TEST__?.surfaceAt(x - box.left, y - box.top) ?? null;
  }, at);
}

/** The structure that is drawn at a place of the page, exactly, if any. */
export async function meshAt(page: Page, at: Point): Promise<string | null> {
  return page.evaluate(({ x, y }) => {
    const box = document.querySelector('canvas')?.getBoundingClientRect();
    if (!box) return null;
    return window.__ANATOMY_TEST__?.meshAt(x - box.left, y - box.top) ?? null;
  }, at);
}

/** How a structure is drawn: plain, see-through or not at all. */
export type Display = 'visible' | 'faded' | 'hidden';

/**
 * How a structure is drawn at the moment, read from the 3D view itself. The
 * view follows the interface a moment later, so a test that has just changed
 * something polls this.
 */
export async function displayOf(page: Page, meshId: string): Promise<Display | null> {
  return page.evaluate((id) => window.__ANATOMY_TEST__?.displayOf(id) ?? null, meshId);
}

/** How many changes of what is shown the 3D view has faded so far (ADD-74). */
export async function fadeCount(page: Page): Promise<number> {
  return page.evaluate(() => window.__ANATOMY_TEST__?.fadeCount() ?? 0);
}

/** How many meshes of the model are drawn plain, see-through and not at all. */
export async function displayCounts(page: Page): Promise<Record<Display, number>> {
  return page.evaluate(
    (ids) => {
      const api = window.__ANATOMY_TEST__;
      if (!api) throw new Error('The 3D view is not ready');
      const counts = { visible: 0, faded: 0, hidden: 0 };
      for (const id of ids) {
        const display = api.displayOf(id);
        if (display) counts[display] += 1;
      }
      return counts;
    },
    [...ALL_MESH_IDS, ...LATER_MESH_IDS],
  );
}

export interface Box {
  readonly min: Vec3Tuple;
  readonly max: Vec3Tuple;
  readonly middle: Vec3Tuple;
  /** From one corner to the opposite one, in metres. */
  readonly diagonal: number;
}

/** The box round a set of meshes, in the model's own metres. */
export async function boxOf(page: Page, meshIds: readonly string[]): Promise<Box> {
  const box = await page.evaluate(
    (ids) => window.__ANATOMY_TEST__?.boundsOf(ids) ?? null,
    [...meshIds],
  );
  if (!box) throw new Error('None of the meshes has a shape');
  const { min, max } = box;
  return {
    min,
    max,
    middle: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    diagonal: Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]),
  };
}

/** The middle of the whole model. */
export async function modelCentre(page: Page): Promise<Vec3Tuple> {
  return page.evaluate(() => {
    const api = window.__ANATOMY_TEST__;
    if (!api) throw new Error('The 3D view is not ready');
    return api.centre();
  });
}

export interface Direction {
  /** Degrees round the body: 0 from the front, 90 from its left side, 180 or -180 from behind. */
  readonly turn: number;
  /** Degrees from straight above: 90 is a level view, less looks down on the model. */
  readonly tilt: number;
  /** Metres between the eye and the point it looks at. */
  readonly distance: number;
}

/** From where a pose looks at the model. */
export function directionOf(pose: ViewPose): Direction {
  const eye = [
    pose.position[0] - pose.target[0],
    pose.position[1] - pose.target[1],
    pose.position[2] - pose.target[2],
  ] as const;
  const distance = Math.hypot(...eye);
  const degrees = (radians: number): number => (radians * 180) / Math.PI;
  return {
    turn: degrees(Math.atan2(eye[0], eye[2])),
    tilt: degrees(Math.acos(Math.max(-1, Math.min(1, eye[1] / distance)))),
    distance,
  };
}

/** How far apart two directions round the body are, in degrees (0 to 180). */
export function turnBetween(a: number, b: number): number {
  const apart = Math.abs(a - b) % 360;
  return apart > 180 ? 360 - apart : apart;
}

export function expectPoseClose(actual: ViewPose, expected: ViewPose, digits = 3): void {
  actual.position.forEach((value, i) => {
    expect(value, `position[${i}]`).toBeCloseTo(expected.position[i] ?? 0, digits);
  });
  actual.target.forEach((value, i) => {
    expect(value, `target[${i}]`).toBeCloseTo(expected.target[i] ?? 0, digits);
  });
}

/**
 * Metres between the eye and the point the view looks at. After a zoom that
 * point is at the depth of what was zoomed at.
 */
export const distanceOf = (pose: ViewPose): number =>
  Math.hypot(
    pose.position[0] - pose.target[0],
    pose.position[1] - pose.target[1],
    pose.position[2] - pose.target[2],
  );

/** Metres between the eye of a view and a point of the model. */
export const reachOf = (pose: ViewPose, point: Vec3Tuple): number =>
  Math.hypot(pose.position[0] - point[0], pose.position[1] - point[1], pose.position[2] - point[2]);

/** A point of the 3D view with no structure and no interface element on it. */
export async function emptySpot(page: Page): Promise<{ x: number; y: number }> {
  const box = await viewCanvas(page).boundingBox();
  if (!box) throw new Error('No canvas');
  return { x: box.x + 60, y: box.y + box.height * 0.42 };
}

export interface Picture {
  /** Share of the picture that shows lit bone. */
  readonly bone: number;
  /** Share of the picture in the selection colour. */
  readonly selection: number;
  /** Share of the picture in the yellow of a muscle's origin or insertion, or of a chosen tendon. */
  readonly attachment: number;
}

/**
 * Looks at what is actually drawn: takes a picture of the 3D view and counts
 * the pixels in bone ivory and in the selection colour. This catches a blank
 * or wrongly lit view, which the DOM cannot show.
 */
export async function picture(page: Page): Promise<Picture> {
  // The app counts a fade as over by the clock. On a slow machine the browser
  // begins it late, and a last trace of the picture before would be counted
  // here. A fade that a test holds still is what that test wants to see.
  await page.waitForFunction(() =>
    [...document.querySelectorAll('canvas')].every((canvas) =>
      canvas.getAnimations().every((animation) => animation.playState !== 'running'),
    ),
  );
  // The picture is of the page, with the interface over the view. The edges of
  // its letters are drawn with a little red and blue, and a column of text has
  // enough of them to be counted as a structure in the selection colour. So the
  // text is left out; the icons take their colour from it and go as well.
  const png = await page.getByTestId('viewport').screenshot({
    style: '*, *::before, *::after { color: transparent !important; transition: none !important; }',
  });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D context');
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    let bone = 0;
    let selection = 0;
    let attachment = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      // A strong yellow, with hardly any blue: where a muscle lies on a bone.
      if (r > 120 && g > 90 && r >= g && b < g * 0.5) attachment += 1;
      // Ivory is warm: red above blue.
      if (r > 110 && g > 100 && r > b + 8) bone += 1;
      else if (b > 130 && b > r * 1.6 && g > r) selection += 1;
    }
    const total = data.length / 4;
    return { bone: bone / total, selection: selection / total, attachment: attachment / total };
  }, png.toString('base64'));
}

/** A part of a picture, in shares of its width and of its height. */
export interface PicturePart {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * How much two pictures of the same size differ in a part of them: the mean
 * difference of a colour value, of 255. The same picture twice gives 0; a
 * skeleton against an empty view gives far more than 10.
 */
export async function pictureDifference(
  page: Page,
  first: Buffer,
  second: Buffer,
  part: PicturePart,
): Promise<number> {
  return page.evaluate(
    async ({ pictures, part: { left, top, right, bottom } }) => {
      const read = async (base64: string): Promise<ImageData> => {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const x = Math.round(bitmap.width * left);
        const y = Math.round(bitmap.height * top);
        const width = Math.round(bitmap.width * (right - left));
        const height = Math.round(bitmap.height * (bottom - top));
        const context = new OffscreenCanvas(width, height).getContext('2d');
        if (!context) throw new Error('No 2D context');
        context.drawImage(bitmap, -x, -y);
        return context.getImageData(0, 0, width, height);
      };
      const [a, b] = await Promise.all(pictures.map(read));
      if (a?.data.length !== b?.data.length || !a || !b) {
        throw new Error('The two pictures are not of the same size');
      }
      let sum = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        for (let channel = 0; channel < 3; channel += 1) {
          sum += Math.abs((a.data[i + channel] ?? 0) - (b.data[i + channel] ?? 0));
        }
      }
      return sum / ((a.data.length / 4) * 3);
    },
    { pictures: [first.toString('base64'), second.toString('base64')], part },
  );
}
