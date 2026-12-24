import {
  boxOf,
  clickRow,
  DEFAULT_POSE,
  directionOf,
  distanceOf,
  drag,
  drawnAt,
  emptySpot,
  expect,
  expectPoseClose,
  FRAME_SHIFT,
  meshAt,
  meshIdsOf,
  modelCentre,
  openModel,
  openTree,
  picture,
  pointOn,
  reachOf,
  settledPose,
  surfaceAt,
  TAN_HALF_FOV,
  test,
  TURN_RATE,
  turnBetween,
  whole,
  ZOOM_IN,
  ZOOM_OUT,
  zoomInOn,
} from './support.ts';

const HOME_DISTANCE = distanceOf(DEFAULT_POSE);

const LEFT_THIGH = [
  'Skeletal System',
  'Appendicular Skeleton',
  'Bones of Lower Limb (Left)',
  'Bones of Free Part of Lower Limb (Left)',
  'Bones of Thigh & Leg (Left)',
] as const;

/** How far the camera stands from a structure it frames: the view is 1.2 diagonals high, at least 30 cm. */
const framedDistance = (diagonal: number): number =>
  Math.max(diagonal * 1.2, 0.3) / (2 * TAN_HALF_FOV);

test.describe('camera', () => {
  test('turns by 0.45 degrees for a pixel about the middle of the body, and tilts no further than the top and bottom views', async ({
    page,
  }) => {
    await openModel(page);
    const centre = await modelCentre(page);
    const before = await drawnAt(page, centre);

    // Pressed far from the middle, on a foot: the body still turns about its own middle (ADD-26).
    const foot = whole(await pointOn(page, 'bone.calcaneus.left'));
    await drag(page, foot, { x: foot.x + 200, y: foot.y - 40 });
    const turned = directionOf(await settledPose(page));
    // The front of the model follows the pointer: 200 pixels are a quarter turn (ADD-21).
    expect(turned.turn).toBeCloseTo(-200 * TURN_RATE, 1);
    expect(turned.tilt).toBeCloseTo(90 + 40 * TURN_RATE, 1);
    expect(turned.distance).toBeCloseTo(HOME_DISTANCE, 3);
    const after = await drawnAt(page, centre);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
    // A drag never selects what it started on.
    await expect(page.getByRole('navigation', { name: 'Location of the selection' })).toHaveCount(
      0,
    );
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Move view (Ctrl+Z)',
    );

    // Dragging down brings the top of the head into view, and stops there (ADD-22).
    const empty = await emptySpot(page);
    await drag(page, empty, { x: empty.x, y: empty.y + 320 }, { steps: 16 });
    const top = directionOf(await settledPose(page));
    expect(top.tilt).toBeLessThan(0.5);
    expect(top.tilt).toBeGreaterThan(0);
    await drag(page, { x: empty.x, y: empty.y + 100 }, { x: empty.x, y: empty.y + 200 });
    expect(directionOf(await settledPose(page)).tilt).toBeCloseTo(top.tilt, 3);
    // And the other way: the soles of the feet, never over the pole.
    await drag(
      page,
      { x: empty.x, y: empty.y + 300 },
      { x: empty.x, y: empty.y - 250 },
      { steps: 24 },
    );
    const bottom = directionOf(await settledPose(page));
    expect(bottom.tilt).toBeGreaterThan(179.5);
    expect(bottom.tilt).toBeLessThan(180);
    const end = await drawnAt(page, centre);
    expect(Math.hypot(end.x - before.x, end.y - before.y)).toBeLessThan(1);
  });

  test('zooms a step at a time towards the pointer, and out no further than two steps beyond the whole body', async ({
    page,
  }) => {
    await openModel(page);
    // One step in: 0.70 times as far from the bone under the pointer, which stays there (ADD-23).
    const knee = whole(await pointOn(page, 'bone.patella.left'));
    const held = await surfaceAt(page, knee);
    expect(held).not.toBeNull();
    const reach = reachOf(DEFAULT_POSE, held!);
    await page.mouse.move(knee.x, knee.y);
    await page.mouse.wheel(0, -100);
    const closer = await settledPose(page);
    expect(reachOf(closer, held!)).toBeCloseTo(reach * ZOOM_IN, 3);
    // The view now looks at the depth of that bone: seen from the front, that is how far it is in z.
    expect(distanceOf(closer)).toBeCloseTo(closer.position[2] - held![2], 3);
    const still = await drawnAt(page, held!);
    expect(Math.hypot(still.x - knee.x, still.y - knee.y)).toBeLessThan(1);
    await expect(page.getByRole('button', { name: 'Home' })).toBeVisible();
    // The view still looks from the front.
    expect(directionOf(closer).turn).toBeCloseTo(0, 3);
    expect(directionOf(closer).tilt).toBeCloseTo(90, 3);

    // One step out: times 1.30, so in and out do not quite cancel.
    await page.mouse.wheel(0, 100);
    const back = await settledPose(page);
    expect(reachOf(back, held!)).toBeCloseTo(reach * ZOOM_IN * ZOOM_OUT, 3);
    const again = await drawnAt(page, held!);
    expect(Math.hypot(again.x - knee.x, again.y - knee.y)).toBeLessThan(1);

    // Over empty space the wheel works as well, at the depth the view looks at.
    const empty = await emptySpot(page);
    expect(await meshAt(page, empty)).toBeNull();
    await page.mouse.move(empty.x, empty.y);
    await page.mouse.wheel(0, -100);
    expect(distanceOf(await settledPose(page))).toBeCloseTo(distanceOf(back) * ZOOM_IN, 3);

    // Zooming out ends where the eye is two steps further from the middle of the
    // body than in the view the app opens with (ADD-25); a last sliver of a
    // step is not made.
    const centre = await modelCentre(page);
    const farthest = reachOf(DEFAULT_POSE, centre) * ZOOM_OUT ** 2;
    for (let step = 0; step < 6; step += 1) {
      await page.mouse.wheel(0, 100);
      await settledPose(page);
    }
    const away = reachOf(await settledPose(page), centre);
    expect(away).toBeLessThan(farthest + 0.001);
    expect(away).toBeGreaterThan(farthest / 1.04);

    // Home returns to the opening view from there, too.
    await page.getByRole('button', { name: 'Home' }).click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);

    // From the opening view that is two steps, also with a bone under the
    // pointer. The limit is a distance from the middle of the body, so the
    // second step may end a fraction of a per cent short of a whole one.
    await page.mouse.move(knee.x, knee.y);
    await page.mouse.wheel(0, 100);
    await settledPose(page);
    await page.mouse.wheel(0, 100);
    const out = await settledPose(page);
    expect(reachOf(out, held!) / reach).toBeGreaterThan(ZOOM_OUT ** 2 * 0.99);
    expect(reachOf(out, held!) / reach).toBeLessThan(ZOOM_OUT ** 2 * 1.001);
    expect(reachOf(out, centre)).toBeLessThan(farthest + 0.001);
    expect(reachOf(out, centre)).toBeGreaterThan(farthest / 1.04);
    // A third step does nothing.
    await page.mouse.wheel(0, 100);
    expectPoseClose(await settledPose(page), out);
  });

  test('close to the model the view turns about the point that was pressed', async ({ page }) => {
    await openModel(page);
    const centre = await modelCentre(page);

    // Three steps in, the body still turns about its own middle (ADD-26).
    await zoomInOn(page, 'bone.patella.left', HOME_DISTANCE * ZOOM_IN ** 2.5);
    const threeIn = distanceOf(await settledPose(page));
    expect(threeIn).toBeLessThan(HOME_DISTANCE * ZOOM_IN ** 2.5);
    expect(threeIn).toBeGreaterThan(HOME_DISTANCE * ZOOM_IN ** 3.5);
    let knee = whole(await pointOn(page, 'bone.patella.left'));
    const middleBefore = await drawnAt(page, centre);
    await drag(page, knee, { x: knee.x + 40, y: knee.y });
    await settledPose(page);
    const middleAfter = await drawnAt(page, centre);
    expect(Math.hypot(middleAfter.x - middleBefore.x, middleAfter.y - middleBefore.y)).toBeLessThan(
      1,
    );

    // From the fourth step on, the point of the bone under the pointer stays in place (ADD-27).
    await zoomInOn(page, 'bone.patella.left', HOME_DISTANCE * ZOOM_IN ** 4.5);
    knee = whole(await pointOn(page, 'bone.patella.left'));
    const pressed = await surfaceAt(page, knee);
    expect(pressed).not.toBeNull();
    const before = directionOf(await settledPose(page));
    await drag(page, knee, { x: knee.x + 90, y: knee.y - 20 });
    const after = directionOf(await settledPose(page));
    expect(turnBetween(after.turn, before.turn - 90 * TURN_RATE)).toBeLessThan(0.1);
    expect(after.tilt).toBeCloseTo(before.tilt + 20 * TURN_RATE, 1);
    const now = await drawnAt(page, pressed!);
    expect(Math.hypot(now.x - knee.x, now.y - knee.y)).toBeLessThan(1.5);
    // The middle of the body, on the other hand, has moved.
    const middleNow = await drawnAt(page, centre);
    expect(Math.hypot(middleNow.x - middleAfter.x, middleNow.y - middleAfter.y)).toBeGreaterThan(
      20,
    );
  });

  test('slides with the right and the middle button: the point pressed follows the pointer', async ({
    page,
  }) => {
    await openModel(page);
    const chest = whole(await pointOn(page, 'bone.sternum'));
    const held = await surfaceAt(page, chest);
    expect(held).not.toBeNull();

    await drag(page, chest, { x: chest.x - 120, y: chest.y + 50 }, { button: 'right' });
    const moved = await settledPose(page);
    const now = await drawnAt(page, held!);
    expect(Math.hypot(now.x - (chest.x - 120), now.y - (chest.y + 50))).toBeLessThan(1.5);
    // Sliding neither turns nor zooms, and never selects or opens a menu.
    expect(directionOf(moved).turn).toBeCloseTo(0, 3);
    expect(directionOf(moved).tilt).toBeCloseTo(90, 3);
    expect(distanceOf(moved)).toBeCloseTo(HOME_DISTANCE, 3);
    await expect(page.getByRole('navigation', { name: 'Location of the selection' })).toHaveCount(
      0,
    );

    await drag(
      page,
      { x: chest.x - 120, y: chest.y + 50 },
      { x: chest.x - 60, y: chest.y },
      { button: 'middle' },
    );
    await settledPose(page);
    const then = await drawnAt(page, held!);
    expect(Math.hypot(then.x - (chest.x - 60), then.y - chest.y)).toBeLessThan(1.5);
  });

  test('coasts on after a quick release, but not after a pause and not with reduced motion', async ({
    page,
  }) => {
    await openModel(page);
    const from = whole(await emptySpot(page));
    /**
     * A flick of 100 pixels in 80 milliseconds, let go in full swing. The
     * times are given with the events, so that the speed does not depend on
     * how fast this machine happens to be.
     */
    const flick = async (): Promise<void> => {
      const client = await page.context().newCDPSession(page);
      const start = Date.now() / 1000 - 1;
      const send = (
        type: 'mousePressed' | 'mouseMoved' | 'mouseReleased',
        x: number,
        ms: number,
      ): Promise<unknown> =>
        client.send('Input.dispatchMouseEvent', {
          type,
          x,
          y: from.y,
          button: 'left',
          buttons: type === 'mouseReleased' ? 0 : 1,
          clickCount: type === 'mouseMoved' ? 0 : 1,
          pointerType: 'mouse',
          timestamp: start + ms / 1000,
        });
      await send('mousePressed', from.x, 0);
      for (let step = 1; step <= 10; step += 1)
        await send('mouseMoved', from.x + step * 10, step * 8);
      await send('mouseReleased', from.x + 100, 84);
      await client.detach();
    };

    await flick();
    const flicked = directionOf(await settledPose(page));
    // 100 pixels turn the view by 45 degrees; at 1.25 pixels a millisecond it goes on by about 90 more.
    const carried = turnBetween(flicked.turn, -100 * TURN_RATE);
    expect(carried).toBeGreaterThan(80);
    expect(carried).toBeLessThan(95);

    // The same drag, held still before it is let go, stays where it is (INT-039).
    await page.getByRole('button', { name: 'Home' }).click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await drag(page, from, { x: from.x + 100, y: from.y });
    expect(directionOf(await settledPose(page)).turn).toBeCloseTo(-100 * TURN_RATE, 1);

    // With reduced motion nothing coasts, and Home does not glide.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Home' }).click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await flick();
    expect(directionOf(await settledPose(page)).turn).toBeCloseTo(-100 * TURN_RATE, 1);
  });

  test('can be turned and zoomed with the keyboard', async ({ page }) => {
    await openModel(page);
    const view = page.getByRole('application', { name: /3D model of the human skeleton/ });
    await view.focus();
    await expect(view).toBeFocused();
    // The focused view is clearly marked.
    expect(
      await view.evaluate((element) => {
        const style = getComputedStyle(element);
        return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
      }),
    ).toBe(true);

    // The arrow keys act like a drag in their direction, two degrees at a time.
    for (let press = 0; press < 3; press += 1) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const turned = directionOf(await settledPose(page));
    expect(turned.turn).toBeCloseTo(6, 3);
    expect(turned.tilt).toBeCloseTo(86, 3);
    expect(turned.distance).toBeCloseTo(HOME_DISTANCE, 3);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    const back = directionOf(await settledPose(page));
    expect(back.turn).toBeCloseTo(4, 3);
    expect(back.tilt).toBeCloseTo(88, 3);

    // Plus and minus zoom by a step of the wheel, towards what the camera looks
    // at: the bone in the middle of the window, or the point looked at if there is none.
    const rested = await settledPose(page);
    const canvas = (await page.locator('canvas').boundingBox())!;
    const looked =
      (await surfaceAt(page, {
        x: page.viewportSize()!.width / 2,
        y: canvas.y + canvas.height / 2,
      })) ?? rested.target;
    const reach = reachOf(rested, looked);
    await page.keyboard.press('Shift+Equal');
    const plus = await settledPose(page);
    expect(reachOf(plus, looked)).toBeCloseTo(reach * ZOOM_IN, 3);
    // Straight ahead: the view has not turned, and what it looks at has not slid sideways.
    expect(directionOf(plus).turn).toBeCloseTo(4, 3);
    expect(directionOf(plus).tilt).toBeCloseTo(88, 3);
    const middle = await drawnAt(page, looked);
    expect(Math.abs(middle.x - page.viewportSize()!.width / 2)).toBeLessThan(1);
    await page.keyboard.press('Minus');
    expect(reachOf(await settledPose(page), looked)).toBeCloseTo(reach * ZOOM_IN * ZOOM_OUT, 3);
    await page.keyboard.press('Equal');
    expect(reachOf(await settledPose(page), looked)).toBeCloseTo(
      reach * ZOOM_IN * ZOOM_OUT * ZOOM_IN,
      3,
    );

    // What the keys did can be undone like any other move of the view.
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'title',
      'Undo: Move view (Ctrl+Z)',
    );
    await page.getByRole('button', { name: 'Home' }).click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
  });

  test('a click just beside a thin bone still selects it; further away it is a click on empty space', async ({
    page,
  }) => {
    await openModel(page);
    // The outer edge of the calf bone, half way down: nothing lies beyond it.
    const fibula = await boxOf(page, ['bone.fibula.left']);
    const middle = await drawnAt(page, fibula.middle);
    const outer = await drawnAt(page, [fibula.max[0], fibula.middle[1], fibula.middle[2]]);
    const y = Math.round(middle.y);
    let edge = Math.round(outer.x) + 12;
    for (const gap of [0, 1, 2, 3]) expect(await meshAt(page, { x: edge - gap, y })).toBeNull();
    while ((await meshAt(page, { x: edge, y })) === null) {
      edge -= 1;
      expect(edge, 'the bone should be found near its box').toBeGreaterThan(middle.x - 30);
    }
    expect(await meshAt(page, { x: edge, y })).toBe('bone.fibula.left');

    // Two pixels beside the bone: an exact ray would miss it (DR-22).
    expect(await meshAt(page, { x: edge + 2, y })).toBeNull();
    await page.mouse.click(edge + 2, y);
    const sheet = page.getByRole('region', { name: 'Fibula (Left)' });
    await expect(sheet).toBeVisible();
    expect((await picture(page)).selection).toBeGreaterThan(0.0005);

    // Seven pixels away the click means the empty space, and clears the selection (ADD-29).
    await page.waitForTimeout(500);
    await page.mouse.click(edge + 7, y);
    await expect(sheet).toHaveCount(0);
    // Neither click moved the view.
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
  });

  test('a double-click frames what it hits and keeps the direction of view', async ({ page }) => {
    await openModel(page);
    const empty = whole(await emptySpot(page));
    await drag(page, empty, { x: empty.x + 100, y: empty.y + 20 });
    const before = directionOf(await settledPose(page));
    expect(before.turn).toBeCloseTo(-100 * TURN_RATE, 1);

    const thigh = await pointOn(page, 'bone.femur.left');
    await page.mouse.dblclick(thigh.x, thigh.y);
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
    const framed = directionOf(await settledPose(page));
    // Unlike the tree, which would show this bone from behind (ADD-30).
    expect(framed.turn).toBeCloseTo(before.turn, 3);
    expect(framed.tilt).toBeCloseTo(before.tilt, 3);
    const femur = await boxOf(page, meshIdsOf('bone.femur.left'));
    expect(framed.distance).toBeCloseTo(framedDistance(femur.diagonal), 3);
    const canvas = (await page.locator('canvas').boundingBox())!;
    const middle = await drawnAt(page, femur.middle);
    expect(Math.abs(middle.x - (canvas.x + canvas.width / 2 + FRAME_SHIFT))).toBeLessThan(1);
    expect(Math.abs(middle.y - (canvas.y + canvas.height / 2))).toBeLessThan(1);

    // The first click selected, the second went there: two steps back.
    const undo = page.getByRole('button', { name: 'Undo' });
    await expect(undo).toHaveAttribute('title', 'Undo: Go to Femur (Left) (Ctrl+Z)');
    await undo.click();
    expect(directionOf(await settledPose(page)).distance).toBeCloseTo(HOME_DISTANCE, 3);
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
    await expect(undo).toHaveAttribute('title', 'Undo: Select Femur (Left) (Ctrl+Z)');

    // A double-click on empty space only clears the selection.
    await page.mouse.dblclick(empty.x, empty.y);
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toHaveCount(0);
    expect(directionOf(await settledPose(page)).distance).toBeCloseTo(HOME_DISTANCE, 3);
  });

  test('choosing a structure in the tree glides to it, and one Undo takes both back', async ({
    page,
  }) => {
    await openModel(page);
    const tree = await openTree(page, LEFT_THIGH);
    const rows = tree.getByRole('treeitem', { name: 'Femur (Left)', exact: true });
    await rows.locator('[data-tree-toggle]').click();
    await expect(rows).toHaveCount(2);
    await clickRow(rows.nth(1));
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();
    const framedPose = await settledPose(page);
    const framed = directionOf(framedPose);
    const femur = await boxOf(page, meshIdsOf('bone.femur.left'));
    const canvas = (await page.locator('canvas').boundingBox())!;

    // A level view from behind: the side the reference shows this bone from (ADD-37).
    expect(turnBetween(framed.turn, 180)).toBeLessThan(0.01);
    expect(framed.tilt).toBeCloseTo(90, 3);
    // As close as there: the view is 1.2 times as high as the bone measures from corner to corner (ADD-36).
    expect(framed.distance).toBeCloseTo(framedDistance(femur.diagonal), 3);
    const top = await drawnAt(page, [femur.middle[0], femur.max[1], femur.middle[2]]);
    const bottom = await drawnAt(page, [femur.middle[0], femur.min[1], femur.middle[2]]);
    const share = (bottom.y - top.y) / canvas.height;
    expect(share).toBeGreaterThan(0.74);
    expect(share).toBeLessThan(0.84);
    // Where the list of the selection panel would leave it free, at half the height (ADD-35, ADD-42).
    const middle = await drawnAt(page, femur.middle);
    expect(Math.abs(middle.x - (canvas.x + canvas.width / 2 + FRAME_SHIFT))).toBeLessThan(1);
    expect(Math.abs(middle.y - (canvas.y + canvas.height / 2))).toBeLessThan(1);

    // Selecting and going there are one step (our design).
    const undo = page.getByRole('button', { name: 'Undo' });
    await expect(undo).toHaveAttribute('title', 'Undo: Select Femur (Left) (Ctrl+Z)');
    await undo.click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Home' })).toHaveCount(0);
    await page.keyboard.press('Control+y');
    expectPoseClose(await settledPose(page), framedPose);
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();

    // The view now turns about the bone it went to, not about the place it looks at (INT-141).
    const empty = whole(await emptySpot(page));
    expect(await meshAt(page, empty)).toBeNull();
    await drag(page, empty, { x: empty.x + 60, y: empty.y });
    const turned = directionOf(await settledPose(page));
    expect(turnBetween(turned.turn, 180 - 60 * TURN_RATE)).toBeLessThan(0.1);
    const stayed = await drawnAt(page, femur.middle);
    expect(Math.hypot(stayed.x - middle.x, stayed.y - middle.y)).toBeLessThan(1);

    // Choosing the row again goes there again (ADD-34).
    await clickRow(rows.nth(1));
    expectPoseClose(await settledPose(page), framedPose);
    await expect(undo).toHaveAttribute('title', 'Undo: Go to Femur (Left) (Ctrl+Z)');
  });

  test('shows a structure from the front where the reference does, never closer than a view 30 cm high; a step of the path frames its group', async ({
    page,
  }) => {
    await openModel(page);
    // Start from a turned and tilted view: the side belongs to the structure (ADD-37).
    const empty = whole(await emptySpot(page));
    await drag(page, empty, { x: empty.x + 150, y: empty.y + 30 });
    await settledPose(page);

    const tree = await openTree(page, ['Skeletal System', 'Axial Skeleton', 'Bones of Thorax']);
    await clickRow(tree.getByRole('treeitem', { name: 'Sternum', exact: true }));
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();
    const framed = directionOf(await settledPose(page));
    const sternum = await boxOf(page, meshIdsOf('bone.sternum'));
    const canvas = (await page.locator('canvas').boundingBox())!;
    expect(turnBetween(framed.turn, 0)).toBeLessThan(0.01);
    expect(framed.tilt).toBeCloseTo(90, 3);
    // A small structure is not shown closer than this (ADD-36).
    expect(sternum.diagonal * 1.2).toBeLessThan(0.3);
    expect(framed.distance).toBeCloseTo(0.3 / (2 * TAN_HALF_FOV), 3);
    const middle = await drawnAt(page, sternum.middle);
    expect(Math.abs(middle.x - (canvas.x + canvas.width / 2 + FRAME_SHIFT))).toBeLessThan(1);
    expect(Math.abs(middle.y - (canvas.y + canvas.height / 2))).toBeLessThan(1);
    await page
      .getByRole('region', { name: 'Anatomy Tree' })
      .getByRole('button', { name: 'Close' })
      .click();

    // A step of the path selects its group and frames it (INT-020).
    await page
      .getByRole('navigation', { name: 'Location of the selection' })
      .getByRole('button', { name: 'Thorax' })
      .click();
    await expect(page.getByRole('region', { name: 'Bones of Thorax' })).toBeVisible();
    const group = directionOf(await settledPose(page));
    const thorax = await boxOf(page, meshIdsOf('group.bones-of-thorax'));
    expect(group.distance).toBeCloseTo(framedDistance(thorax.diagonal), 3);
    expect(group.tilt).toBeCloseTo(90, 3);
    expect(Math.min(turnBetween(group.turn, 0), turnBetween(group.turn, 180))).toBeLessThan(0.01);
    const groupMiddle = await drawnAt(page, thorax.middle);
    expect(Math.abs(groupMiddle.x - (canvas.x + canvas.width / 2 + FRAME_SHIFT))).toBeLessThan(1);
    expect(Math.abs(groupMiddle.y - (canvas.y + canvas.height / 2))).toBeLessThan(1);
    // The whole rib cage is in the selection colour.
    expect((await picture(page)).selection).toBeGreaterThan(0.02);
  });

  test('in the wide layout a framed structure stands in the middle of what the panel leaves free', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openModel(page);
    const arm = await pointOn(page, 'bone.humerus.right');
    await page.mouse.dblclick(arm.x, arm.y);
    const panel = page.getByRole('region', { name: 'Humerus (Right)' });
    await expect(panel).toBeVisible();
    await settledPose(page);
    const humerus = await boxOf(page, meshIdsOf('bone.humerus.right'));
    const canvas = (await page.locator('canvas').boundingBox())!;
    const list = (await panel.boundingBox())!;
    const middle = await drawnAt(page, humerus.middle);
    // Half way between the list of the panel and the far edge of the view (ADD-35).
    const free = (list.x + list.width + canvas.x + canvas.width) / 2;
    expect(Math.abs(middle.x - free)).toBeLessThan(8);
    expect(Math.abs(middle.x - (canvas.x + canvas.width / 2 + FRAME_SHIFT))).toBeLessThan(1);
    expect(Math.abs(middle.y - (canvas.y + canvas.height / 2))).toBeLessThan(1);
    // The bone does not lie under the panel.
    const inner = await drawnAt(page, [humerus.max[0], humerus.middle[1], humerus.middle[2]]);
    const outer = await drawnAt(page, [humerus.min[0], humerus.middle[1], humerus.middle[2]]);
    expect(Math.min(inner.x, outer.x)).toBeGreaterThan(list.x + list.width);
  });
});
