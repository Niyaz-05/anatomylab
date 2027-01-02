import {
  clickRow,
  clickStructure,
  expect,
  findOnScreen,
  MESH_COUNT,
  MODEL_CREDIT,
  openModel,
  picture,
  test,
} from './support.ts';

test.describe('anatomy tree', () => {
  test('can be used with the keyboard alone', async ({ page }) => {
    await openModel(page);
    const button = page.getByRole('button', { name: 'Anatomy Tree' });
    await button.focus();
    await page.keyboard.press('Enter');
    const panel = page.getByRole('region', { name: 'Anatomy Tree' });
    // Opening the panel puts the cursor into its search field, as in the
    // reference: typing started there at once (INT-122).
    const field = panel.getByRole('searchbox', { name: 'Search this model' });
    await expect(field).toBeFocused();
    const tree = panel.getByRole('tree', { name: 'Structures' });
    await expect(tree.getByRole('treeitem')).toHaveCount(11);

    // The close button comes before the field.
    await page.keyboard.press('Shift+Tab');
    const close = panel.getByRole('button', { name: 'Close' });
    await expect(close).toBeFocused();
    // The focused control is clearly marked.
    expect(
      await close.evaluate((element) => {
        const style = getComputedStyle(element);
        return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
      }),
    ).toBe(true);

    // After the field come the two tabs, which are one stop, and the tree,
    // which is one stop as well; the arrow keys move inside it.
    await page.keyboard.press('Tab');
    await expect(field).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(panel.getByRole('tab', { name: 'Structures' })).toBeFocused();
    await page.keyboard.press('Tab');
    const skeletal = tree.getByRole('treeitem', { name: 'Skeletal System' });
    await expect(skeletal).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(skeletal).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowRight');
    const axial = tree.getByRole('treeitem', { name: 'Axial Skeleton' });
    await expect(axial).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const thorax = tree.getByRole('treeitem', { name: 'Bones of Thorax' });
    await expect(thorax).toBeFocused();
    await expect(thorax).toHaveAttribute('aria-level', '3');
    await page.keyboard.press('ArrowRight');
    // Typing jumps to the next row that starts with the letters.
    await page.keyboard.type('st');
    const sternum = tree.getByRole('treeitem', { name: 'Sternum' });
    await expect(sternum).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sternum).toHaveAttribute('aria-selected', 'true');

    // The selection shows in the path, in the sheet and in the 3D view.
    await expect(
      page.getByRole('navigation', { name: 'Location of the selection' }).getByRole('button'),
    ).toHaveText(['Skeletal System', 'Axial', 'Thorax', 'Sternum']);
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();
    expect((await picture(page)).selection).toBeGreaterThan(0.0005);
    // The focus stays in the tree, so the user can go on browsing.
    await expect(sternum).toBeFocused();

    await page.keyboard.press('ArrowLeft');
    await expect(thorax).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(thorax).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Home');
    await expect(skeletal).toBeFocused();

    // Escape closes the panel and returns the focus to its button. As in the
    // reference it closes the selection in the same step (INT-124).
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();
    await expect(page.getByRole('region', { name: 'Sternum' })).toHaveCount(0);

    // The tree remembers what was open (INT-006).
    await page.keyboard.press('Enter');
    await expect(tree.getByRole('treeitem', { name: 'Axial Skeleton' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(tree.getByRole('treeitem', { name: 'Skeletal System' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  test('shows a bone as in the reference: a group holding the bone and its surfaces', async ({
    page,
  }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    const tree = page.getByRole('tree', { name: 'Structures' });
    // Expand the path to the femur by hand, as a user would.
    for (const name of [
      'Skeletal System',
      'Appendicular Skeleton',
      'Bones of Lower Limb (Left)',
      'Bones of Free Part of Lower Limb (Left)',
      'Bones of Thigh & Leg (Left)',
    ]) {
      await tree.getByRole('treeitem', { name, exact: true }).locator('[data-tree-toggle]').click();
    }
    const femurRows = tree.getByRole('treeitem', { name: 'Femur (Left)', exact: true });
    await expect(femurRows).toHaveCount(1);
    await femurRows.locator('[data-tree-toggle]').click();
    await expect(femurRows).toHaveCount(2);
    await expect(femurRows.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(tree.getByRole('treeitem', { name: 'Head of Femur (Left)' })).toBeVisible();

    // A surface is a structure of its own.
    await clickRow(tree.getByRole('treeitem', { name: 'Head of Femur (Left)' }));
    await expect(page.getByRole('region', { name: 'Head of Femur (Left)' })).toBeVisible();
    // The group selects the bone and its surfaces together.
    await clickRow(femurRows.first());
    await expect(page.getByRole('region', { name: 'Femur (Left)', exact: true })).toBeVisible();
    // The group is a level of the path that led to the surface, so the path
    // stays as long as it was and the group is the marked level (research
    // screenshot 12_35).
    const crumbs = page
      .getByRole('navigation', { name: 'Location of the selection' })
      .getByRole('button');
    await expect(crumbs).toHaveCount(7);
    await expect(crumbs.nth(5)).toHaveAttribute('aria-current', 'location');
    await expect(crumbs.nth(6)).toHaveText('Head of Femur (Left)');
    await expect(crumbs.nth(6)).not.toHaveAttribute('aria-current');
  });

  test('is never covered by the selection sheet', async ({ page }) => {
    // INT-143: in the reference the lower tree rows lay behind the bottom sheet and ignored clicks.
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    const panel = page.getByRole('region', { name: 'Anatomy Tree' });
    const sheet = page.getByRole('region', { name: 'Femur (Left)' });
    const tree = panel.getByRole('tree');
    await tree
      .getByRole('treeitem', { name: 'Skeletal System' })
      .locator('[data-tree-toggle]')
      .click();

    for (const expanded of [false, true]) {
      if (expanded) await sheet.getByRole('tab', { name: 'Description' }).click();
      const panelBox = (await panel.boundingBox())!;
      const sheetBox = (await sheet.boundingBox())!;
      expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(sheetBox.y + 1);
      expect(panelBox.height).toBeGreaterThan(150);
    }

    // The last row can be scrolled to and clicked.
    const last = tree.getByRole('treeitem').last();
    await last.scrollIntoViewIfNeeded();
    const lastBox = (await last.boundingBox())!;
    const sheetTop = (await page.getByRole('region', { name: 'Femur (Left)' }).boundingBox())!.y;
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(sheetTop + 1);
    await clickRow(last);
    await expect(page.getByRole('region', { name: 'Integumentary System' })).toBeVisible();
  });
});

test.describe('pages', () => {
  test('keep the model as it was while they are open', async ({ page }) => {
    // INT-004: coming back from the Hub restores the previous state.
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    const hub = page.getByRole('link', { name: 'Hub' });
    await hub.click();
    await expect(page).toHaveURL(/\/hub$/);
    await expect(page).toHaveTitle('Hub · AnatomyLab');
    await expect(page.getByRole('heading', { level: 1, name: 'Hub' })).toBeFocused();
    // The model is still there, but cannot be reached while the page covers it.
    expect(
      await page.getByTestId('viewport').evaluate((element) => element.closest('[inert]') !== null),
    ).toBe(true);

    await page.getByRole('link', { name: 'Back to the model' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page).toHaveTitle('AnatomyLab');
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
    await expect(hub).toBeFocused();
    expect(await findOnScreen(page, 'bone.femur.left')).not.toBeNull();
    expect((await picture(page)).selection).toBeGreaterThan(0.0005);

    // The browser's own Back and Forward work as well.
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Hub' })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
  });

  test('open directly from their address', async ({ page }) => {
    await page.goto('/library');
    await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1, name: 'Help & About' })).toBeVisible();
    await expect(page.getByText('AnatomyLab collects no usage data')).toBeVisible();
    // Once for the bones, once for the muscles, once for the heart and vessels, and once
    // for the brain and nerves.
    await expect(page.getByText(MODEL_CREDIT)).toHaveCount(4);
    await expect(page.getByText(MODEL_CREDIT).first()).toBeVisible();
    await expect(page.getByText(/Sample content - replace before release/).first()).toBeVisible();

    const notices = await page.request.get('/third-party-notices.txt');
    expect(notices.ok()).toBe(true);
    const text = await notices.text();
    expect(text).toContain('three ');
    expect(text).toContain('MIT License');

    await page.getByRole('link', { name: 'Design system gallery' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();

    await page.goto('/no-such-page');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to the model' }).click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-mesh-count', MESH_COUNT);
  });
});

test.describe('Escape', () => {
  test('stays with a dialog, which closes on it', async ({ page }) => {
    // The model has a rule of its own for Escape (INT-124). A dialog over it
    // must close without that rule hearing of the key. No screen of the model
    // has a dialog yet, so this is shown on the one of the gallery.
    await page.goto('/design-system');
    await page.getByRole('button', { name: 'Open modal' }).click();
    const dialog = page.getByRole('dialog', { name: 'Example dialog' });
    await expect(dialog).toBeVisible();
    const escapesHeard = (): Promise<number> =>
      page.evaluate(() => (window as unknown as { escapesHeard?: number }).escapesHeard ?? -1);
    await page.evaluate(() => {
      const counter = window as unknown as { escapesHeard?: number };
      counter.escapesHeard = 0;
      // Where the rule of the model listens.
      window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') counter.escapesHeard = (counter.escapesHeard ?? 0) + 1;
      });
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await escapesHeard()).toBe(0);
    // With no dialog open the key arrives.
    await page.keyboard.press('Escape');
    expect(await escapesHeard()).toBe(1);
  });

  test('leaves the model alone while another page is open', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await expect(page.getByRole('region', { name: 'Anatomy Tree' })).toBeVisible();
    await page.getByRole('link', { name: 'Hub' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hub' })).toBeFocused();
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Back to the model' }).click();
    // Nothing was closed behind the page.
    await expect(page.getByRole('region', { name: 'Anatomy Tree' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
  });

  test('closes an open list of choices before the panel it is in', async ({ page }) => {
    await openModel(page);
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: 'Settings' })
      .click();
    const settings = page.getByRole('region', { name: 'Settings', exact: true });
    const motion = settings.getByRole('combobox', { name: 'Motion' });
    await motion.click();
    const listOpen = (): Promise<boolean> => motion.evaluate((element) => element.matches(':open'));
    await expect.poll(listOpen).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(listOpen).toBe(false);
    await expect(settings).toBeVisible();
    // With the list closed, the key closes the panel.
    await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);
  });
});

test.describe('side panels', () => {
  test('open one at a time beside the sidebar', async ({ page }) => {
    await openModel(page);
    const nav = page.getByRole('navigation', { name: 'Main' });
    await nav.getByRole('button', { name: 'Tools' }).click();
    const tools = page.getByRole('region', { name: 'Tools', exact: true });
    await expect(tools.getByRole('button')).toHaveCount(11);
    // What is built can be used; the four that wait for the owner are dimmed.
    await expect(tools.getByRole('button', { name: 'Labels' })).toBeEnabled();
    await expect(tools.getByRole('button', { name: 'Fracture' })).toBeDisabled();
    await expect(nav.getByRole('button', { name: 'Tools' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // The panel sits directly left of the sidebar.
    const toolsBox = (await tools.boundingBox())!;
    const navBox = (await nav.boundingBox())!;
    expect(navBox.x - (toolsBox.x + toolsBox.width)).toBeLessThan(24);

    await nav.getByRole('button', { name: 'Search' }).click();
    await expect(tools).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Search', exact: true })).toBeVisible();
    await nav.getByRole('button', { name: 'Anatomy Tree' }).click();
    await expect(page.getByRole('region', { name: 'Anatomy Tree' })).toBeVisible();

    await nav.getByRole('button', { name: 'Settings' }).click();
    const settings = page.getByRole('region', { name: 'Settings', exact: true });
    await settings
      .getByRole('combobox', { name: 'Motion' })
      .selectOption({ label: 'Reduce motion' });
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'on');
    // The setting is remembered.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'on');
  });
});

test.describe('wide window', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('shows the selection in a panel on the left and keeps the system bar', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.humerus.right');
    const panel = page.getByRole('region', { name: 'Humerus (Right)' });
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeLessThan(40);
    expect(box.width).toBeLessThan(420);
    expect(box.y).toBeLessThan(120);
    await expect(page.getByRole('group', { name: 'Body systems' })).toBeVisible();
    // The actions and the list of sections are inside the panel.
    await expect(panel.getByRole('button', { name: 'Hide' })).toBeVisible();
    await expect(panel.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');

    // A section opens in a second column; the list stays where it is
    // (research screenshot 00_08).
    await panel.getByRole('tab', { name: 'Description' }).click();
    const section = panel.getByRole('tabpanel');
    await expect(section).toContainText('Quick facts');
    await expect(panel.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
    const listBox = (await panel.getByRole('tablist').boundingBox())!;
    const sectionBox = (await section.boundingBox())!;
    expect(sectionBox.x).toBeGreaterThanOrEqual(listBox.x + listBox.width);
    expect((await panel.boundingBox())!.width).toBeGreaterThan(500);
    await expect(page.getByRole('group', { name: 'Body systems' })).toBeVisible();

    // The arrow at the top of the column closes it again.
    await panel.getByRole('button', { name: 'Back to the list of sections' }).click();
    await expect(section).toHaveCount(0);
    expect((await panel.boundingBox())!.width).toBeLessThan(420);
    await expect(panel.getByRole('tab', { name: 'Description' })).toBeFocused();

    // Narrowing the window moves the same selection into the bottom sheet.
    await page.setViewportSize({ width: 1102, height: 866 });
    // The bar goes with the same step, so the sheet is measured after it.
    await expect(page.getByRole('group', { name: 'Body systems' })).toHaveCount(0);
    const sheet = page.getByRole('region', { name: 'Humerus (Right)' });
    await expect(sheet).toBeVisible();
    const sheetBox = (await sheet.boundingBox())!;
    expect(sheetBox.width).toBeGreaterThan(900);
    expect(sheetBox.y).toBeGreaterThan(250);
  });
});
