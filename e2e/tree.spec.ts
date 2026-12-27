import type { Locator, Page } from '@playwright/test';
import {
  clickRow,
  clickStructure,
  directionOf,
  emptySpot,
  expect,
  expectPoseClose,
  findOnScreen,
  openModel,
  openTree,
  picture,
  settledPose,
  test,
  treeRow as row,
  treeScrollSettled,
  turnBetween,
} from './support.ts';

const LEFT_THIGH = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Lower Limb (Left)',
  'Bones of Free Part of Lower Limb (Left)',
  'Bones of Thigh & Leg (Left)',
];
const VISCEROCRANIUM = [
  'Skeletal System',
  'Axial Skeleton',
  'Bones of Head',
  'Bones of Cranium',
  'Bones of Viscerocranium',
];

const treePanel = (page: Page): Locator => page.getByRole('region', { name: 'Anatomy Tree' });
/** The names of the rows, top to bottom. */
const namesOf = (tree: Locator): Promise<string[]> =>
  tree.locator('[data-tree-text] > span:first-child').allTextContents();
/** The part of the panel that scrolls. */
const scrollerOf = (tree: Locator): Locator => tree.locator('xpath=..');
const pathOf = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Location of the selection' }).getByRole('button');

/** How far below the upper edge of the scrolling part a row stands, in CSS pixels. */
const offsetIn = async (scroller: Locator, item: Locator): Promise<number> => {
  const rowBox = await item.boundingBox();
  const view = await scroller.boundingBox();
  if (!rowBox || !view) throw new Error('The row is not on the page');
  return rowBox.y - view.y;
};

test.describe('search in the anatomy tree', () => {
  test('reduces the tree to the matches and keeps its text while the panel is closed', async ({
    page,
  }) => {
    await openModel(page);
    // Something is open before the search, to see that it comes back afterwards.
    const tree = await openTree(page, ['Skeletal System']);
    await expect(tree.getByRole('treeitem')).toHaveCount(13);
    const panel = treePanel(page);
    const field = panel.getByRole('searchbox', { name: 'Search this model' });
    await field.click();
    await page.keyboard.type('cuboid');

    // The matches and the rows above them, in the order of the tree (INT-059).
    await expect(tree.getByRole('treeitem')).toHaveCount(36);
    const listed = await namesOf(tree);
    // INT-096: the facets that other bones have for the cuboid come before the bone itself.
    const facet = listed.indexOf('Cuboid Articular Surface of Calcaneus (Left)');
    expect(facet).toBeGreaterThan(-1);
    expect(facet).toBeLessThan(listed.indexOf('Cuboid Bone (Left)'));
    // The rows above a match are open and the found text is bold (ADD-07).
    await expect(row(tree, 'Skeletal System')).toHaveAttribute('aria-expanded', 'true');
    await expect(row(tree, 'Calcaneal Articular Facet of Cuboid (Left)').locator('b')).toHaveText(
      'Cuboid',
    );
    expect(
      await row(tree, 'Calcaneal Articular Facet of Cuboid (Left)')
        .locator('b')
        .evaluate((element) => Number(getComputedStyle(element).fontWeight)),
    ).toBeGreaterThanOrEqual(600);

    // A result selects its structure, and the view goes to it as from the plain tree.
    await clickRow(row(tree, 'Cuboid Bone (Left)').nth(1));
    await expect(page.getByRole('region', { name: 'Cuboid Bone (Left)' })).toBeVisible();
    await settledPose(page);
    expect((await picture(page)).selection).toBeGreaterThan(0.0005);
    await expect(field).toHaveValue('cuboid');

    // INT-122: the text is still there when the panel opens again, the cursor
    // stands behind it, and typing adds to it.
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(panel).toHaveCount(0);
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('cuboid');
    await page.keyboard.type('cuboid');
    await expect(field).toHaveValue('cuboidcuboid');
    await expect(panel.getByText('No results')).toBeVisible();
    await expect(tree.getByRole('treeitem')).toHaveCount(0);

    // Clearing brings back the tree as it was before the search (ADD-12).
    await panel.getByRole('button', { name: 'Clear search' }).click();
    await expect(field).toBeFocused();
    await expect(tree.getByRole('treeitem')).toHaveCount(13);
    await expect(row(tree, 'Axial Skeleton')).toHaveAttribute('aria-expanded', 'false');
  });

  test('finds a structure by another name, by its Latin name and through a slip of the keys', async ({
    page,
  }) => {
    // Our additions to what the reference was seen to do (DR-32).
    await openModel(page);
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    const panel = treePanel(page);
    const tree = panel.getByRole('tree', { name: 'Structures' });
    const field = panel.getByRole('searchbox', { name: 'Search this model' });

    await field.fill('kneecap');
    // The group of the name, and in it the bone with the name it was found
    // by. That name stands in the row, so the row is called by it as well.
    await expect(row(tree, 'Patella (Left)')).toHaveCount(1);
    await expect(row(tree, 'Patella (Left) Kneecap')).toBeVisible();
    await field.fill('caput femoris');
    await expect(row(tree, 'Head of Femur (Left) Caput femoris')).toBeVisible();
    await expect(panel.getByText('Nothing matches as typed')).toHaveCount(0);

    await field.fill('humerous');
    await expect(
      panel.getByText('Nothing matches as typed. Showing the closest names.'),
    ).toBeVisible();
    await expect(row(tree, 'Humerus (Left)')).toHaveCount(2);

    // Escape in the field first empties it; the panel stays.
    await field.press('Escape');
    await expect(field).toHaveValue('');
    await expect(panel).toBeVisible();
    await expect(tree.getByRole('treeitem')).toHaveCount(11);
  });
});

test.describe('rows of the anatomy tree', () => {
  test('bring the selected row to the top and scroll sideways for deep rows', async ({ page }) => {
    await openModel(page);
    const tree = await openTree(page, LEFT_THIGH);
    const scroller = scrollerOf(tree);
    const thigh = row(tree, 'Bones of Thigh & Leg (Left)');
    await clickRow(thigh);
    await expect(page.getByRole('region', { name: 'Bones of Thigh & Leg (Left)' })).toBeVisible();
    // INT-053: after a selection the row stands at the top of the tree.
    const atThigh = await treeScrollSettled(tree);
    expect(atThigh.top).toBeGreaterThan(100);
    const offset = await offsetIn(scroller, thigh);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset).toBeLessThanOrEqual(8);

    // Opening a row does not move the tree; only a selection does.
    const femurRows = row(tree, 'Femur (Left)');
    await femurRows.locator('[data-tree-toggle]').click();
    await expect(femurRows).toHaveCount(2);
    expect((await treeScrollSettled(tree)).top).toBe(atThigh.top);
    const head = row(tree, 'Head of Femur (Left)');
    await clickRow(head);
    await expect(page.getByRole('region', { name: 'Head of Femur (Left)' })).toBeVisible();
    expect((await treeScrollSettled(tree)).top).toBeGreaterThan(atThigh.top);
    expect(await offsetIn(scroller, head)).toBeLessThanOrEqual(8);

    // INT-057: rows that lie deep make the tree wider than the panel. A long
    // name wraps; it is not cut off.
    const field = treePanel(page).getByRole('searchbox', { name: 'Search this model' });
    await field.fill('cuboid articular surface');
    const deep = row(tree, 'Cuboid Articular Surface of Calcaneus (Left)');
    await expect(deep).toBeVisible();
    await expect(tree.getByRole('treeitem')).toHaveCount(14);
    const size = await scroller.evaluate((element) => ({
      scroll: element.scrollWidth,
      client: element.clientWidth,
    }));
    expect(size.scroll).toBeGreaterThan(size.client);
    const label = deep.locator('[data-tree-text]');
    const oneLine = row(tree, 'Skeletal System').locator('[data-tree-text]');
    expect((await label.boundingBox())!.height).toBeGreaterThan(
      (await oneLine.boundingBox())!.height + 12,
    );

    // Selecting it scrolls sideways, just far enough to show its name.
    await clickRow(deep);
    await expect(
      page.getByRole('region', { name: 'Cuboid Articular Surface of Calcaneus (Left)' }),
    ).toBeVisible();
    expect((await treeScrollSettled(tree)).left).toBeGreaterThan(0);
    const text = (await label.boundingBox())!;
    const view = (await scroller.boundingBox())!;
    expect(text.x).toBeGreaterThanOrEqual(view.x);
    expect(text.x + text.width).toBeLessThanOrEqual(view.x + view.width);
    // ...and a row at the left edge brings the tree back.
    await clickRow(row(tree, 'Skeletal System'));
    await expect(page.getByRole('region', { name: 'Skeletal System' })).toBeVisible();
    expect((await treeScrollSettled(tree)).left).toBe(0);
  });

  test('have an eye that hides and shows their structures', async ({ page }) => {
    await openModel(page);
    const tree = await openTree(page, VISCEROCRANIUM);
    const mandible = row(tree, 'Mandible').first();
    const hide = mandible.getByRole('button', { name: 'Hide Mandible' });
    // INT-045: the eye and the menu button appear while the pointer is on the row.
    const away = await emptySpot(page);
    await page.mouse.move(away.x, away.y);
    await expect(hide).toBeHidden();
    await mandible.hover();
    await expect(hide).toBeVisible();
    await expect(mandible.getByRole('button', { name: 'More options for Mandible' })).toBeVisible();
    await expect(hide).toHaveAttribute('title', 'Hide');
    expect(await findOnScreen(page, 'bone.mandible')).not.toBeNull();

    // INT-056: one click hides the structure and the tooltip turns to "Show".
    await hide.click();
    const show = mandible.getByRole('button', { name: 'Show Mandible' });
    await expect(show).toHaveAttribute('title', 'Show');
    await expect.poll(() => findOnScreen(page, 'bone.mandible')).toBeNull();
    // The eye is not the row: nothing got selected.
    await expect(pathOf(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Hide Mandible (Ctrl+Z)',
    );

    // A hidden row keeps its crossed eye and its menu button in sight (F-29,
    // ADD-65), and the rows above it show that they are shown in part (INT-105).
    await page.mouse.move(away.x, away.y);
    await expect(show).toBeVisible();
    await expect(mandible.getByRole('button', { name: 'More options for Mandible' })).toBeVisible();
    const group = row(tree, 'Bones of Viscerocranium');
    const groupEye = group.getByRole('button', { name: 'Show Bones of Viscerocranium' });
    await expect(groupEye).toBeVisible();
    await expect(groupEye).toHaveAttribute('data-eye', 'partly');
    const greyed = await mandible.evaluate((element) => getComputedStyle(element).color);
    const plain = await group.evaluate((element) => getComputedStyle(element).color);
    expect(greyed).not.toBe(plain);

    // A second click shows it again.
    await show.click();
    await expect.poll(() => findOnScreen(page, 'bone.mandible')).not.toBeNull();
    await expect(mandible.getByRole('button', { name: 'Hide Mandible' })).toHaveAttribute(
      'title',
      'Hide',
    );
    await expect(group.getByRole('button', { name: 'Hide Bones of Viscerocranium' })).toBeHidden();
  });

  test('keep the keyboard after a click on the eye, and show the row the keyboard goes to', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, VISCEROCRANIUM);
    const scroller = scrollerOf(tree);
    const mandible = row(tree, 'Mandible').first();
    await mandible.hover();
    await mandible.getByRole('button', { name: 'Hide Mandible' }).click();
    // The eye is not a stop of the keyboard: the row it belongs to has the
    // focus, and the arrow keys go on from there.
    await expect(mandible).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(mandible).not.toBeFocused();
    const focused = tree.locator('[role="treeitem"]:focus');
    await expect(focused).toHaveCount(1);
    // The row the keyboard is on shows its controls without the pointer.
    const away = await emptySpot(page);
    await page.mouse.move(away.x, away.y);
    await expect(focused.locator('[data-row-menu]')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(mandible).toBeFocused();
    await expect(focused).toHaveCount(1);

    // INT-057: a deep row moves the tree sideways...
    const field = treePanel(page).getByRole('searchbox', { name: 'Search this model' });
    await field.fill('cuboid articular surface');
    const deep = row(tree, 'Cuboid Articular Surface of Calcaneus (Left)');
    await clickRow(deep);
    await expect(
      page.getByRole('region', { name: 'Cuboid Articular Surface of Calcaneus (Left)' }),
    ).toBeVisible();
    expect((await treeScrollSettled(tree)).left).toBeGreaterThan(0);
    // ...and the keyboard brings it back for the rows that begin further left.
    await expect(deep).toBeFocused();
    await page.keyboard.press('Home');
    await expect(row(tree, 'Skeletal System')).toBeFocused();
    expect((await treeScrollSettled(tree)).left).toBe(0);
    // Every step shows the row it goes to: all of its height, and where it begins.
    for (let step = 0; step < 10; step += 1) {
      await page.keyboard.press('ArrowDown');
      await treeScrollSettled(tree);
      const view = (await scroller.boundingBox())!;
      const box = (await focused.boundingBox())!;
      const begins = (await focused
        .locator('[data-tree-toggle], :scope > :first-child')
        .first()
        .boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(view.y);
      expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height);
      expect(begins.x).toBeGreaterThanOrEqual(view.x);
      expect(begins.x + begins.width).toBeLessThanOrEqual(view.x + view.width);
    }
    expect((await treeScrollSettled(tree)).left).toBeGreaterThan(0);
  });

  test('draw a long list only around the part in view', async ({ page }) => {
    // DR-31. The letter "t" is in almost every name of the skeleton, so one
    // key lists nearly everything.
    // The tree watches its own size while it draws rows in and out. If that
    // drawing changed the size it watches, the browser would report an error
    // on the window, which the console does not show by itself.
    await page.addInitScript(() => {
      window.addEventListener('error', (event) => {
        console.error(`window error: ${event.message}`);
      });
    });
    await openModel(page);
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    const panel = treePanel(page);
    const tree = panel.getByRole('tree', { name: 'Structures' });
    const scroller = scrollerOf(tree);
    const rows = tree.getByRole('treeitem');
    const gaps = tree.locator('[data-tree-gap]');
    await panel.getByRole('searchbox', { name: 'Search this model' }).fill('t');
    await expect(tree).toHaveAttribute('data-row-count', /^\d{3,}$/);
    const listed = Number(await tree.getAttribute('data-row-count'));
    expect(listed).toBeGreaterThan(500);
    const drawn = await rows.count();
    expect(drawn).toBeGreaterThan(10);
    expect(drawn).toBeLessThan(120);
    // The rows that are not drawn keep their room: one gap, below the rows.
    await expect(gaps).toHaveCount(1);
    expect(await scroller.evaluate((element) => element.scrollHeight)).toBeGreaterThan(listed * 30);

    // The keyboard reaches the last row, which is drawn for it, and the first again.
    await rows.first().focus();
    await page.keyboard.press('End');
    const lastChild = tree.locator(':scope > :last-child');
    await expect(lastChild).toHaveAttribute('role', 'treeitem');
    await expect(lastChild).toBeFocused();
    await treeScrollSettled(tree);
    expect(
      await scroller.evaluate(
        (element) => element.scrollHeight - element.clientHeight - element.scrollTop,
      ),
    ).toBeLessThanOrEqual(1);

    // Upwards from there with the wheel, through rows that were never drawn.
    // Some have two lines and come out higher than the tree had assumed; the
    // rows in view must still move by just the distance scrolled (D-51).
    const view = (await scroller.boundingBox())!;
    await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
    let grown = 0;
    for (let step = 0; step < 10; step += 1) {
      const before = await scroller.evaluate((element) => {
        const top = element.getBoundingClientRect().top;
        const marker = [...element.querySelectorAll('[role="treeitem"]')].find(
          (item) => item.getBoundingClientRect().top > top + 20,
        );
        return {
          label: marker?.getAttribute('aria-labelledby') ?? '',
          top: marker?.getBoundingClientRect().top ?? Number.NaN,
          height: element.scrollHeight,
        };
      });
      await page.mouse.wheel(0, -160);
      await treeScrollSettled(tree);
      const after = await scroller.evaluate(
        (element, label) => ({
          top:
            element.querySelector(`[aria-labelledby="${label}"]`)?.getBoundingClientRect().top ??
            Number.NaN,
          height: element.scrollHeight,
        }),
        before.label,
      );
      expect(Math.abs(after.top - before.top - 160)).toBeLessThanOrEqual(2);
      grown += after.height - before.height;
    }
    // The check says something only because rows did come out higher.
    expect(grown).toBeGreaterThan(0);

    await page.keyboard.press('Home');
    await expect(rows.first()).toBeFocused();
    expect((await treeScrollSettled(tree)).top).toBe(0);
    expect(await rows.count()).toBeLessThan(120);

    // Scrolling draws the rows of the place the tree comes to.
    await scroller.evaluate((element) => {
      element.scrollTo({ top: 9000, behavior: 'instant' });
    });
    const rowAtMiddle = (): Promise<string | null> =>
      scroller.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + 40, box.top + box.height / 2);
        return hit?.closest('[role="treeitem"]')?.getAttribute('aria-labelledby') ?? null;
      });
    await expect.poll(rowAtMiddle).not.toBeNull();
    const middle = tree.locator(`[aria-labelledby="${(await rowAtMiddle())!}"]`);

    // INT-053: a row chosen there goes to the top of the tree, as in a short list.
    await clickRow(middle);
    await expect(middle).toHaveAttribute('aria-selected', 'true');
    await treeScrollSettled(tree);
    const offset = await offsetIn(scroller, middle);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset).toBeLessThanOrEqual(8);

    // The selected row stays drawn when the tree is far away from it, between
    // the room of the rows before it and of those after it.
    await scroller.evaluate((element) => {
      element.scrollTo({ top: 0, behavior: 'instant' });
    });
    await expect(rows.first()).toBeInViewport();
    await expect(gaps).toHaveCount(2);
    await expect(middle).toHaveAttribute('aria-selected', 'true');
    await expect(middle).not.toBeInViewport();
    expect(await rows.count()).toBeLessThan(120);

    // Opened again, the panel keeps its text (INT-122) and the tree stands at
    // the selected row at once, far down the list.
    await panel.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    await expect(tree).toHaveAttribute('data-row-count', String(listed));
    const selected = tree.locator('[role="treeitem"][aria-selected="true"]');
    await expect(selected).toBeInViewport();
    expect((await treeScrollSettled(tree)).top).toBeGreaterThan(5000);
    const again = await offsetIn(scroller, selected);
    expect(again).toBeGreaterThanOrEqual(0);
    expect(again).toBeLessThanOrEqual(8);

    // The Tab key goes from the search field to the one row of the tree that
    // is in the tab order: the selected one, here far below the rows in view.
    // The tree goes there at once. Left to the browser, it would glide
    // towards the place the row has now, which moves while the rows on the
    // way are drawn and measured, and stop short of it.
    await scroller.evaluate((element) => {
      element.scrollTo({ top: 0, behavior: 'instant' });
    });
    await expect(rows.first()).toBeInViewport();
    await expect(selected).not.toBeInViewport();
    await panel.getByRole('searchbox', { name: 'Search this model' }).focus();
    for (let press = 0; press < 6; press += 1) {
      await page.keyboard.press('Tab');
      if (await selected.evaluate((element) => element === document.activeElement)) break;
    }
    await expect(selected).toBeFocused();
    await treeScrollSettled(tree);
    // All of its height, and where it begins. (A row is as wide as the whole
    // tree, which is wider than the panel: its far end is never all in sight.)
    const panelBox = (await scroller.boundingBox())!;
    const rowBox = (await selected.boundingBox())!;
    const begins = (await selected
      .locator('[data-tree-toggle], :scope > :first-child')
      .first()
      .boundingBox())!;
    expect(rowBox.y).toBeGreaterThanOrEqual(panelBox.y);
    expect(rowBox.y + rowBox.height).toBeLessThanOrEqual(panelBox.y + panelBox.height);
    expect(begins.x).toBeGreaterThanOrEqual(panelBox.x);
    expect(begins.x + begins.width).toBeLessThanOrEqual(panelBox.x + panelBox.width);

    // Whether the tree glides follows the system, and the choice in Settings
    // overrules the system both ways.
    const behaviour = (): Promise<string> =>
      scroller.evaluate((element) => getComputedStyle(element).scrollBehavior);
    const choose = (choice: 'on' | 'off'): Promise<void> =>
      page.evaluate((value) => {
        document.documentElement.dataset.reducedMotion = value;
      }, choice);
    expect(await behaviour()).toBe('smooth');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await behaviour()).toBe('auto');
    await choose('off');
    expect(await behaviour()).toBe('smooth');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await choose('on');
    expect(await behaviour()).toBe('auto');
  });

  test('have a menu, which fades a structure and is reached from the keyboard too', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, ['Skeletal System', 'Axial Skeleton', 'Bones of Thorax']);
    const sternum = row(tree, 'Sternum');
    await sternum.hover();
    await sternum.getByRole('button', { name: 'More options for Sternum' }).click();
    const menu = page.getByRole('menu', { name: 'Options for Sternum' });
    // The four entries of the reference (INT-123).
    await expect(menu.locator('[role^="menuitem"]')).toHaveText([
      'Hide',
      'Hide others',
      'Fade',
      'Fade others',
    ]);
    await menu.getByRole('menuitemcheckbox', { name: 'Fade', exact: true }).click();
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Fade Sternum (Ctrl+Z)',
    );
    // The keyboard goes on from the row.
    await expect(sternum).toBeFocused();

    // From the keyboard: the first entry has the focus, and the arrow keys go
    // from one to the next.
    await page.keyboard.press('Shift+F10');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitemcheckbox', { name: 'Hide', exact: true })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitemcheckbox', { name: 'Hide others' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const fade = menu.getByRole('menuitemcheckbox', { name: 'Fade', exact: true });
    await expect(fade).toBeFocused();
    // The entry is marked while the fading lasts; choosing it again ends it.
    await expect(fade).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Show Sternum (Ctrl+Z)',
    );
    await expect(sternum).toBeFocused();
  });

  test('close with their menu, the tree and the selection on one Escape', async ({ page }) => {
    // INT-123 and INT-124, as recorded: the Skeletal System row selected, its
    // menu opened, then Escape.
    await openModel(page);
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    const panel = treePanel(page);
    const system = row(panel.getByRole('tree', { name: 'Structures' }), 'Skeletal System');
    await clickRow(system);
    const sheet = page.getByRole('region', { name: 'Skeletal System' });
    await expect(sheet).toBeVisible();
    // A whole system cannot be hidden, only faded.
    const actions = page.getByRole('group', { name: 'Visibility of the selection' });
    await expect(actions.getByRole('button', { name: 'Hide' })).toBeDisabled();
    await expect(actions.getByRole('button', { name: 'Fade' })).toBeEnabled();
    await system.getByRole('button', { name: 'More options for Skeletal System' }).click();
    const menu = page.getByRole('menu', { name: 'Options for Skeletal System' });
    await expect(menu.locator('[role^="menuitem"]:not([aria-disabled="true"])')).toHaveText([
      'Fade',
    ]);

    // The row has shown the whole skeleton, from behind (research screenshots
    // 12_35 and 12_36). Escape leaves the view there (12_37).
    const before = await settledPose(page);
    expect(turnBetween(directionOf(before).turn, 180)).toBeLessThan(0.01);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(panel).toHaveCount(0);
    await expect(sheet).toHaveCount(0);
    await expect(pathOf(page)).toHaveCount(0);
    // The view stays where it was.
    expectPoseClose(await settledPose(page), before);
    await expect(page.getByRole('button', { name: 'Anatomy Tree' })).toBeFocused();
  });

  test('share the panel with a Mapped tab that is not decided yet', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Anatomy Tree' }).click();
    const panel = treePanel(page);
    await expect(panel.getByRole('tab', { name: 'Structures' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await panel.getByRole('tab', { name: 'Mapped' }).click();
    await expect(panel.getByRole('tree')).toHaveCount(0);
    await expect(panel.getByRole('tabpanel', { name: 'Mapped' })).toContainText('Not decided yet');
    await panel.getByRole('tab', { name: 'Structures' }).click();
    await expect(panel.getByRole('tree', { name: 'Structures' })).toBeVisible();
  });
});

test.describe('selection sheet and path', () => {
  test('leave the tree room for its rows in a small window', async ({ page }) => {
    // The window the reference was recorded in (ADD-56), with a section of the
    // selection open: the sheet gives way, and the tree can still be used.
    await page.setViewportSize({ width: 882, height: 693 });
    await openModel(page);
    const tree = await openTree(page, ['Skeletal System']);
    await clickRow(row(tree, 'Skeletal System'));
    await page.getByRole('tab', { name: 'Description', exact: true }).click();
    const sheet = page.getByRole('region', { name: 'Skeletal System' });
    await expect(sheet).toBeVisible();
    await openTree(page, ['Axial Skeleton', 'Bones of Head']);
    const panel = await page.getByRole('region', { name: 'Anatomy Tree' }).boundingBox();
    const below = await sheet.boundingBox();
    if (!panel || !below) throw new Error('No tree or no sheet');
    expect(panel.y + panel.height).toBeLessThanOrEqual(below.y);
    expect(below.y + below.height).toBeLessThanOrEqual(693.5);
    expect(below.height).toBeGreaterThan(250);
  });

  test('show the other names of a structure, and a click on empty space closes them with the selection', async ({
    page,
  }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    const sheet = page.getByRole('region', { name: 'Femur (Left)' });
    // The Latin name stands in brackets under the name (research screenshot 12_02).
    await expect(sheet.locator('[lang="la"]')).toHaveText('(Femur)');
    // The sheet is about as high as the reference's, which measures 156 (ADD-55).
    const height = (await sheet.boundingBox())!.height;
    expect(height).toBeGreaterThan(140);
    expect(height).toBeLessThan(165);
    // Every tab has a picture above its name.
    const tab = sheet.getByRole('tab', { name: 'Description' });
    const icon = (await tab.locator('svg').boundingBox())!;
    const text = (await tab.boundingBox())!;
    expect(icon.y + icon.height).toBeLessThan(text.y + text.height - 10);
    expect(Math.abs(icon.x + icon.width / 2 - (text.x + text.width / 2))).toBeLessThan(2);

    // INT-120: the button beside the name opens the other names.
    await sheet.getByRole('button', { name: 'Alternative names' }).click();
    const names = page.getByRole('dialog', { name: 'Names of Femur (Left)' });
    await expect(names.getByRole('heading', { name: 'Alternative names' })).toBeVisible();
    await expect(names.getByRole('listitem')).toHaveText(['Thigh Bone']);
    await expect(names.getByRole('button', { name: 'Hear the name Femur (Left)' })).toBeVisible();

    // INT-121: a click on empty space closes them and the selection.
    const empty = await emptySpot(page);
    await page.mouse.click(empty.x, empty.y);
    await expect(names).toHaveCount(0);
    await expect(sheet).toHaveCount(0);

    // A structure with one name has the speaker in that place (INT-053).
    // Hearing the name belongs to Phase 6.
    await clickStructure(page, 'bone.frontal-bone');
    const frontal = page.getByRole('region', { name: 'Frontal Bone' });
    await expect(frontal.getByRole('button', { name: 'Alternative names' })).toHaveCount(0);
    const speaker = frontal.getByRole('button', { name: 'Hear the name Frontal Bone' });
    await expect(speaker).toHaveAttribute('aria-disabled', 'true');
    // It says so when it is used; the keyboard reaches it like any button.
    await speaker.focus();
    await page.keyboard.press('Enter');
    // The exact text: for a moment the message is also in a line for screen
    // readers, together with its title.
    await expect(
      page.getByText('Hearing the name is planned for Phase 6.', { exact: true }),
    ).toBeVisible();
  });

  test('keep the path when a level above is chosen', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    const path = pathOf(page);
    await expect(path).toHaveCount(7);
    await expect(path.nth(6)).toHaveAttribute('aria-current', 'location');
    // The levels are not separated by a sign; the selected one is filled.
    const filled = await path
      .nth(6)
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    const plain = await path
      .nth(0)
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(filled).not.toBe(plain);
    expect(await path.nth(0).evaluate((element) => getComputedStyle(element).textTransform)).toBe(
      'uppercase',
    );

    // Research screenshot 12_35: with Skeletal System chosen, the path still
    // runs down to the femur.
    await path.nth(0).click();
    await expect(page.getByRole('region', { name: 'Skeletal System' })).toBeVisible();
    await expect(path).toHaveText([
      'Skeletal System',
      'Appendicular',
      'Lower Limb',
      'Free Part of Lower Limb',
      'Thigh & Leg',
      'Femur (Left)',
      'Femur (Left)',
    ]);
    await expect(path.nth(0)).toHaveAttribute('aria-current', 'location');
    await expect(path.nth(6)).not.toHaveAttribute('aria-current');
    // The lower levels still lead back.
    await path.nth(6).click();
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
    await expect(path.nth(6)).toHaveAttribute('aria-current', 'location');

    // Another structure starts a new path. Home first: it clears the selection
    // and shows the whole body again.
    await settledPose(page);
    await page.getByRole('button', { name: 'Home' }).click();
    await expect(path).toHaveCount(0);
    await settledPose(page);
    await clickStructure(page, 'bone.sternum');
    await expect(path).toHaveText(['Skeletal System', 'Axial', 'Thorax', 'Sternum']);
  });
});
