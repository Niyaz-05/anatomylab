import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  displayCounts,
  displayOf,
  expect,
  MESH_COUNT,
  openModel,
  openTree,
  settledPose,
  test,
  treeRow,
} from './support.ts';

interface VesselNode {
  id: string;
  barId: string;
  layerDepth: number;
  meshIds: string[];
}
const VESSELS = (
  JSON.parse(readFileSync('content/hierarchy/cardiovascular.json', 'utf8')) as {
    nodes: VesselNode[];
  }
).nodes.filter((node) => node.meshIds.length > 0);
/** How many structures a button shows at a step of its layer control. */
const upTo = (barId: string, layer: number): number =>
  VESSELS.filter((node) => node.barId === barId && node.layerDepth < layer).length;
const BONES = Number(MESH_COUNT);
const WITH_VESSELS = String(BONES + VESSELS.length);
const FILES = '**/cardiovascular/*.glb';
const FEMORAL_ARTERY = 'artery.femoral-artery.left';
const FEMORAL_VEIN = 'vein.femoral-vein.left';

const viewport = (page: Page): Locator => page.getByTestId('viewport');
const button = (page: Page, name: string, state: string): Locator =>
  page.getByRole('button', { name: `${name}, ${state}`, exact: true });

/** Opens the layer control of Arterial or Venous and presses + until the given layer is shown. */
async function showLayers(page: Page, name: string, layer: number): Promise<void> {
  await button(page, name, 'Off').click();
  const more = page
    .getByRole('dialog', { name: `${name} layers` })
    .getByRole('button', { name: 'Show more layers' });
  for (let step = 1; step <= layer; step += 1) {
    await more.click();
    await expect(button(page, name, `Layer ${step}`)).toBeVisible();
  }
  await expect(viewport(page)).toHaveAttribute('data-mesh-count', WITH_VESSELS, {
    timeout: 60_000,
  });
  await settledPose(page);
  await page.keyboard.press('Escape');
}

test.describe('Arterial and Venous (ADD-06, INT-051)', () => {
  test('are two buttons with five layers each, and one file', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/cardiovascular/')) asked.push(request.url());
    });
    await openModel(page);
    expect(asked).toEqual([]);

    await showLayers(page, 'Arterial', 1);
    expect((await displayCounts(page)).visible).toBe(BONES + upTo('bar.arterial', 1));
    expect(await displayOf(page, 'organ.wall-of-heart')).toBe('visible');
    expect(await displayOf(page, FEMORAL_ARTERY)).toBe('hidden');
    await expect(button(page, 'Venous', 'Off')).toBeVisible();

    await showLayers(page, 'Venous', 5);
    expect((await displayCounts(page)).visible).toBe(
      BONES + upTo('bar.arterial', 1) + upTo('bar.venous', 5),
    );
    expect(await displayOf(page, FEMORAL_VEIN)).toBe('visible');
    expect(await displayOf(page, FEMORAL_ARTERY)).toBe('hidden');
    await expect(button(page, 'Arterial', 'Layer 1')).toBeVisible();
    expect(asked).toHaveLength(1);
  });

  test('say how far the download is, and can be given up (DR-13)', async ({ page }) => {
    await openModel(page);
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(FILES, async (route) => {
      await held;
      await route.continue().catch(() => undefined);
    });
    await button(page, 'Venous', 'Off').click();
    await page
      .getByRole('dialog', { name: 'Venous layers' })
      .getByRole('button', { name: 'Show more layers' })
      .click();
    const loader = page.getByRole('status').filter({ hasText: 'Preparing the heart and vessels' });
    await expect(loader).toContainText('%');
    await page.keyboard.press('Escape');
    await loader.getByRole('button', { name: 'Cancel' }).click();
    await expect(loader).toHaveCount(0);
    await expect(button(page, 'Venous', 'Off')).toBeVisible();
    release();
    // Asked for again, they come.
    await page.unroute(FILES);
    await showLayers(page, 'Venous', 1);
    expect(await displayOf(page, 'vein.superior-vena-cava')).toBe('visible');
  });

  test('share one row of the tree, whose eye switches both', async ({ page }) => {
    await openModel(page);
    const tree = await openTree(page, []);
    const row = treeRow(tree, 'Cardiovascular System');
    await row.hover();
    await row.getByRole('button', { name: 'Show Cardiovascular System' }).click();
    await expect(button(page, 'Arterial', 'Layer 5')).toBeVisible();
    await expect(button(page, 'Venous', 'Layer 5')).toBeVisible();
    await expect(viewport(page)).toHaveAttribute('data-mesh-count', WITH_VESSELS, {
      timeout: 60_000,
    });
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(button(page, 'Arterial', 'Off')).toBeVisible();
    await expect(button(page, 'Venous', 'Off')).toBeVisible();
  });
});

test.describe('one vessel', () => {
  test('is chosen on the model and named, with its Latin name', async ({ page }) => {
    await openModel(page);
    await showLayers(page, 'Arterial', 5);
    await clickStructure(page, FEMORAL_ARTERY);
    const sheet = page.getByRole('region', { name: 'Femoral Artery (Left)' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Arteria femoralis')).toBeVisible();
    for (const name of ['Description', 'Isolate', 'Models'])
      await expect(sheet.getByRole('tab', { name, exact: true })).toBeVisible();
    // Its Quick Facts, with the word that nobody has checked them (D-105).
    await sheet.getByRole('tab', { name: 'Description', exact: true }).click();
    const facts = sheet.getByRole('tabpanel');
    await expect(facts.getByRole('term')).toHaveText([
      'Arises from',
      'Course',
      'Branches',
      'Supplies',
    ]);
    await expect(facts).toContainText('Continues the external iliac artery');
    await expect(facts).toContainText('Sample text');
  });

  test('of the finest layer says that it has no text yet', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.keyboard.type('appendicular artery');
    await page.keyboard.press('Enter');
    await page
      .getByRole('region', { name: 'Search', exact: true })
      .getByRole('button', { name: 'Appendicular Artery' })
      .first()
      .click();
    const sheet = page.getByRole('region', { name: 'Appendicular Artery', exact: true });
    await sheet.getByRole('tab', { name: 'Description', exact: true }).click();
    await expect(sheet.getByRole('tabpanel')).toContainText(/no description/i);
  });

  test('chosen in the tree comes into view alone; the other button stays off', async ({ page }) => {
    await openModel(page);
    const tree = await openTree(page, [
      'Cardiovascular System',
      'Veins',
      'Veins of Lower Limb (Left)',
    ]);
    await clickRow(treeRow(tree, 'Femoral Vein (Left)'));
    await expect(viewport(page)).toHaveAttribute('data-mesh-count', WITH_VESSELS, {
      timeout: 60_000,
    });
    await settledPose(page);
    expect(await displayOf(page, FEMORAL_VEIN)).toBe('visible');
    expect(await displayOf(page, 'vein.popliteal-vein.left')).toBe('hidden');
    expect(await displayOf(page, FEMORAL_ARTERY)).toBe('hidden');
    // The buttons stand behind the sheet of the selection and come back when it is closed.
    await page
      .getByRole('region', { name: 'Femoral Vein (Left)' })
      .getByRole('button', { name: /^Close/ })
      .click();
    await expect(button(page, 'Arterial', 'Off')).toBeVisible();
  });
});
