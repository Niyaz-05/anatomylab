import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  displayCounts,
  displayOf,
  expect,
  MESH_COUNT,
  meshIdsOf,
  openModel,
  openTree,
  settledPose,
  test,
  treeRow,
} from './support.ts';

interface NerveNode {
  id: string;
  layerDepth: number;
  meshIds: string[];
}
const NERVES = (
  JSON.parse(readFileSync('content/hierarchy/nervous.json', 'utf8')) as { nodes: NerveNode[] }
).nodes.filter((node) => node.meshIds.length > 0);
/** How many structures the button shows at a step of its layer control. */
const upTo = (layer: number): number => NERVES.filter((node) => node.layerDepth < layer).length;
const BONES = Number(MESH_COUNT);
const WITH_NERVES = String(BONES + NERVES.length);
const FILES = '**/nervous/*.glb';
const CORD = 'organ.white-matter-of-spinal-cord';
const GYRUS = 'organ.middle-frontal-gyrus.left';
const OPTIC = 'nerve.optic-nerve.left';

const viewport = (page: Page): Locator => page.getByTestId('viewport');
const button = (page: Page, state: string): Locator =>
  page.getByRole('button', { name: `Nervous, ${state}`, exact: true });

/** Opens the layer control of Nervous and presses + until the given layer is shown. */
async function showLayers(page: Page, layer: number): Promise<void> {
  await button(page, 'Off').click();
  const more = page
    .getByRole('dialog', { name: 'Nervous layers' })
    .getByRole('button', { name: 'Show more layers' });
  for (let step = 1; step <= layer; step += 1) {
    await more.click();
    await expect(button(page, `Layer ${step}`)).toBeVisible();
  }
  await expect(viewport(page)).toHaveAttribute('data-mesh-count', WITH_NERVES, {
    timeout: 60_000,
  });
  await settledPose(page);
  await page.keyboard.press('Escape');
}

test.describe('Nervous (screenshots 06_18 and 14_34)', () => {
  test('is a button with five layers, and its file is fetched when it is first shown', async ({
    page,
  }) => {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/nervous/')) asked.push(request.url());
    });
    await openModel(page);
    expect(asked).toEqual([]);

    await showLayers(page, 1);
    expect(asked).toHaveLength(1);
    expect((await displayCounts(page)).visible).toBe(BONES + upTo(1));
    expect(await displayOf(page, CORD)).toBe('visible');
    expect(await displayOf(page, OPTIC)).toBe('hidden');

    await button(page, 'Layer 1').click();
    const more = page
      .getByRole('dialog', { name: 'Nervous layers' })
      .getByRole('button', { name: 'Show more layers' });
    for (let step = 2; step <= 5; step += 1) {
      await more.click();
      await expect(button(page, `Layer ${step}`)).toBeVisible();
    }
    await settledPose(page);
    expect((await displayCounts(page)).visible).toBe(BONES + NERVES.length);
    expect(await displayOf(page, OPTIC)).toBe('visible');
  });

  test('says how far the download is, and can be given up (DR-13)', async ({ page }) => {
    await openModel(page);
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(FILES, async (route) => {
      await held;
      await route.continue().catch(() => undefined);
    });
    await button(page, 'Off').click();
    await page
      .getByRole('dialog', { name: 'Nervous layers' })
      .getByRole('button', { name: 'Show more layers' })
      .click();
    const loader = page.getByRole('status').filter({ hasText: 'Preparing the brain and nerves' });
    await expect(loader).toContainText('%');
    await page.keyboard.press('Escape');
    await loader.getByRole('button', { name: 'Cancel' }).click();
    await expect(loader).toHaveCount(0);
    await expect(button(page, 'Off')).toBeVisible();
    release();
    // Asked for again, they come.
    await page.unroute(FILES);
    await showLayers(page, 1);
    expect(await displayOf(page, CORD)).toBe('visible');
  });

  test('has the rows of the tree that were seen (INT-134), and a hidden skull shows the brain', async ({
    page,
  }) => {
    await openModel(page);
    await showLayers(page, 1);
    const tree = await openTree(page, ['Nervous System', 'Central Nervous System', 'Brain']);
    await expect(treeRow(tree, 'Cerebrum')).toBeVisible();
    await expect(treeRow(tree, 'Cerebellum')).toBeVisible();
    await expect(treeRow(tree, 'Spinal Cord')).toBeVisible();

    // With the bones off a fold of the brain can be clicked, and its path is shown.
    await page.getByRole('button', { name: 'Skeletal, Bone', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Skeletal layers' })
      .getByRole('button', { name: 'Show fewer layers' })
      .click();
    await expect(page.getByRole('button', { name: 'Skeletal, Off', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await settledPose(page);
    expect((await displayCounts(page)).visible).toBe(upTo(1));
    await clickStructure(page, GYRUS);
    await expect(
      page.getByRole('region', { name: 'Middle Frontal Gyrus (Left)', exact: true }),
    ).toBeVisible();
    const path = page.getByRole('navigation', { name: 'Location of the selection' });
    for (const name of ['Nervous System', 'Central', 'Brain', 'Cerebrum', 'Frontal Lobe']) {
      await expect(path.getByText(name, { exact: true })).toBeVisible();
    }
  });

  test('shows the brain by itself (Isolate)', async ({ page }) => {
    await openModel(page);
    await showLayers(page, 1);
    const tree = await openTree(page, ['Nervous System', 'Central Nervous System']);
    await clickRow(treeRow(tree, 'Brain'));
    await page.getByRole('tab', { name: 'Isolate', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Isolate Mode: Brain' })).toBeVisible();
    const brain = meshIdsOf('group.brain');
    await expect.poll(async () => (await displayCounts(page)).visible).toBe(brain.length);
    await settledPose(page);
    expect(await displayOf(page, GYRUS)).toBe('visible');
    expect(await displayOf(page, CORD)).toBe('hidden');
    expect(await displayOf(page, 'bone.frontal-bone')).toBe('hidden');
  });

  test('shows the brain in the region Head & Neck, and not the spinal cord (ADD-100)', async ({
    page,
  }) => {
    await openModel(page);
    await showLayers(page, 2);
    await page.getByRole('button', { name: 'Models', exact: true }).click();
    await page
      .getByRole('region', { name: 'Models', exact: true })
      .getByRole('button', { name: 'Head & Neck', exact: true })
      .click();
    await expect(page.getByText('Region: Head & Neck')).toBeVisible();
    await settledPose(page);
    expect(await displayOf(page, GYRUS)).toBe('visible');
    expect(await displayOf(page, OPTIC)).toBe('visible');
    expect(await displayOf(page, CORD)).toBe('hidden');
  });
});
