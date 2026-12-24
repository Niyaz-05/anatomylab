import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { clickStructure, expect, MESH_COUNT, openModel, test } from './support.ts';

/** WCAG 2.0, 2.1 and 2.2, levels A and AA. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page, what: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const found = results.violations.map((violation) => ({
    rule: violation.id,
    help: violation.help,
    where: violation.nodes.map((node) => node.target.join(' ')),
  }));
  expect(found, `accessibility problems: ${what}`).toEqual([]);
}

test.describe('accessibility checks', () => {
  test('model view, with nothing selected and with a system popup', async ({ page }) => {
    await openModel(page);
    await expectNoViolations(page, 'model view');
    await page.getByRole('button', { name: 'Skeletal, Bone' }).click();
    await expect(page.getByRole('button', { name: 'Show fewer layers' })).toBeVisible();
    await expectNoViolations(page, 'system popup');
  });

  test('model view with a selection, the sheet and the tree', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await expectNoViolations(page, 'selection, small sheet');
    await page
      .getByRole('region', { name: 'Femur (Left)' })
      .getByRole('tab', { name: 'Description' })
      .click();
    await expect(page.getByRole('tabpanel')).toContainText('Quick facts');
    await expectNoViolations(page, 'selection, description open');
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await page
      .getByRole('treeitem', { name: 'Skeletal System' })
      .locator('[data-tree-toggle]')
      .click();
    await expectNoViolations(page, 'tree open');
    // A long list, of which only the rows around the part in view are drawn (DR-31).
    await page.getByRole('searchbox', { name: 'Search this model' }).fill('t');
    await expect(page.getByRole('tree', { name: 'Structures' })).toHaveAttribute(
      'data-row-count',
      /^\d{3,}$/,
    );
    await expectNoViolations(page, 'tree with a long list');
  });

  test('side panels', async ({ page }) => {
    await openModel(page);
    for (const name of ['Search', 'Tools', 'Settings']) {
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click();
      await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
      await expectNoViolations(page, `${name} panel`);
    }
  });

  test('wide layout with a selection', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openModel(page);
    await clickStructure(page, 'bone.humerus.right');
    await expectNoViolations(page, 'side panel, section list');
    await page.getByRole('tab', { name: 'Description' }).click();
    await expect(page.getByRole('tabpanel')).toContainText('Quick facts');
    await expectNoViolations(page, 'side panel, description open');
  });

  for (const [path, heading] of [
    ['/hub', 'Hub'],
    ['/library', 'Library'],
    ['/about', 'Help & About'],
    ['/design-system', 'Design system'],
    ['/no-such-page', 'Page not found'],
  ] as const) {
    test(`page ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-mesh-count', MESH_COUNT);
      await expectNoViolations(page, path);
    });
  }
});
