import type { Locator, Page } from '@playwright/test';
import {
  ALL_MESH_IDS,
  clickRow,
  clickStructure,
  DEFAULT_POSE,
  displayCounts,
  displayOf,
  distanceOf,
  emptySpot,
  expect,
  expectPoseClose,
  fadeCount,
  meshIdsOf,
  openModel,
  openTree,
  picture,
  pictureDifference,
  settledPose,
  test,
  treeRow as row,
  treeScrollSettled,
} from './support.ts';

/** Every mesh of the model. */
const TOTAL = ALL_MESH_IDS.length;
/** A bone and its joint surfaces: what is hidden, faded and kept together (ADD-64). */
const FEMUR = meshIdsOf('group.femur.left');
const ALL_SHOWN = { visible: TOTAL, faded: 0, hidden: 0 };
const BADGED = 'Skeletal, Bone, some structures are hidden or faded';

const VISCEROCRANIUM = [
  'Skeletal System',
  'Axial Skeleton',
  'Bones of Head',
  'Bones of Cranium',
  'Bones of Viscerocranium',
];
const LEFT_THIGH = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Lower Limb (Left)',
  'Bones of Free Part of Lower Limb (Left)',
  'Bones of Thigh & Leg (Left)',
];

const systemButton = (page: Page, state: 'Bone' | 'Off'): Locator =>
  page.getByRole('button', { name: `Skeletal, ${state}`, exact: true });
const layerControl = (page: Page): Locator => page.getByRole('dialog', { name: 'Skeletal layers' });
const toolbar = (page: Page): Locator =>
  page.getByRole('group', { name: 'Visibility of the selection' });
const hideButton = (page: Page): Locator =>
  toolbar(page).getByRole('button', { name: 'Hide', exact: true });
const fadeButton = (page: Page): Locator =>
  toolbar(page).getByRole('button', { name: 'Fade', exact: true });
const othersButton = (page: Page): Locator =>
  toolbar(page).getByRole('button', { name: /^More visibility options/ });
const othersMenu = (page: Page): Locator =>
  page.getByRole('menu', { name: 'The other structures' });
const undoButton = (page: Page): Locator => page.getByRole('button', { name: 'Undo' });
const pathOf = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Location of the selection' }).getByRole('button');
const allOffNote = (page: Page): Locator =>
  page.getByRole('status').filter({ hasText: 'Nothing is switched on' });

/** Chooses an entry of the menu beside HIDE and FADE. */
async function chooseOthers(page: Page, name: 'Hide others' | 'Fade others'): Promise<void> {
  await othersButton(page).click();
  await othersMenu(page).getByRole('menuitemcheckbox', { name }).click();
  await expect(othersMenu(page)).toHaveCount(0);
}

/** Presses the eye of a tree row, which shows only while the pointer is on the row. */
async function pressEye(item: Locator, name: string): Promise<void> {
  await item.hover();
  await item.getByRole('button', { name }).click();
}

/** The canvas that holds the picture as it was while a change is faded; it has no size otherwise. */
const keptPicture = (page: Page): Locator =>
  page.getByTestId('viewport').locator(':scope > canvas');
/** The part of the 3D view with the skull and the top of the chest. No popup and no note lies on it. */
const HEAD_AND_CHEST = { left: 0.44, top: 0.07, right: 0.61, bottom: 0.3 };

/**
 * Holds every fade at its start, so that a test can look at it. (Made to last
 * instead, a fade would keep the software renderer of the test browser busy
 * with every frame.)
 */
async function holdFades(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its element below
    const original = Element.prototype.animate;
    Element.prototype.animate = function held(keyframes, options) {
      const animation = original.call(this, keyframes, options);
      animation.pause();
      return animation;
    };
  });
}

test.describe('a change of what is shown', () => {
  test('is a fade from the picture as it was to the new one', async ({ page }) => {
    // ADD-74, INT-024.
    await holdFades(page);
    await openModel(page);
    const view = page.getByTestId('viewport');
    const before = await picture(page);
    const shownBefore = await view.screenshot();
    expect(before.bone).toBeGreaterThan(0.02);
    expect(await fadeCount(page)).toBe(0);
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);

    await systemButton(page, 'Bone').click();
    await layerControl(page).getByRole('button', { name: 'Show fewer layers' }).click();
    await expect(systemButton(page, 'Off')).toBeVisible();
    // The model is in its new state at once: nothing of it is drawn any more.
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('hidden');
    expect(await fadeCount(page)).toBe(1);
    // What is seen is still the skeleton, exactly as it was: its picture lies
    // over the view, to be faded out. (A kept picture that is a little off in
    // colour or in place would be seen as a jump where the fade begins.)
    await expect(keptPicture(page)).not.toHaveJSProperty('width', 0);
    await expect(keptPicture(page)).toHaveCSS('opacity', '1');
    const held = await view.screenshot();
    expect(await pictureDifference(page, shownBefore, held, HEAD_AND_CHEST)).toBeLessThan(1);

    // Half-way it is half as strong.
    await keptPicture(page).evaluate((canvas) => {
      for (const animation of canvas.getAnimations()) animation.currentTime = 125;
    });
    await expect(keptPicture(page)).toHaveCSS('opacity', '0.5');
    const halfWay = await view.screenshot();
    const half = await pictureDifference(page, shownBefore, halfWay, HEAD_AND_CHEST);

    // With the fade over, the kept picture is gone and the view is empty.
    await keptPicture(page).evaluate((canvas) => {
      for (const animation of canvas.getAnimations()) animation.finish();
    });
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);
    await expect.poll(async () => (await picture(page)).bone).toBeLessThan(0.001);
    const gone = await pictureDifference(
      page,
      shownBefore,
      await view.screenshot(),
      HEAD_AND_CHEST,
    );
    expect(gone).toBeGreaterThan(10);
    expect(half).toBeGreaterThan(gone * 0.4);
    expect(half).toBeLessThan(gone * 0.6);
  });

  test('is faded whatever makes it, and a selection alone is not', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await settledPose(page);
    expect(await fadeCount(page)).toBe(0);

    await fadeButton(page).click();
    await expect.poll(() => fadeCount(page)).toBe(1);
    await hideButton(page).click();
    await expect.poll(() => fadeCount(page)).toBe(2);
    await chooseOthers(page, 'Fade others');
    await expect.poll(() => fadeCount(page)).toBe(3);
    await undoButton(page).click();
    await expect.poll(() => fadeCount(page)).toBe(4);
    await page.keyboard.press('Control+y');
    await expect.poll(() => fadeCount(page)).toBe(5);
    await chooseOthers(page, 'Hide others');
    await expect.poll(() => fadeCount(page)).toBe(6);
    // A moment later the view is at rest and nothing lies over it.
    await settledPose(page);
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);

    // Closing a selection that has "Hide others" in force ends the command and
    // changes nothing that is shown: only the tint goes, and that at once.
    await page.keyboard.press('Escape');
    await expect(toolbar(page)).toHaveCount(0);
    await settledPose(page);
    expect(await displayCounts(page)).toEqual({
      visible: FEMUR.length,
      faded: 0,
      hidden: TOTAL - FEMUR.length,
    });
    expect(await fadeCount(page)).toBe(6);
    // Neither does selecting what is left again.
    await clickStructure(page, 'bone.femur.left');
    await expect(toolbar(page)).toBeVisible();
    await settledPose(page);
    expect(await fadeCount(page)).toBe(6);
  });

  test('goes on from what is seen when a second change comes during the fade', async ({ page }) => {
    // Our design: two quick steps must not make the picture jump.
    await holdFades(page);
    await openModel(page);
    const view = page.getByTestId('viewport');
    const skeleton = await view.screenshot();
    await systemButton(page, 'Bone').click();
    const control = layerControl(page);
    await control.getByRole('button', { name: 'Show fewer layers' }).click();
    await expect.poll(() => fadeCount(page)).toBe(1);
    // The first fade, half-way: the skeleton at half strength over the empty view.
    await keptPicture(page).evaluate((canvas) => {
      for (const animation of canvas.getAnimations()) animation.currentTime = 125;
    });
    await expect(keptPicture(page)).toHaveCSS('opacity', '0.5');
    const halfWay = await view.screenshot();
    const half = await pictureDifference(page, skeleton, halfWay, HEAD_AND_CHEST);
    expect(half).toBeGreaterThan(5);

    // The system comes back while that fade is still running.
    await control.getByRole('button', { name: 'Show more layers' }).click();
    await expect.poll(() => fadeCount(page)).toBe(2);
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('visible');
    // The new fade starts from the picture that was on the screen: no jump to
    // the empty view, and none to the full skeleton.
    await expect(keptPicture(page)).toHaveCSS('opacity', '1');
    const carriedOn = await view.screenshot();
    expect(await pictureDifference(page, halfWay, carriedOn, HEAD_AND_CHEST)).toBeLessThan(1.5);

    // And it ends at the skeleton.
    await keptPicture(page).evaluate((canvas) => {
      for (const animation of canvas.getAnimations()) animation.finish();
    });
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);
    await expect
      .poll(async () => pictureDifference(page, skeleton, await view.screenshot(), HEAD_AND_CHEST))
      .toBeLessThan(1);
  });

  test('lets the picture as it was go as soon as the user moves the view', async ({ page }) => {
    // The kept picture stands still; over a view that moves it would hang in the air.
    await holdFades(page);
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await settledPose(page);
    const spot = await emptySpot(page);

    // The wheel.
    await fadeButton(page).click();
    await expect(keptPicture(page)).not.toHaveJSProperty('width', 0);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.wheel(0, -100);
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);

    // A key that turns the view.
    await hideButton(page).click();
    await expect(keptPicture(page)).not.toHaveJSProperty('width', 0);
    await page.getByRole('application').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);

    // A press on the view.
    await hideButton(page).click();
    await expect(keptPicture(page)).not.toHaveJSProperty('width', 0);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);
    await page.mouse.up();
  });

  test('is immediate for someone who asked for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await hideButton(page).click();
    await expect.poll(() => displayOf(page, 'bone.femur.left')).toBe('hidden');
    await fadeButton(page).click();
    await expect.poll(() => displayOf(page, 'bone.femur.left')).toBe('faded');
    expect(await fadeCount(page)).toBe(0);
    await expect(keptPicture(page)).toHaveJSProperty('width', 0);
  });
});

test.describe('layers of a body system', () => {
  test('are stepped in a narrow control that rises from the system button', async ({ page }) => {
    await openModel(page);
    const on = systemButton(page, 'Bone');
    const off = systemButton(page, 'Off');
    await on.click();
    const control = layerControl(page);
    const more = control.getByRole('button', { name: 'Show more layers' });
    const fewer = control.getByRole('button', { name: 'Show fewer layers' });
    await expect(fewer).toBeVisible();

    // ADD-57: a column as wide as its button, right above it, plus over minus.
    const buttonBox = (await on.boundingBox())!;
    const box = (await control.boundingBox())!;
    expect(Math.abs(box.width - buttonBox.width)).toBeLessThan(1.5);
    expect(Math.abs(box.x - buttonBox.x)).toBeLessThan(1.5);
    expect(box.y + box.height).toBeLessThanOrEqual(buttonBox.y + 0.5);
    expect(buttonBox.y - (box.y + box.height)).toBeLessThan(8);
    expect((await more.boundingBox())!.y).toBeLessThan((await fewer.boundingBox())!.y);

    // ADD-58: at its top step the system cannot show more. The button says so, and a press does nothing.
    await expect(more).toHaveAttribute('aria-disabled', 'true');
    await more.click({ force: true });
    await expect(on).toBeVisible();
    await expect(undoButton(page)).toHaveCount(0);

    // Minus switches the system off, and the control stays open (ADD-57).
    await fewer.click();
    await expect(off).toBeVisible();
    await expect(fewer).toHaveAttribute('aria-disabled', 'true');
    await expect(more).not.toHaveAttribute('aria-disabled', 'true');
    await expect.poll(() => displayCounts(page)).toEqual({ visible: 0, faded: 0, hidden: TOTAL });
    // ADD-59: the empty view says that nothing is on, and what to do.
    await expect(allOffNote(page)).toBeVisible();
    await expect(allOffNote(page)).toContainText('Choose a body system in the bar below');
    expect((await picture(page)).bone).toBeLessThan(0.002);

    // Plus brings it back, and the note goes.
    await more.click();
    await expect(on).toBeVisible();
    await expect(allOffNote(page)).toHaveCount(0);
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);

    // A second click on the system button closes the control.
    await on.click();
    await expect(control).toHaveCount(0);

    // ADD-73: one step back for each press.
    await expect(undoButton(page)).toHaveAttribute('title', 'Undo: Show Skeletal (Ctrl+Z)');
    await undoButton(page).click();
    await expect(off).toBeVisible();
    await expect(undoButton(page)).toHaveAttribute('title', 'Undo: Hide Skeletal (Ctrl+Z)');
    await undoButton(page).click();
    await expect(on).toBeVisible();
    await expect(undoButton(page)).toHaveCount(0);
  });

  test('come back whole after "Off", and Undo goes back step by step', async ({ page }) => {
    // ADD-60.
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await hideButton(page).click();
    await page.keyboard.press('Escape');
    const badged = page.getByRole('button', { name: BADGED });
    await expect(badged).toBeVisible();

    await badged.click();
    const control = layerControl(page);
    await expect(control.getByRole('button', { name: 'Show hidden' })).toBeVisible();
    await control.getByRole('button', { name: 'Show fewer layers' }).click();
    // INT-108: at "Off" there is no badge and nothing to show again.
    await expect(systemButton(page, 'Off')).toBeVisible();
    await expect(control.getByRole('button', { name: 'Show hidden' })).toHaveCount(0);

    await control.getByRole('button', { name: 'Show more layers' }).click();
    await expect(systemButton(page, 'Bone')).toBeVisible();
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);

    // Undo: first to "Off", then to the skeleton with the same bone hidden and the badge.
    await page.keyboard.press('Control+z');
    await expect(systemButton(page, 'Off')).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(badged).toBeVisible();
    await expect
      .poll(() => displayCounts(page))
      .toEqual({ visible: TOTAL - FEMUR.length, faded: 0, hidden: FEMUR.length });
  });

  test('carry a badge for what is faded too, and "Show hidden" brings it all back', async ({
    page,
  }) => {
    // ADD-61.
    await openModel(page);
    await clickStructure(page, 'bone.sternum');
    await fadeButton(page).click();
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('faded');
    await page.keyboard.press('Escape');
    // ADD-62: the bone stays faded after the selection is closed.
    await expect(page.getByRole('region', { name: 'Sternum' })).toHaveCount(0);
    expect(await displayOf(page, 'bone.sternum')).toBe('faded');

    await page.getByRole('button', { name: BADGED }).click();
    const control = layerControl(page);
    const showHidden = control.getByRole('button', { name: 'Show hidden' });
    // The third button stands on top of plus and minus.
    expect((await showHidden.boundingBox())!.y).toBeLessThan(
      (await control.getByRole('button', { name: 'Show more layers' }).boundingBox())!.y,
    );
    await showHidden.click();
    await expect.poll(() => displayOf(page, 'bone.sternum')).toBe('visible');
    await expect(systemButton(page, 'Bone')).toBeVisible();
    // The control stays open with plus and minus only, and the keyboard goes on from there.
    await expect(showHidden).toHaveCount(0);
    await expect(control.getByRole('button', { name: 'Show fewer layers' })).toBeFocused();
    await expect(undoButton(page)).toHaveAttribute('title', 'Undo: Show hidden (Ctrl+Z)');
  });

  test('fit side by side in the small window the reference was recorded in', async ({ page }) => {
    // ADD-56: its window of 1102 x 866 on a screen set to 125 % is a page of 882 x 693.
    await page.setViewportSize({ width: 882, height: 693 });
    await openModel(page);
    const bar = page.getByRole('group', { name: 'Body systems' });
    const fits = await bar.evaluate((element) => {
      const buttons = [...element.querySelectorAll('button')];
      const edge = element.getBoundingClientRect();
      const labels = buttons.map((button) => {
        // The name of the system and the line above it that says how it stands.
        const texts = [...button.querySelectorAll(':scope > span:last-child > span')];
        return texts.map((text) => text.getBoundingClientRect());
      });
      let overlaps = 0;
      let outside = 0;
      labels.forEach((own, index) => {
        for (const box of own) {
          if (box.left < edge.left - 0.5 || box.right > edge.right + 0.5) outside += 1;
          for (const next of labels[index + 1] ?? []) {
            if (box.right > next.left - 1 && box.bottom > next.top && next.bottom > box.top) {
              overlaps += 1;
            }
          }
        }
      });
      return {
        count: buttons.length,
        scrolls: element.scrollWidth > element.clientWidth,
        overlaps,
        outside,
        smallest: Math.min(
          ...labels.flat().map((box) => box.height),
          ...buttons.map((button) => button.getBoundingClientRect().width),
        ),
      };
    });
    expect(fits).toMatchObject({ count: 13, scrolls: false, overlaps: 0, outside: 0 });
    // Nothing has collapsed to make room.
    expect(fits.smallest).toBeGreaterThan(8);

    // The layer control keeps the width of its button there as well.
    const on = systemButton(page, 'Bone');
    await on.click();
    const box = (await layerControl(page).boundingBox())!;
    const buttonBox = (await on.boundingBox())!;
    expect(Math.abs(box.width - buttonBox.width)).toBeLessThan(1.5);
    expect(box.x).toBeGreaterThanOrEqual(0);
  });
});

test.describe('hide and fade', () => {
  test('take a structure through its three states, with its joint surfaces', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    const shows = async (state: 'visible' | 'faded' | 'hidden'): Promise<void> => {
      for (const id of FEMUR) await expect.poll(() => displayOf(page, id), id).toBe(state);
    };

    // Our design (not observed): the joint surfaces of a bone fade with it, as they hide with it (ADD-64).
    await fadeButton(page).click();
    await shows('faded');
    await expect(fadeButton(page)).toHaveAttribute('aria-pressed', 'true');

    // ADD-63: HIDE on a faded bone hides it, and FADE is no longer lit.
    await hideButton(page).click();
    await shows('hidden');
    await expect(hideButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(fadeButton(page)).toHaveAttribute('aria-pressed', 'false');
    // The sheet and the path stay on the hidden structure.
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
    await expect(pathOf(page).last()).toHaveText('Femur (Left)');

    // HIDE once more shows it plain, not faded.
    await hideButton(page).click();
    await shows('visible');
    await expect(hideButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(fadeButton(page)).toHaveAttribute('aria-pressed', 'false');

    // One step back for each press (ADD-73).
    await expect(undoButton(page)).toHaveAttribute('title', 'Undo: Show Femur (Left) (Ctrl+Z)');
    await undoButton(page).click();
    await shows('hidden');
    await undoButton(page).click();
    await shows('faded');
  });

  test('leave a faded structure where it can be clicked, and it stays faded', async ({ page }) => {
    // ADD-62.
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await fadeButton(page).click();
    await expect.poll(() => displayOf(page, 'bone.femur.left')).toBe('faded');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toHaveCount(0);
    expect(await displayOf(page, 'bone.femur.left')).toBe('faded');

    await clickStructure(page, 'bone.femur.left');
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
    await expect(fadeButton(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await displayOf(page, 'bone.femur.left')).toBe('faded');
  });
});

test.describe('the other structures', () => {
  test('are faded or hidden from the menu beside HIDE and FADE, which marks what is in force', async ({
    page,
  }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    const before = await settledPose(page);
    const entry = (name: 'Hide others' | 'Fade others'): Locator =>
      othersMenu(page).getByRole('menuitemcheckbox', { name });
    const weightOf = (name: 'Hide others' | 'Fade others'): Promise<number> =>
      entry(name)
        .locator('span')
        .first()
        .evaluate((element) => Number(getComputedStyle(element).fontWeight));

    // ADD-68: the menu opens to the right of its button and lists the two.
    await othersButton(page).click();
    const buttonBox = (await othersButton(page).boundingBox())!;
    const menuBox = (await othersMenu(page).boundingBox())!;
    expect(menuBox.x).toBeGreaterThanOrEqual(buttonBox.x + buttonBox.width);
    await expect(othersMenu(page).locator('[role^="menuitem"]')).toHaveText([
      'Hide others',
      'Fade others',
    ]);
    await entry('Fade others').click();
    await expect
      .poll(() => displayCounts(page))
      .toEqual({ visible: FEMUR.length, faded: TOTAL - FEMUR.length, hidden: 0 });
    for (const id of FEMUR) expect(await displayOf(page, id), id).toBe('visible');
    // ADD-69: the camera does not move.
    expectPoseClose(await settledPose(page), before);
    await expect(othersButton(page)).toHaveAccessibleName(
      'More visibility options, the others are faded',
    );

    // The entry in force is marked and printed in bold.
    await othersButton(page).click();
    await expect(entry('Fade others')).toHaveAttribute('aria-checked', 'true');
    await expect(entry('Hide others')).toHaveAttribute('aria-checked', 'false');
    expect(await weightOf('Fade others')).toBeGreaterThanOrEqual(600);
    expect(await weightOf('Hide others')).toBeLessThan(600);

    // Choosing the other one replaces it: the faded others are hidden now.
    await entry('Hide others').click();
    await expect
      .poll(() => displayCounts(page))
      .toEqual({ visible: FEMUR.length, faded: 0, hidden: TOTAL - FEMUR.length });
    await expect(othersButton(page)).toHaveAccessibleName(
      'More visibility options, the others are hidden',
    );
    expect((await picture(page)).bone).toBeLessThan(0.01);

    // Choosing the one in force ends it.
    await chooseOthers(page, 'Hide others');
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);
    await expect(othersButton(page)).toHaveAccessibleName('More visibility options');
    await expect(undoButton(page)).toHaveAttribute('title', 'Undo: Show others (Ctrl+Z)');
  });

  test('stop being faded when the selection changes or closes, and Undo brings both back', async ({
    page,
  }) => {
    // ADD-69, ADD-73.
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await chooseOthers(page, 'Fade others');
    await expect.poll(async () => (await displayCounts(page)).faded).toBe(TOTAL - FEMUR.length);

    // A faded other can be clicked: it becomes the selection and the fading ends.
    await clickStructure(page, 'bone.sternum');
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);
    await expect(othersButton(page)).toHaveAccessibleName('More visibility options');

    // Closing the selection ends it as well, and leaves no badge. (In this
    // window the system bar is in sight only while no selection is open.)
    await chooseOthers(page, 'Fade others');
    await expect.poll(async () => (await displayCounts(page)).faded).toBe(TOTAL - 1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Sternum' })).toHaveCount(0);
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);
    await expect(systemButton(page, 'Bone')).toBeVisible();

    // Undo brings back the selection together with the faded others. One more ends the fading.
    await page.keyboard.press('Control+z');
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();
    await expect.poll(async () => (await displayCounts(page)).faded).toBe(TOTAL - 1);
    await expect(othersButton(page)).toHaveAccessibleName(
      'More visibility options, the others are faded',
    );
    await page.keyboard.press('Control+z');
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);
  });

  test('stay hidden when the selection closes, and only what a choice hid comes back', async ({
    page,
  }) => {
    // ADD-70.
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    await chooseOthers(page, 'Hide others');
    const alone = { visible: FEMUR.length, faded: 0, hidden: TOTAL - FEMUR.length };
    await expect.poll(() => displayCounts(page)).toEqual(alone);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toHaveCount(0);
    // The others are still hidden, and the system button says so.
    expect(await displayCounts(page)).toEqual(alone);
    await expect(page.getByRole('button', { name: BADGED })).toBeVisible();

    // Selected again, the structure that is left does not show "Hide others" as in force.
    await clickStructure(page, 'bone.femur.left');
    await expect(othersButton(page)).toHaveAccessibleName('More visibility options');
    // Chosen now it has nothing to hide, so ending it puts nothing back.
    await chooseOthers(page, 'Hide others');
    await expect(othersButton(page)).toHaveAccessibleName(
      'More visibility options, the others are hidden',
    );
    await chooseOthers(page, 'Hide others');
    await expect(othersButton(page)).toHaveAccessibleName('More visibility options');
    expect(await displayCounts(page)).toEqual(alone);

    // "Show hidden" is what brings the skeleton back.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: BADGED }).click();
    await layerControl(page).getByRole('button', { name: 'Show hidden' }).click();
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);
  });
});

test.describe('the keyboard focus', () => {
  test('is not lost when Escape or Undo takes away what had it', async ({ page }) => {
    // Our design (D-66): the reference shows no keyboard focus.
    await openModel(page);
    const view = page.getByRole('application');
    const sheet = page.getByRole('region', { name: 'Femur (Left)' });

    // Escape with the focus on a button of the selection.
    await clickStructure(page, 'bone.femur.left');
    await expect(sheet).toBeVisible();
    await hideButton(page).focus();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(view).toBeFocused();

    // Escape with the menu beside HIDE and FADE open: the menu closes with
    // the selection (INT-124), and the button it hung from is gone as well.
    await clickStructure(page, 'bone.femur.left');
    await expect(sheet).toBeVisible();
    await othersButton(page).click();
    await expect(othersMenu(page)).toBeVisible();
    await expect
      .poll(() => othersMenu(page).evaluate((menu) => menu.contains(document.activeElement)))
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(othersMenu(page)).toHaveCount(0);
    await expect(sheet).toHaveCount(0);
    await expect(view).toBeFocused();

    // Undo with the focus on "Show hidden", which the step that is taken back
    // had brought: the keyboard stays in the layer control.
    const tree = await openTree(page, VISCEROCRANIUM);
    await pressEye(row(tree, 'Maxilla (Left)'), 'Hide Maxilla (Left)');
    await page.getByRole('button', { name: BADGED }).click();
    const showHidden = layerControl(page).getByRole('button', { name: 'Show hidden' });
    await showHidden.focus();
    await page.keyboard.press('Control+z');
    await expect(showHidden).toHaveCount(0);
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);
    await expect(
      layerControl(page).getByRole('button', { name: 'Show fewer layers' }),
    ).toBeFocused();
  });
});

test.describe('rows of the anatomy tree and what is in view', () => {
  test('hide the joint surfaces of a bone with it, and mark the rows above', async ({ page }) => {
    // ADD-64, ADD-65.
    await openModel(page);
    const tree = await openTree(page, [...LEFT_THIGH, 'Femur (Left)']);
    const group = row(tree, 'Femur (Left)').nth(0);
    const bone = row(tree, 'Femur (Left)').nth(1);
    const surfaces = [
      'Head of Femur (Left)',
      'Patellar Surface of Femur (Left)',
      'Medial Condyle of Femur (Left)',
      'Lateral Condyle of Femur (Left)',
    ];
    await pressEye(bone, 'Hide Femur (Left)');
    for (const id of FEMUR) await expect.poll(() => displayOf(page, id), id).toBe('hidden');
    // The rows of its joint surfaces carry the crossed eye as well, and the
    // group above the bone and its surfaces counts as hidden altogether.
    for (const name of surfaces) {
      await expect(row(tree, name).getByRole('button', { name: `Show ${name}` })).toHaveAttribute(
        'data-eye',
        'hidden',
      );
    }
    await expect(group.getByRole('button', { name: 'Show Femur (Left)' })).toHaveAttribute(
      'data-eye',
      'hidden',
    );
    // Every row above carries the sign for "shown in part", up to the system row.
    for (const name of [...LEFT_THIGH].reverse()) {
      await expect(row(tree, name).getByRole('button', { name: `Show ${name}` })).toHaveAttribute(
        'data-eye',
        'partly',
      );
    }
    // Nothing was selected by the eye.
    await expect(pathOf(page)).toHaveCount(0);

    // Showing the bone brings its surfaces back.
    await pressEye(bone, 'Show Femur (Left)');
    for (const id of FEMUR) await expect.poll(() => displayOf(page, id), id).toBe('visible');
    // No row above carries the sign any more. (The eye of a row that is shown
    // is in sight only under the pointer, so it is asked for as an element.)
    for (const name of LEFT_THIGH) {
      await expect(row(tree, name).locator('[data-eye]')).toHaveAttribute('data-eye', 'shown');
    }

    // A surface can still be hidden by itself.
    await pressEye(row(tree, 'Head of Femur (Left)'), 'Hide Head of Femur (Left)');
    await expect.poll(() => displayOf(page, 'feature.femur.head.left')).toBe('hidden');
    expect(await displayOf(page, 'bone.femur.left')).toBe('visible');
  });

  test('show everything under a row from its sign for "shown in part"', async ({ page }) => {
    // ADD-67.
    await openModel(page);
    const tree = await openTree(page, VISCEROCRANIUM);
    for (const name of ['Maxilla (Left)', 'Maxilla (Right)']) {
      await pressEye(row(tree, name), `Hide ${name}`);
    }
    await expect.poll(() => displayOf(page, 'bone.maxilla.right')).toBe('hidden');
    const group = row(tree, 'Bones of Viscerocranium');
    const sign = group.getByRole('button', { name: 'Show Bones of Viscerocranium' });
    await expect(sign).toHaveAttribute('data-eye', 'partly');
    await expect(sign).toHaveAttribute('title', 'Show');
    // The sign stays in sight without the pointer; the menu button of such a row does not.
    await page.mouse.move(5, 5);
    await expect(sign).toBeVisible();
    await expect(
      group.getByRole('button', { name: 'More options for Bones of Viscerocranium' }),
    ).toBeHidden();
    // A hidden row keeps both in sight.
    const hidden = row(tree, 'Maxilla (Left)');
    await expect(hidden.getByRole('button', { name: 'Show Maxilla (Left)' })).toBeVisible();
    await expect(
      hidden.getByRole('button', { name: 'More options for Maxilla (Left)' }),
    ).toBeVisible();

    await sign.click();
    await expect.poll(() => displayOf(page, 'bone.maxilla.left')).toBe('visible');
    expect(await displayOf(page, 'bone.maxilla.right')).toBe('visible');
    await expect(undoButton(page)).toHaveAttribute(
      'title',
      'Undo: Show Bones of Viscerocranium (Ctrl+Z)',
    );
    await expect(pathOf(page)).toHaveCount(0);
  });

  test('come into view when a hidden row is chosen, and the rest stays hidden', async ({
    page,
  }) => {
    // ADD-66.
    await openModel(page);
    const tree = await openTree(page, VISCEROCRANIUM);
    for (const name of ['Maxilla (Left)', 'Maxilla (Right)']) {
      await pressEye(row(tree, name), `Hide ${name}`);
    }
    await expect.poll(() => displayOf(page, 'bone.maxilla.right')).toBe('hidden');

    await clickRow(row(tree, 'Maxilla (Left)'));
    await expect(page.getByRole('region', { name: 'Maxilla (Left)' })).toBeVisible();
    await expect.poll(() => displayOf(page, 'bone.maxilla.left')).toBe('visible');
    expect(await displayOf(page, 'bone.maxilla.right')).toBe('hidden');
    // The view has gone to the bone, as for any row that is chosen.
    expect(distanceOf(await settledPose(page))).toBeLessThan(distanceOf(DEFAULT_POSE) / 2);

    // Showing, selecting and the move of the view are one step back.
    await expect(undoButton(page)).toHaveAttribute('title', 'Undo: Select Maxilla (Left) (Ctrl+Z)');
    await undoButton(page).click();
    await expect(page.getByRole('region', { name: 'Maxilla (Left)' })).toHaveCount(0);
    await expect.poll(() => displayOf(page, 'bone.maxilla.left')).toBe('hidden');
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
  });

  test('switch the whole system with the eye of its row, and bring one structure out of a system that is off', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, ['Skeletal System']);
    const system = row(tree, 'Skeletal System');

    // ADD-67: the eye of the system row switches the system off, and on again whole.
    await pressEye(system, 'Hide Skeletal System');
    await expect(systemButton(page, 'Off')).toBeVisible();
    await expect.poll(() => displayCounts(page)).toEqual({ visible: 0, faded: 0, hidden: TOTAL });
    await expect(allOffNote(page)).toBeVisible();
    const crossed = system.getByRole('button', { name: 'Show Skeletal System' });
    await expect(crossed).toHaveAttribute('data-eye', 'off');
    await crossed.click();
    await expect(systemButton(page, 'Bone')).toBeVisible();
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);

    // Off again. A match of the search that belongs to it is shown when it is
    // chosen (DR-27), alone, with its joint surface: the system is on with
    // everything else hidden (ADD-66).
    await pressEye(system, 'Hide Skeletal System');
    await expect(systemButton(page, 'Off')).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search this model' }).fill('mandible');
    // The group of that name, and in it the bone.
    await clickRow(row(tree, 'Mandible').nth(1));
    const sheet = page.getByRole('region', { name: 'Mandible' });
    await expect(sheet).toBeVisible();
    const mandible = meshIdsOf('group.mandible');
    await expect
      .poll(() => displayCounts(page))
      .toEqual({ visible: mandible.length, faded: 0, hidden: TOTAL - mandible.length });
    for (const id of mandible) expect(await displayOf(page, id), id).toBe('visible');
    await expect(allOffNote(page)).toHaveCount(0);
    await expect(
      row(tree, 'Skeletal System').getByRole('button', { name: 'Show Skeletal System' }),
    ).toHaveAttribute('data-eye', 'partly');

    // One step back: the system is off again and nothing is selected.
    await undoButton(page).click();
    await expect(systemButton(page, 'Off')).toBeVisible();
    await expect(sheet).toHaveCount(0);
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(sheet).toBeVisible();

    // With the sheet closed the system bar is back: the system is on and
    // carries the badge (INT-106), and "Show hidden" shows the whole skeleton.
    await sheet.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: BADGED }).click();
    await layerControl(page).getByRole('button', { name: 'Show hidden' }).click();
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);
  });

  test('have a menu that opens without selecting, and its "others" make the row the selection', async ({
    page,
  }) => {
    // ADD-71, ADD-72.
    await openModel(page);
    const tree = await openTree(page, ['Skeletal System', 'Axial Skeleton', 'Bones of Thorax']);
    const sternum = row(tree, 'Sternum');
    await sternum.hover();
    const menuButton = sternum.getByRole('button', { name: 'More options for Sternum' });
    await menuButton.click();
    const menu = page.getByRole('menu', { name: 'Options for Sternum' });
    await expect(menu).toBeVisible();
    await expect(pathOf(page)).toHaveCount(0);
    // The four entries of the reference (INT-123), all of them to be used.
    await expect(menu.locator('[role^="menuitem"]:not([aria-disabled="true"])')).toHaveText([
      'Hide',
      'Hide others',
      'Fade',
      'Fade others',
    ]);
    // It opens beside its button, on the side that has room.
    const buttonBox = (await menuButton.boundingBox())!;
    const menuBox = (await menu.boundingBox())!;
    expect(
      menuBox.x >= buttonBox.x + buttonBox.width || menuBox.x + menuBox.width <= buttonBox.x,
    ).toBe(true);

    // "Hide others" selects the row and hides everything else.
    await menu.getByRole('menuitemcheckbox', { name: 'Hide others' }).click();
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();
    await expect
      .poll(() => displayCounts(page))
      .toEqual({ visible: 1, faded: 0, hidden: TOTAL - 1 });
    expect(await displayOf(page, 'bone.sternum')).toBe('visible');
    await expect(undoButton(page)).toHaveAttribute('title', 'Undo: Hide others (Ctrl+Z)');
    // It is in force in the menu beside HIDE and FADE, where it can be ended.
    await expect(othersButton(page)).toHaveAccessibleName(
      'More visibility options, the others are hidden',
    );
    await chooseOthers(page, 'Hide others');
    await expect.poll(() => displayCounts(page)).toEqual(ALL_SHOWN);

    // Our design (not observed): "Fade others" of a row does the same with fading.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Sternum' })).toHaveCount(0);
    const again = await openTree(page, []);
    const item = row(again, 'Sternum');
    await item.hover();
    await item.getByRole('button', { name: 'More options for Sternum' }).click();
    await page
      .getByRole('menu', { name: 'Options for Sternum' })
      .getByRole('menuitemcheckbox', { name: 'Fade others' })
      .click();
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();
    await expect
      .poll(() => displayCounts(page))
      .toEqual({ visible: 1, faded: TOTAL - 1, hidden: 0 });
  });

  test('go to the top of the tree when an "others" entry of their menu selects them', async ({
    page,
  }) => {
    // INT-053, ADD-72. This row is deep and its name is long, so the tree moves
    // sideways for it as well. The menu hands the keyboard back to the row
    // while the tree is on its way: that must not stop the tree.
    await openModel(page);
    const tree = await openTree(page, LEFT_THIGH);
    const scroller = tree.locator('xpath=..');
    const name = 'Bones of Free Part of Lower Limb (Left)';
    const item = row(tree, name);
    await item.hover();
    await item.getByRole('button', { name: `More options for ${name}` }).click();
    await page
      .getByRole('menu', { name: `Options for ${name}` })
      .getByRole('menuitemcheckbox', { name: 'Fade others' })
      .click();
    await expect(page.getByRole('region', { name })).toBeVisible();
    const settled = await treeScrollSettled(tree);
    // The case in question: the tree had to move both ways.
    expect(settled.left).toBeGreaterThan(0);
    expect(settled.top).toBeGreaterThan(100);
    const rowBox = (await item.boundingBox())!;
    const view = (await scroller.boundingBox())!;
    expect(rowBox.y - view.y).toBeGreaterThanOrEqual(0);
    expect(rowBox.y - view.y).toBeLessThanOrEqual(8);
    // The keyboard is on the row, as after every menu of a row.
    await expect(item).toBeFocused();
  });
});
