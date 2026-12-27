import {
  ALL_MESH_IDS,
  boxOf,
  chooseQuality,
  clickStructure,
  DEFAULT_POSE,
  detailLoaded,
  directionOf,
  distanceOf,
  drag,
  drawnAt,
  emptySpot,
  expect,
  expectPoseClose,
  findOnScreen,
  FULL_MODEL_FIRST_LEVEL,
  MESH_COUNT,
  MODEL_LEVEL,
  openModel,
  picture,
  pointOn,
  reachOf,
  settledPose,
  surfaceAt,
  test,
  TURN_RATE,
  turnBetween,
  usesDetail,
  viewCanvas,
  viewPose,
  whole,
  ZOOM_IN,
  zoomInOn,
} from './support.ts';

test.describe('model view', () => {
  test('opens on the whole skeleton, seen from the front', async ({ page }) => {
    const started = Date.now();
    await openModel(page);
    const readyAfterMs = Date.now() - started;
    test.info().annotations.push({ type: 'first 3D frame', description: `${readyAfterMs} ms` });
    // Budget of the brief: under 5 s on broadband. Generous here: software rendering in CI is slow.
    expect(readyAfterMs).toBeLessThan(30_000);

    await expect(page).toHaveTitle('AnatomyLab');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Body systems' }).getByRole('button')).toHaveCount(
      13,
    );
    await expect(
      page.getByRole('application', { name: /3D model of the human skeleton/ }),
    ).toBeVisible();
    // The model files are shown, not the stand-in shapes. The test browser draws with the
    // processor and therefore gets the lightest level of detail.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-level', MODEL_LEVEL);
    for (const name of ['Home', 'Undo', 'Redo']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }

    expectPoseClose(await viewPose(page), DEFAULT_POSE);
    // Head and feet are both in view; the body's left is on the viewer's right.
    const canvas = (await viewCanvas(page).boundingBox())!;
    const head = await pointOn(page, 'bone.frontal-bone');
    const heel = await pointOn(page, 'bone.calcaneus.left');
    expect(head.y).toBeGreaterThan(canvas.y + 20);
    expect(heel.y).toBeLessThan(canvas.y + canvas.height - 20);
    expect(heel.y - head.y).toBeGreaterThan(canvas.height * 0.6);
    const left = await pointOn(page, 'bone.femur.left');
    const right = await pointOn(page, 'bone.femur.right');
    expect(left.x).toBeGreaterThan(right.x);
    // As in the reference, the body takes up about four fifths of the height of the
    // view and stands a little above its middle, clear of the system bar (ADD-20).
    const body = await boxOf(page, ALL_MESH_IDS);
    const crown = await drawnAt(page, [body.middle[0], body.max[1], body.middle[2]]);
    const soles = await drawnAt(page, [body.middle[0], body.min[1], body.middle[2]]);
    const share = (soles.y - crown.y) / canvas.height;
    expect(share).toBeGreaterThan(0.77);
    expect(share).toBeLessThan(0.83);
    const above = canvas.y + canvas.height / 2 - (crown.y + soles.y) / 2;
    expect(above).toBeGreaterThan(canvas.height * 0.02);
    expect(above).toBeLessThan(canvas.height * 0.05);
    // It stands in the middle of the window, not of what the side bar leaves free: the
    // reference draws its 3D view under the bar as well.
    const window = page.viewportSize()!;
    expect(Math.abs((crown.x + soles.x) / 2 - window.width / 2)).toBeLessThan(2);
    expect(canvas.x + canvas.width).toBeLessThan(window.width - 40);

    // Something is really drawn, and nothing is highlighted yet.
    const drawn = await picture(page);
    expect(drawn.bone).toBeGreaterThan(0.03);
    expect(drawn.selection).toBeLessThan(0.002);
  });

  test('selects a structure with a click and clears the selection on empty space', async ({
    page,
  }) => {
    await openModel(page);
    const before = await picture(page);
    await clickStructure(page, 'bone.femur.left');

    const sheet = page.getByRole('region', { name: 'Femur (Left)' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('tab')).toHaveText([
      'Description',
      'Isolate',
      'Parts',
      'Surfaces',
      'Landmarks',
      'Slices',
      'Models',
      'Conditions',
      'Exercises',
      'Stretches',
    ]);
    const path = page.getByRole('navigation', { name: 'Location of the selection' });
    await expect(path.getByRole('button')).toHaveText([
      'Skeletal System',
      'Appendicular',
      'Lower Limb',
      'Free Part of Lower Limb',
      'Thigh & Leg',
      // The group of the bone and the bone, both by their full name (research screenshot 12_02).
      'Femur (Left)',
      'Femur (Left)',
    ]);
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
    // A click selects; it does not move the view (checked in the reference app).
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect(page.getByRole('button', { name: 'Home' })).toHaveCount(0);
    // The femur is drawn in the selection colour.
    expect((await picture(page)).selection).toBeGreaterThan(before.selection + 0.001);

    // On a narrow window the sheet takes the place of the system bar.
    await expect(page.getByRole('group', { name: 'Body systems' })).toHaveCount(0);

    const empty = await emptySpot(page);
    await page.mouse.click(empty.x, empty.y);
    await expect(sheet).toHaveCount(0);
    await expect(path).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Body systems' })).toBeVisible();
    expect((await picture(page)).selection).toBeLessThan(before.selection + 0.0005);
  });

  test('reads the description in the sheet and collapses it again', async ({ page }) => {
    await openModel(page);
    await clickStructure(page, 'bone.femur.left');
    const sheet = page.getByRole('region', { name: 'Femur (Left)' });
    await expect(sheet.getByRole('tabpanel')).toHaveCount(0);
    const compactHeight = (await sheet.boundingBox())!.height;

    await sheet.getByRole('tab', { name: 'Description' }).click();
    const panel = sheet.getByRole('tabpanel');
    await expect(panel).toContainText('Quick facts');
    await expect(panel).toContainText('Sample text written for development');
    expect((await sheet.boundingBox())!.height).toBeGreaterThan(compactHeight * 2);

    // The tab row is a tab list: arrow keys move, Enter opens. (The second tab,
    // Isolate, opens a mode of its own: e2e/study.spec.ts.)
    await sheet.getByRole('tab', { name: 'Description' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(sheet.getByRole('tab', { name: 'Isolate' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(sheet.getByRole('tab', { name: 'Stretches' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sheet.getByRole('tabpanel')).toContainText('Planned · Phase 6');

    await sheet.getByRole('button', { name: 'Make panel smaller' }).click();
    await expect(sheet.getByRole('tabpanel')).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toHaveCount(0);
  });

  test('draws a bone with the full level of detail while it is looked at closely', async ({
    page,
  }) => {
    // The full model is heavy for a browser that draws with the processor.
    test.slow();
    await openModel(page);
    const viewport = page.getByTestId('viewport');

    // "High" asks for the model a device with a graphics chip gets (D-31): the
    // middle level at once, the full one afterwards.
    await chooseQuality(page, 'High (sharpest)');
    await expect(viewport).toHaveAttribute('data-model-level', FULL_MODEL_FIRST_LEVEL, {
      timeout: 60_000,
    });
    await expect(viewport).toHaveAttribute('data-mesh-count', MESH_COUNT);
    await expect.poll(() => detailLoaded(page), { timeout: 120_000 }).toBe(true);

    // With the whole body in view no bone is large enough to need it.
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    expect(await usesDetail(page, 'bone.patella.left')).toBe(false);

    // Close to the knee the kneecap is drawn with its detailed mesh; the skull is not.
    // Eight steps of the wheel: about a quarter of a metre from the kneecap.
    await zoomInOn(page, 'bone.patella.left', 0.26);
    await expect.poll(() => usesDetail(page, 'bone.patella.left')).toBe(true);
    expect(await usesDetail(page, 'bone.frontal-bone')).toBe(false);
    const drawn = await picture(page);
    expect(drawn.bone).toBeGreaterThan(0.1);

    // Back at the whole body the lighter mesh returns.
    await page.getByRole('button', { name: 'Home' }).click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect.poll(() => usesDetail(page, 'bone.patella.left')).toBe(false);
  });

  test('turns, zooms and moves the view; Home, Undo and Redo bring it back', async ({ page }) => {
    await openModel(page);
    const start = whole(await pointOn(page, 'bone.sternum'));

    // Dragging over the model turns the view. It must not select what the drag started or ended on.
    await drag(page, start, { x: start.x + 160, y: start.y + 30 }, { steps: 12 });
    const home = page.getByRole('button', { name: 'Home' });
    await expect(home).toBeVisible();
    const turned = await settledPose(page);
    expect(directionOf(turned).turn).toBeCloseTo(-160 * TURN_RATE, 1);
    expect(directionOf(turned).tilt).toBeCloseTo(90 - 30 * TURN_RATE, 1);
    expect(distanceOf(turned)).toBeCloseTo(distanceOf(DEFAULT_POSE), 3);
    await expect(page.getByRole('navigation', { name: 'Location of the selection' })).toHaveCount(
      0,
    );
    // One gesture is one step back.
    const undo = page.getByRole('button', { name: 'Undo' });
    await expect(undo).toHaveAttribute('title', 'Undo: Move view (Ctrl+Z)');

    // The wheel zooms towards the pointer: the bone under it stays under it.
    const skull = whole(await pointOn(page, 'bone.frontal-bone'));
    const brow = await surfaceAt(page, skull);
    await page.mouse.move(skull.x, skull.y);
    await page.mouse.wheel(0, -100);
    const zoomed = await settledPose(page);
    expect(reachOf(zoomed, brow!)).toBeCloseTo(reachOf(turned, brow!) * ZOOM_IN, 3);
    expect(zoomed.target[1]).toBeGreaterThan(turned.target[1] + 0.05);
    const browNow = await drawnAt(page, brow!);
    expect(Math.hypot(browNow.x - skull.x, browNow.y - skull.y)).toBeLessThan(1);

    // The right button moves the view sideways; no browser menu appears.
    await drag(page, skull, { x: skull.x - 120, y: skull.y }, { button: 'right' });
    const moved = await settledPose(page);
    expect(distanceOf(moved)).toBeCloseTo(distanceOf(zoomed), 3);
    const browMoved = await drawnAt(page, brow!);
    expect(Math.hypot(browMoved.x - (skull.x - 120), browMoved.y - skull.y)).toBeLessThan(1.5);

    // Home glides back to the front view and then has nothing left to do.
    await home.click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect(home).toHaveCount(0);

    // Undo returns to where the view was; Redo repeats Home.
    await undo.click();
    expectPoseClose(await settledPose(page), moved);
    const redo = page.getByRole('button', { name: 'Redo' });
    await expect(redo).toHaveAttribute('title', 'Redo: Home (Ctrl+Y)');
    await page.keyboard.press('Control+y');
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect(redo).toHaveCount(0);

    // Stepping all the way back (Home, move, zoom, turn) returns the view the app opened with.
    await page.keyboard.press('Control+z');
    expectPoseClose(await settledPose(page), moved);
    await page.keyboard.press('Control+z');
    expectPoseClose(await settledPose(page), zoomed);
    await page.keyboard.press('Control+z');
    expectPoseClose(await settledPose(page), turned);
    await page.keyboard.press('Control+z');
    await expect(undo).toHaveCount(0);
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect(home).toHaveCount(0);
  });

  test('keeps a turn that has only just ended when Home is pressed at once', async ({ page }) => {
    await openModel(page);
    const start = whole(await pointOn(page, 'bone.sternum'));

    // A first turn, left to come to rest, makes the Home button appear.
    await drag(page, start, { x: start.x + 120, y: start.y });
    const home = page.getByRole('button', { name: 'Home' });
    await expect(home).toBeVisible();
    const first = await settledPose(page);
    expect(directionOf(first).turn).toBeCloseTo(-120 * TURN_RATE, 1);
    const box = (await home.boundingBox())!;

    // A second turn, let go in full swing, and Home as soon as the view has begun to
    // follow it. The view is then still coasting, and the turn has not been recorded
    // yet. The plain mouse click does not wait for anything.
    await drag(page, start, { x: start.x - 200, y: start.y }, { flick: true });
    await expect
      .poll(async () => turnBetween(directionOf(await viewPose(page)).turn, -120 * TURN_RATE))
      .toBeGreaterThan(20);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect(home).toHaveCount(0);

    // Nothing was lost: Undo takes back Home, then the second turn, then the first.
    const undo = page.getByRole('button', { name: 'Undo' });
    await expect(undo).toHaveAttribute('title', 'Undo: Home (Ctrl+Z)');
    await undo.click();
    const second = await settledPose(page);
    expect(distanceOf(second)).toBeCloseTo(distanceOf(DEFAULT_POSE), 3);
    // At least the 200 pixels of the drag itself, and whatever it had coasted on by then.
    expect(turnBetween(directionOf(second).turn, -120 * TURN_RATE)).toBeGreaterThan(20);
    await expect(undo).toHaveAttribute('title', 'Undo: Move view (Ctrl+Z)');
    await undo.click();
    expectPoseClose(await settledPose(page), first);
    await undo.click();
    expectPoseClose(await settledPose(page), DEFAULT_POSE);
    await expect(undo).toHaveCount(0);
  });

  test('hides and fades a structure and shows it again', async ({ page }) => {
    await openModel(page);
    const before = await picture(page);
    const femur = await pointOn(page, 'bone.femur.left');
    await page.mouse.click(femur.x, femur.y);
    const actions = page.getByRole('group', { name: 'Visibility of the selection' });

    await actions.getByRole('button', { name: 'Fade' }).click();
    await expect(actions.getByRole('button', { name: 'Fade' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await actions.getByRole('button', { name: 'Fade' }).click();
    await expect(actions.getByRole('button', { name: 'Fade' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await actions.getByRole('button', { name: 'Hide' }).click();
    await expect(actions.getByRole('button', { name: 'Hide' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect.poll(() => findOnScreen(page, 'bone.femur.left')).toBeNull();
    // The sheet stays on the hidden structure, as in the reference.
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toBeVisible();

    // A hidden structure does not catch clicks: this one goes to whatever is behind it.
    await page.mouse.click(femur.x, femur.y);
    await expect(page.getByRole('region', { name: 'Femur (Left)' })).toHaveCount(0);
    const empty = await emptySpot(page);
    await page.mouse.click(empty.x, empty.y);
    await expect(page.getByRole('navigation', { name: 'Location of the selection' })).toHaveCount(
      0,
    );
    expect((await picture(page)).bone).toBeLessThan(before.bone);

    // The system button is marked, and offers to bring everything back.
    const skeletal = page.getByRole('button', { name: /^Skeletal, Bone/ });
    await expect(skeletal).toHaveAccessibleName(
      'Skeletal, Bone, some structures are hidden or faded',
    );
    await skeletal.click();
    await page.getByRole('button', { name: 'Show hidden' }).click();
    await expect(skeletal).toHaveAccessibleName('Skeletal, Bone');
    await expect.poll(() => findOnScreen(page, 'bone.femur.left')).not.toBeNull();

    // Hiding can be undone like everything else.
    await page.keyboard.press('Control+z');
    await expect.poll(() => findOnScreen(page, 'bone.femur.left')).toBeNull();
    await page.keyboard.press('Control+y');
    await expect.poll(() => findOnScreen(page, 'bone.femur.left')).not.toBeNull();
  });

  test('switches the skeletal system off and on', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: 'Skeletal, Bone' }).click();
    await page.getByRole('button', { name: 'Show fewer layers' }).click();
    await expect(page.getByRole('button', { name: 'Skeletal, Off' })).toBeVisible();
    expect(await findOnScreen(page, 'bone.femur.left')).toBeNull();
    expect((await picture(page)).bone).toBeLessThan(0.002);

    await page.getByRole('button', { name: 'Show more layers' }).click();
    await expect(page.getByRole('button', { name: 'Skeletal, Bone' })).toBeVisible();
    expect(await findOnScreen(page, 'bone.femur.left')).not.toBeNull();
  });

  test('takes a click on the model straight after a popup was closed', async ({ page }) => {
    // INT-114: in the reference the first click after closing a popup was lost.
    await openModel(page);
    const skeletal = page.getByRole('button', { name: 'Skeletal, Bone' });
    await skeletal.click();
    await expect(page.getByRole('button', { name: 'Show fewer layers' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Show fewer layers' })).toHaveCount(0);
    await clickStructure(page, 'bone.sternum');
    await expect(page.getByRole('region', { name: 'Sternum' })).toBeVisible();

    // And a click on the model while a popup is open closes it and selects in one go.
    await page
      .getByRole('region', { name: 'Sternum' })
      .getByRole('button', { name: 'Close' })
      .click();
    await skeletal.click();
    await expect(page.getByRole('button', { name: 'Show fewer layers' })).toBeVisible();
    await clickStructure(page, 'bone.femur.right');
    await expect(page.getByRole('button', { name: 'Show fewer layers' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Femur (Right)' })).toBeVisible();
  });

  test('tells the user which parts are still to come', async ({ page }) => {
    await openModel(page);
    // These buttons are announced as unavailable, yet answer a click with an explanation.
    const muscular = page.getByRole('button', { name: 'Muscular, Off' });
    await expect(muscular).toHaveAttribute('aria-disabled', 'true');
    await muscular.click({ force: true });
    await expect(page.getByText('Muscular: not available yet', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Models', exact: true }).click({ force: true });
    await expect(
      page.getByText('The model picker is planned for Phase 6.', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Save Screen', exact: true }).click({ force: true });
    await expect(
      page.getByText('Saving a view is planned for Phase 6.', { exact: true }),
    ).toBeVisible();
  });
});
