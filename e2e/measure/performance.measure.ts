import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, openModel, pointOn, test } from '../support';

/**
 * Start-up time and frame rate of the production bundle on the machine that
 * runs this. Run with `pnpm measure`; not part of `pnpm e2e`.
 *
 * What the numbers are worth: the server is local (no network) and the browser
 * is headless. A browser that draws with the processor gets the lightest level
 * of detail of the model, one with a graphics chip the middle level first and
 * the full one when it has arrived (`model` in the result says which was on
 * screen first). The numbers show how the app behaves here; they do not prove
 * the targets of the brief (60 fps on a mid-range laptop GPU, first view under
 * 5 s on broadband).
 */
const OUT = path.resolve('docs/measurements');
const ORBIT_SECONDS = 5;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

test('start-up time and frame rate while turning the view', async ({ page, browser }, testInfo) => {
  test.setTimeout(240_000);

  // 1. Time from asking for the page to the first drawn frame of the model, three cold loads.
  const firstFrameMs: number[] = [];
  for (let run = 0; run < 3; run += 1) {
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: { width: 1102, height: 866 },
      serviceWorkers: 'block',
    });
    const fresh = await context.newPage();
    const started = Date.now();
    await openModel(fresh);
    firstFrameMs.push(Date.now() - started);
    await context.close();
  }

  // 2. Which renderer the browser really used.
  await openModel(page);
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'no WebGL2';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  });
  const stats = await page.evaluate(() => window.__ANATOMY_TEST__?.renderStats());
  const level = await page.getByTestId('viewport').getAttribute('data-model-level');

  // 3. Turn the view for a few seconds: a real press starts the drag, then one
  //    pointer move per animation frame keeps it going as fast as frames are drawn.
  const start = await pointOn(page, 'bone.sternum');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 12, start.y, { steps: 3 });
  const orbit = await page.evaluate(
    async ({ x, y, seconds }) => {
      const api = window.__ANATOMY_TEST__;
      if (!api) throw new Error('The 3D view is not ready');
      const framesBefore = api.frameCount();
      const startedAt = performance.now();
      let ticks = 0;
      let longestGapMs = 0;
      let last = startedAt;
      let pointerX = x;
      await new Promise<void>((resolve) => {
        const step = (now: number): void => {
          ticks += 1;
          longestGapMs = Math.max(longestGapMs, now - last);
          last = now;
          pointerX += 3;
          // The 3D view listens on its own canvas, which holds the pointer during a drag.
          (document.querySelector('canvas') ?? document).dispatchEvent(
            new PointerEvent('pointermove', {
              bubbles: true,
              clientX: pointerX,
              clientY: y,
              pointerId: 1,
              pointerType: 'mouse',
              isPrimary: true,
              buttons: 1,
            }),
          );
          if (now - startedAt < seconds * 1000) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
      const elapsed = (performance.now() - startedAt) / 1000;
      return {
        seconds: elapsed,
        framesDrawn: api.frameCount() - framesBefore,
        animationTicks: ticks,
        longestGapMs,
      };
    },
    { x: start.x + 12, y: start.y, seconds: ORBIT_SECONDS },
  );
  await page.mouse.up();
  expect(orbit.framesDrawn).toBeGreaterThan(0);

  const result = {
    measuredOn: new Date().toISOString().slice(0, 10),
    browser: `${browser.browserType().name()} ${browser.version()} (headless)`,
    project: testInfo.project.name,
    renderer,
    viewport: '1102 x 866',
    model: `skeleton from BodyParts3D, level of detail ${level ?? 'unknown'} shown first`,
    drawCallsPerFrame: stats?.drawCalls,
    trianglesPerFrame: stats?.triangles,
    firstFrameMs,
    firstFrameMedianMs: median(firstFrameMs),
    orbit: {
      ...orbit,
      seconds: Number(orbit.seconds.toFixed(2)),
      longestGapMs: Math.round(orbit.longestGapMs),
      framesPerSecond: Number((orbit.framesDrawn / orbit.seconds).toFixed(1)),
      animationTicksPerSecond: Number((orbit.animationTicks / orbit.seconds).toFixed(1)),
    },
  };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    path.join(OUT, `performance-${testInfo.project.name}.json`),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  testInfo.annotations.push({ type: 'measurement', description: JSON.stringify(result) });
});
