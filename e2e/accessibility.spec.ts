import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import {
  boxOf,
  clickStructure,
  drag,
  drawnAt,
  expect,
  MESH_COUNT,
  openModel,
  test,
} from './support.ts';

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

/** Drags a line across the middle of a structure. */
async function dragAcross(page: Page, meshId: string): Promise<void> {
  const { x, y } = await drawnAt(page, (await boxOf(page, [meshId])).middle);
  await drag(page, { x: x - 30, y }, { x: x + 30, y });
}

test.describe('accessibility checks', () => {
  test('model view, with nothing selected and with a system popup', async ({ page }) => {
    await openModel(page);
    await expectNoViolations(page, 'model view');
    await page.getByRole('button', { name: 'Skeletal, Bone' }).click();
    await expect(page.getByRole('button', { name: 'Show fewer layers' })).toBeVisible();
    await expectNoViolations(page, 'system popup');
    // Every system off: the empty view, and the dimmed button of the control.
    await page.getByRole('button', { name: 'Show fewer layers' }).click();
    await expect(page.getByText('Nothing is switched on')).toBeVisible();
    await expectNoViolations(page, 'every system off');
  });

  test('hidden and faded structures: the menus, the badge and the tree', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    const toolbar = page.getByRole('group', { name: 'Visibility of the selection' });
    await toolbar.getByRole('button', { name: 'More visibility options' }).click();
    const menu = page.getByRole('menu', { name: 'The other structures' });
    await menu.getByRole('menuitemcheckbox', { name: 'Hide others' }).click();
    await toolbar.getByRole('button', { name: /^More visibility options/ }).click();
    await expect(menu).toBeVisible();
    await expectNoViolations(page, 'menu beside HIDE and FADE, one entry in force');

    // Escape closes the menu and the selection with it (INT-124). The others
    // stay hidden: the badge of the system, and "Show hidden" in its control.
    await page.keyboard.press('Escape');
    await expect(toolbar).toHaveCount(0);
    await page
      .getByRole('button', { name: 'Skeletal, Bone, some structures are hidden or faded' })
      .click();
    await expect(page.getByRole('button', { name: 'Show hidden' })).toBeVisible();
    await expectNoViolations(page, 'system popup with Show hidden');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Show hidden' })).toHaveCount(0);

    // The tree: rows that are hidden, rows shown in part, and the menu of a row.
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    const tree = page.getByRole('tree', { name: 'Structures' });
    for (const name of ['Skeletal System', 'Appendicular Skeleton']) {
      await tree.getByRole('treeitem', { name, exact: true }).locator('[data-tree-toggle]').click();
    }
    const hidden = tree.getByRole('treeitem', { name: 'Bones of Upper Limb (Left)', exact: true });
    await expect(hidden.getByRole('button', { name: /^Show / })).toBeVisible();
    await expectNoViolations(page, 'tree with hidden rows');
    await hidden.getByRole('button', { name: /^More options/ }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoViolations(page, 'menu of a hidden row');
  });

  test('the small window the reference was recorded in', async ({ page }) => {
    // ADD-56. The labels of the system bar are at their smallest there.
    await page.setViewportSize({ width: 882, height: 693 });
    await openModel(page);
    await expectNoViolations(page, 'model view, 882 x 693');
    await clickStructure(page, 'bone.femur.left');
    await expectNoViolations(page, 'selection, 882 x 693');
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

  test('the study modes: Isolate, the viewer of a list, Slices', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await page.getByRole('tab', { name: 'Isolate' }).click();
    await expect(page.getByRole('region', { name: 'Isolate Mode: Femur (Left)' })).toBeVisible();
    await expectNoViolations(page, 'Isolate Mode');
    await page.getByRole('button', { name: 'Enlarge the picture' }).click();
    await expectNoViolations(page, 'Isolate Mode, enlarged');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await page.getByRole('tab', { name: 'Landmarks' }).click();
    const landmarks = page.getByRole('list', { name: 'Landmarks of Femur (Left)' });
    await expect(landmarks).toBeVisible();
    await expectNoViolations(page, 'list of landmarks');
    await landmarks.getByRole('button', { name: 'Linea Aspera' }).click();
    await expect(page.getByRole('region', { name: 'Landmarks: Femur (Left)' })).toBeVisible();
    await expectNoViolations(page, 'viewer of the landmarks');
    await page.getByRole('tab', { name: 'Description' }).click();
    await expectNoViolations(page, 'viewer of the landmarks, description');
    await page.getByRole('button', { name: 'Close Landmarks' }).click();

    await page.getByRole('tab', { name: 'Slices' }).click();
    await page.getByRole('button', { name: 'Slice 3' }).click();
    await expect(page.getByRole('region', { name: 'Slices Mode: Femur (Left)' })).toBeVisible();
    await expectNoViolations(page, 'Slices Mode');
  });

  test('the tools: labels, cuts, pen, text, sketch and import', async ({ page }) => {
    test.setTimeout(300_000);
    await openModel(page);
    const take = async (name: string): Promise<Locator> => {
      await page.getByRole('region', { name: 'Tools' }).getByRole('button', { name }).click();
      const frame = page.getByRole('region', { name, exact: true });
      await expect(frame).toBeVisible();
      return frame;
    };
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await take('Labels');
    await clickStructure(page, 'bone.femur.left');
    await expect(page.getByRole('group', { name: 'Label: Femur (Left)' })).toBeVisible();
    await expectNoViolations(page, 'Labels, one placed');

    await take('Cut');
    await dragAcross(page, 'bone.tibia.left');
    await expect(page.getByRole('button', { name: /above the line/ })).toBeVisible();
    await expectNoViolations(page, 'Cut, a line waiting');

    const pen = await take('Pen');
    await pen.getByRole('button', { name: /^Colour/ }).click();
    await expect(page.getByRole('group', { name: 'Width' })).toBeVisible();
    await expectNoViolations(page, 'Pen, choosing a colour');

    await take('Textbox');
    await expect(page.getByRole('textbox', { name: 'Text' })).toBeFocused();
    await page.keyboard.type('Thigh bone');
    await expectNoViolations(page, 'Textbox');

    await take('Sketch');
    await expect(page.getByRole('img', { name: /^Drawing with/ })).toBeVisible();
    await expectNoViolations(page, 'Sketch');

    const last = await take('Import');
    await expectNoViolations(page, 'Import');
    await last.getByRole('button', { name: 'Done' }).click();
    // What the tools have left on the view of the main screen.
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expectNoViolations(page, 'main screen with a label and a text');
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

  test('the models picker, a region and a detailed model', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Models', exact: true }).click();
    const picker = page.getByRole('region', { name: 'Models', exact: true });
    await expectNoViolations(page, 'models picker');
    await picker.getByRole('tab', { name: 'Female' }).click();
    await expectNoViolations(page, 'models picker, no female body');
    await picker.getByRole('tab', { name: 'Male', exact: true }).click();
    await picker.getByRole('button', { name: 'Thorax', exact: true }).click();
    await expect(page.getByText('Region: Thorax')).toBeVisible();
    await expectNoViolations(page, 'a region');
    await page.getByRole('button', { name: 'Models', exact: true }).click();
    await picker.getByRole('tab', { name: 'Detailed' }).click();
    await picker.getByRole('button', { name: 'Bone Tissue', exact: true }).click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model', 'model.bone-tissue', {
      timeout: 60_000,
    });
    await expectNoViolations(page, 'a detailed model');
  });

  test('search results, the dialog that saves a screen, and the player', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.keyboard.type('femur');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: 'Structures' })).toBeVisible();
    await expectNoViolations(page, 'search results');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Save Screen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Save New Screen' });
    await dialog.getByRole('button', { name: 'Add description' }).click();
    await expectNoViolations(page, 'save dialog');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await page.getByRole('link', { name: 'Library' }).click();
    await page.getByRole('button', { name: 'Filter' }).click();
    await expectNoViolations(page, 'library, filter');
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Videos' }).click();
    await page.getByRole('button', { name: 'Sample clip (test pattern)', exact: true }).click();
    const player = page.getByRole('dialog', { name: /^Video: Sample clip/ });
    await expect(player).toBeVisible();
    await player.getByRole('button', { name: 'Speed' }).click();
    await expectNoViolations(page, 'video player');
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
