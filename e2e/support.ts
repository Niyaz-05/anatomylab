import { test as base, expect, type Page } from '@playwright/test';
import type { ViewerDebugApi, ViewPose } from '../src/viewer/types.ts';

declare global {
  interface Window {
    /** Present in test builds only; see src/features/viewport/ModelViewport.tsx. */
    __ANATOMY_TEST__?: ViewerDebugApi | undefined;
  }
}

export { expect };
export type { ViewPose };

/** Structure meshes of the skeleton (docs/ASSET_SPEC.md). */
export const MESH_COUNT = '695';
/** The view the app opens in and Home returns to (src/stores/camera.ts). */
export const DEFAULT_POSE: ViewPose = { position: [0, 0.82, 4.05], target: [0, 0.82, 0] };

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

export function expectPoseClose(actual: ViewPose, expected: ViewPose, digits = 3): void {
  actual.position.forEach((value, i) => {
    expect(value, `position[${i}]`).toBeCloseTo(expected.position[i] ?? 0, digits);
  });
  actual.target.forEach((value, i) => {
    expect(value, `target[${i}]`).toBeCloseTo(expected.target[i] ?? 0, digits);
  });
}

export const distanceOf = (pose: ViewPose): number =>
  Math.hypot(
    pose.position[0] - pose.target[0],
    pose.position[1] - pose.target[1],
    pose.position[2] - pose.target[2],
  );

/** A point of the 3D view with no structure and no interface element on it. */
export async function emptySpot(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('No canvas');
  return { x: box.x + 60, y: box.y + box.height * 0.42 };
}

export interface Picture {
  /** Share of the picture that shows lit bone. */
  readonly bone: number;
  /** Share of the picture in the selection colour. */
  readonly selection: number;
}

/**
 * Looks at what is actually drawn: takes a picture of the 3D view and counts
 * the pixels in bone ivory and in the selection colour. This catches a blank
 * or wrongly lit view, which the DOM cannot show.
 */
export async function picture(page: Page): Promise<Picture> {
  const png = await page.getByTestId('viewport').screenshot();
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
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      // Ivory is warm (red above blue); the interface text is cool, so it is not counted.
      if (r > 110 && g > 100 && r > b + 8) bone += 1;
      else if (b > 130 && b > r * 1.6 && g > r) selection += 1;
    }
    const total = data.length / 4;
    return { bone: bone / total, selection: selection / total };
  }, png.toString('base64'));
}
